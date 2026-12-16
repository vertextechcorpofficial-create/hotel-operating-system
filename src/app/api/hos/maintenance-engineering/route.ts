import { NextResponse } from 'next/server';
import { z } from 'zod';
import { userNames } from '../staff-operations/_lib';
import { AREAS, PRIORITIES, type Asset, type Ticket } from '@/modules/hotel-operating-system/maintenance-engineering/shared';
import { ORDERS, audit, directus, fail, filterParam, generatePm, nowUtc, once, relId, syncRoomOoo, today, truthy, validCategory, withMaintenance } from './_lib';

export async function GET() {
    return withMaintenance(async (userId) => {
        // Due preventive work orders are created when the module is opened; a failure must not stop the page.
        await generatePm(0).catch((error) => console.warn('PM generation skipped:', error));
        const tickets = await directus<Ticket[]>(`${ORDERS}?limit=-1&sort=-id`);
        // Bring rooms back in step: blocks waiting for check-out, and saves that stopped halfway.
        const rooms = () => directus<Record<string, unknown>[]>('rooms_hos?limit=-1&sort=room_number&fields=id,room_number,floor_number,type_id,operational_status_id,is_ooo,ooo_reason');
        let roomRows = await rooms();
        const blocked = new Set(tickets.filter((t) => truthy(t.blocks_availability) && !['verified', 'cancelled'].includes(t.status)).map((t) => t.room_id));
        const stale = roomRows.filter((r) => blocked.has(Number(r.id))
            ? !truthy(r.is_ooo) || relId(r.operational_status_id) !== 5
            : truthy(r.is_ooo) && /^(WO-|PM-|HOLD:.* \| )/.test(String(r.ooo_reason ?? '')));
        if (stale.length) {
            for (const r of stale) await syncRoomOoo(Number(r.id), userId);
            roomRows = await rooms();
        }
        const [assets, types, parts, auditRows, policies, users, items] = await Promise.all([
            directus<Asset[]>('maintenance_assets_hos?limit=-1&sort=asset_tag'),
            directus<unknown[]>('room_types_hos?limit=-1&fields=id,name,price'),
            directus<unknown[]>('maintenance_parts_log_hos?limit=-1'),
            directus<unknown[]>('maintenance_audit_hos?limit=-1&sort=id'),
            directus<unknown[]>('maintenance_policies_hos?limit=-1&sort=code'),
            directus<Record<string, unknown>[]>('user?limit=-1').catch(() => []),
            directus<{ room_id: unknown; reservation_id: { check_in: string; status: string } | null }[]>(
                `reservation_items_hos?limit=-1&fields=room_id,reservation_id.check_in,reservation_id.status&${filterParam({ night_date: { _eq: today() } })}`),
        ]);
        // Only id and name leave the server.
        const staff = users.map((u) => ({
            id: Number(u.user_id ?? u.id),
            name: [u.user_fname, u.user_lname].filter(Boolean).join(' ') || String(u.user_email ?? ''),
        })).filter((u) => u.id > 0 && u.name).sort((a, b) => a.name.localeCompare(b.name));
        if (!staff.length) {
            const names = await userNames([userId, ...tickets.map((t) => t.assigned_to)]);
            staff.push(...Object.entries(names).map(([id, name]) => ({ id: Number(id), name })));
        }
        const arrivals = items.filter((i) => i.reservation_id?.check_in?.slice(0, 10) === today() && !/cancel|checked|no.?show/i.test(i.reservation_id.status))
            .map((i) => relId(i.room_id)).filter((id): id is number => id !== null);
        return NextResponse.json({
            data: {
                today: today(),
                tickets: tickets.map((t) => ({ ...t, blocks_availability: truthy(t.blocks_availability) })),
                rooms: roomRows.map((r) => ({ ...r, type_id: relId(r.type_id), operational_status_id: relId(r.operational_status_id), is_ooo: truthy(r.is_ooo) })),
                assets, types, parts, audit: auditRows, policies, staff, arrivals,
            },
        });
    });
}

const schema = z.object({
    room_id: z.number().int().positive().nullish(),
    room_number: z.string().trim().max(32).optional(),
    location_label: z.string().trim().max(120).optional(),
    area_type: z.enum(AREAS).default('room'),
    asset_id: z.number().int().positive().nullish(),
    source_type: z.enum(['corrective', 'housekeeping_escalation', 'security_damage']).default('corrective'),
    source_task_id: z.string().trim().max(64).optional(),
    category: z.string().max(40),
    priority: z.enum(PRIORITIES),
    description: z.string().trim().min(1).max(1000),
    blocks_availability: z.boolean().default(false),
    estimated_cost: z.number().min(0).max(10_000_000).nullish(),
    eta: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/).nullish(),
});

export async function POST(request: Request) {
    return withMaintenance(async (userId) => {
        const parsed = schema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return fail('Fill in the category, priority and description.', 400);
        const { room_number, ...input } = parsed.data;
        return once(`new:${input.source_task_id ?? `${userId}:${input.room_id ?? room_number ?? input.location_label}:${input.category}`}`, async () => {
        const asset = input.asset_id ? await directus<Asset>(`maintenance_assets_hos/${input.asset_id}`).catch(() => null) : null;
        if (input.asset_id && !asset) return fail('Asset not found.', 404);

        if (!(await validCategory(input.category))) return fail('Unknown category.', 400);

        let roomId = input.room_id ?? null;
        let location = input.location_label ?? '';
        if (roomId || room_number) {
            const found = await directus<{ id: number; room_number: string }[]>(
                `rooms_hos?limit=1&fields=id,room_number&${filterParam(roomId ? { id: { _eq: roomId } } : { room_number: { _eq: room_number } })}`);
            if (!found.length) return fail('Room not found.', 404);
            roomId = found[0].id;
            location = `Room ${found[0].room_number}`;
        }
        if (!location) return fail('Choose a room or type a location.', 400);
        if (input.blocks_availability && !roomId) return fail('Only a room can be placed Out of Order.', 400);
        if (input.source_task_id) {
            const same = await directus<Ticket[]>(`${ORDERS}?limit=1&${filterParam({ _and: [{ source_task_id: { _eq: input.source_task_id } }, { status: { _nin: ['cancelled', 'verified'] } }] })}`);
            if (same.length) return fail(`Already escalated as ${same[0].ticket_code}.`, 409);
        }

        const created = await directus<Ticket>(ORDERS, {
            method: 'POST',
            body: {
                ...input, room_id: roomId, location_label: location, area_type: roomId ? 'room' : input.area_type,
                ticket_code: `TMP-${Date.now()}-${Math.floor(Math.random() * 1e6)}`, status: 'open',
                reported_by: userId, created_at: nowUtc(), created_by: userId, updated_by: userId,
            },
        });
        const code = `WO-${today().slice(0, 4)}-${String(created.id).padStart(4, '0')}`;
        await directus(`${ORDERS}/${created.id}`, { method: 'PATCH', body: { ticket_code: code } });
        await audit({ work_order_id: created.id, room_id: roomId, action: 'created', detail: `${code} ${input.priority}`, user_id: userId });
        if (asset && asset.status !== 'decommissioned') await directus(`maintenance_assets_hos/${input.asset_id}`, { method: 'PATCH', body: { status: 'under_repair', updated_by: userId } });
        const ooo = roomId && input.blocks_availability ? await syncRoomOoo(roomId, userId) : 'none';
        return NextResponse.json({ success: true, data: { id: created.id, ticket_code: code, ooo } });
        });
    });
}
