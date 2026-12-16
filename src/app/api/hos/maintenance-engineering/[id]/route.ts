import { NextResponse } from 'next/server';
import { z } from 'zod';
import { manilaDay, plusDays, type Asset, type Status, type Ticket } from '@/modules/hotel-operating-system/maintenance-engineering/shared';
import { ORDERS, audit, directus, fail, filterParam, nowUtc, syncRoomOoo, truthy, withMaintenance } from '../_lib';

type Context = { params: Promise<{ id: string }> };

/** Spec 6.2: which statuses each action may start from, and where it goes. */
const MOVES = {
    assign: { from: ['open', 'assigned'], to: 'assigned' },
    start: { from: ['assigned'], to: 'in_progress' },
    pause: { from: ['in_progress'], to: 'awaiting_parts' },
    resume: { from: ['awaiting_parts'], to: 'in_progress' },
    resolve: { from: ['in_progress'], to: 'resolved' },
    verify: { from: ['resolved'], to: 'verified' },
    reopen: { from: ['resolved'], to: 'in_progress' },
    cancel: { from: ['open'], to: 'cancelled' },
} satisfies Record<string, { from: Status[]; to: Status }>;

const schema = z.object({
    action: z.enum(['assign', 'start', 'pause', 'resume', 'resolve', 'verify', 'reopen', 'cancel', 'block', 'part', 'note', 'photo']),
    assigned_to: z.number().int().positive().optional(),
    text: z.string().trim().max(1000).optional(),
    blocks_availability: z.boolean().optional(),
    part_name: z.string().trim().min(1).max(120).optional(),
    qty: z.number().positive().optional(),
    unit_cost: z.number().min(0).optional(),
    contractor_cost: z.number().min(0).optional(),
    labor_minutes: z.number().int().min(0).optional(),
    photo: z.string().max(700_000).startsWith('data:image/').optional(),
});

export async function GET(_request: Request, context: Context) {
    return withMaintenance(async () => {
        const id = Number((await context.params).id);
        if (!id) return fail('Bad ticket id.', 400);
        const photos = await directus<{ id: number; data_url: string }[]>(`maintenance_photos_hos?limit=-1&${filterParam({ work_order_id: { _eq: id } })}`);
        return NextResponse.json({ data: photos });
    });
}

export async function PATCH(request: Request, context: Context) {
    return withMaintenance(async (userId) => {
        const id = Number((await context.params).id);
        const parsed = schema.safeParse(await request.json().catch(() => null));
        if (!id || !parsed.success) return fail('Invalid update.', 400);
        const input = parsed.data;
        const ticket = await directus<Ticket>(`${ORDERS}/${id}`);
        if (ticket.status === 'verified' || ticket.status === 'cancelled') return fail('This ticket is closed and read-only.', 409);

        const save = (body: Record<string, unknown>) => directus(`${ORDERS}/${id}`, { method: 'PATCH', body: { ...body, updated_by: userId } });
        const log = (action: string, detail?: string) => audit({ work_order_id: id, room_id: ticket.room_id, action, detail, user_id: userId });
        const partsTotal = async () => (await directus<{ total_cost: number | string }[]>(`maintenance_parts_log_hos?limit=-1&${filterParam({ work_order_id: { _eq: id } })}`))
            .reduce((sum, p) => sum + Number(p.total_cost), 0);

        if (input.action === 'note') {
            if (!input.text) return fail('Type a note.', 400);
            await log('note', input.text);
        } else if (input.action === 'photo') {
            if (!input.photo) return fail('Choose a photo.', 400);
            await directus('maintenance_photos_hos', { method: 'POST', body: { work_order_id: id, data_url: input.photo, uploaded_by: userId, created_at: nowUtc() } });
            await log('photo', 'Photo added');
        } else if (input.action === 'part') {
            if (!input.part_name || !input.qty || input.unit_cost === undefined) return fail('Enter the part, quantity and unit cost.', 400);
            const total = Math.round(input.qty * input.unit_cost * 100) / 100;
            await directus('maintenance_parts_log_hos', { method: 'POST', body: { work_order_id: id, part_name: input.part_name, qty: input.qty, unit_cost: input.unit_cost, total_cost: total, logged_by: userId, created_at: nowUtc() } });
            await save({ actual_cost: (await partsTotal()) + Number(ticket.contractor_cost ?? 0) });
            await log('part', `${input.part_name} x${input.qty} = ${total}`);
        } else if (input.action === 'block') {
            const blocks = input.blocks_availability ?? false;
            if (!ticket.room_id) return fail('Only a room can be placed Out of Order.', 400);
            await save({ blocks_availability: blocks });
            await log(blocks ? 'block_on' : 'block_off');
            const ooo = await syncRoomOoo(ticket.room_id, userId);
            return NextResponse.json({ success: true, ooo });
        } else {
            const move = MOVES[input.action];
            if (!(move.from as string[]).includes(ticket.status)) return fail(`Not allowed while the ticket is ${ticket.status.replace('_', ' ')}.`, 409);
            const body: Record<string, unknown> = { status: move.to };
            if (input.action === 'assign') {
                if (!input.assigned_to) return fail('Choose a technician.', 400);
                body.assigned_to = input.assigned_to;
                if (!ticket.responded_at) body.responded_at = nowUtc();
            }
            if (input.action === 'start' && !ticket.started_at) body.started_at = nowUtc();
            if (input.action === 'resolve') {
                if (!input.text) return fail('Resolution notes are required.', 400);
                const contractor = input.contractor_cost ?? Number(ticket.contractor_cost ?? 0);
                Object.assign(body, {
                    resolution_notes: input.text, resolved_at: nowUtc(), contractor_cost: contractor,
                    labor_minutes: input.labor_minutes ?? ticket.labor_minutes ?? null, actual_cost: (await partsTotal()) + contractor,
                });
            }
            if (input.action === 'reopen') body.resolved_at = null;
            if (input.action === 'verify') body.verified_at = nowUtc();
            await save(body);
            await log(input.action === 'reopen' ? 'reopen' : move.to, input.action === 'assign' ? `Assigned to user ${input.assigned_to}` : input.text);

            if (ticket.asset_id && (input.action === 'resolve' || input.action === 'cancel')) {
                const asset = await directus<Asset>(`maintenance_assets_hos/${ticket.asset_id}`);
                const done = manilaDay(Date.now());
                const pm = input.action === 'resolve' && ticket.source_type === 'preventive';
                await directus(`maintenance_assets_hos/${ticket.asset_id}`, {
                    method: 'PATCH',
                    body: {
                        status: asset.status === 'decommissioned' ? asset.status : 'operational', updated_by: userId,
                        ...(pm ? { last_pm_at: done, next_pm_at: asset.pm_interval_days ? plusDays(done, asset.pm_interval_days) : null } : {}),
                    },
                });
            }
            if (ticket.room_id && truthy(ticket.blocks_availability) && (input.action === 'verify' || input.action === 'cancel')) {
                return NextResponse.json({ success: true, ooo: await syncRoomOoo(ticket.room_id, userId) });
            }
        }
        return NextResponse.json({ success: true });
    });
}
