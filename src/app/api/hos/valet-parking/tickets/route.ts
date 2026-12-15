import { NextResponse } from 'next/server';
import { z } from 'zod';
import { canMarkComplimentary, directus, fail, filterParam, logCustody, nowUtc, withStaff } from '../_lib';
import { GET as submoduleGet } from '../[submodule]/route';

const ticketSchema = z.object({
    plate_number: z.string().trim().min(1).max(20).transform((v) => v.toUpperCase()),
    vehicle_desc: z.string().trim().max(120).default(''),
    guest_name: z.string().trim().min(1).max(120),
    room_number: z.string().trim().max(20).default(''),
    zone_id: z.coerce.number().int().positive(),
    slot_code: z.coerce.number().int().positive(),
    key_hook_no: z.string().trim().min(1).max(20).transform((v) => v.toUpperCase()),
    rate_type: z.enum(['overnight_folio', 'complimentary', 'hourly_visitor', 'event_pass']),
    damage_notes: z.string().trim().max(1000).default(''),
});

/** GET /api/hos/valet-parking/tickets (same answer as the [submodule] route) */
export async function GET(request: Request) {
    return submoduleGet(request, { params: Promise.resolve({ submodule: 'tickets' }) });
}

/** POST /api/hos/valet-parking/tickets (vehicle check-in) */
export async function POST(request: Request) {
    return withStaff(async (userId) => {
        const parsed = ticketSchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return fail('Invalid ticket data.', 400);
        const body = parsed.data;
        if (body.rate_type === 'complimentary' && !(await canMarkComplimentary())) return fail('Only a supervisor or manager can give complimentary parking.', 403);

        const zones = await directus<{ total_slots: number; active: boolean }[]>(
            `parking_zones_hos?${filterParam({ id: { _eq: body.zone_id } })}`
        );
        const zone = zones[0];
        if (!zone || zone.active === false) return fail('Zone not found or closed.', 400);
        if (body.slot_code > zone.total_slots) return fail('That slot does not exist in this zone.', 400);

        const open = await directus<{ plate_number: string; key_hook_no: string; zone_id: number; slot_code: string }[]>(
            `valet_tickets_hos?limit=-1&fields=plate_number,key_hook_no,zone_id,slot_code&${filterParam({ status: { _neq: 'checked_out' } })}`
        );
        if (open.some((t) => t.plate_number === body.plate_number)) return fail('That plate already has an open ticket.', 409);
        if (open.some((t) => t.key_hook_no === body.key_hook_no)) return fail('That key hook is in use.', 409);
        if (open.some((t) => t.zone_id === body.zone_id && Number(t.slot_code) === body.slot_code)) return fail('That slot is taken.', 409);

        // The reservation is looked up here so the browser cannot choose whose folio is billed.
        let reservationId: number | null = null;
        if (body.room_number) {
            const items = await directus<{ reservation_id: number }[]>(
                `reservation_items_hos?fields=reservation_id&limit=1&sort=-reservation_id&${filterParam({
                    room_id: { room_number: { _eq: body.room_number } },
                    reservation_id: { status: { _eq: 'Checked-In' } },
                })}`
            );
            reservationId = items[0]?.reservation_id ?? null;
        }
        if (body.rate_type === 'overnight_folio' && !reservationId) return fail('Overnight folio needs a checked-in room.', 400);

        const ticket = await directus<{ id: number }>('valet_tickets_hos', {
            method: 'POST',
            body: {
                ...body,
                slot_code: String(body.slot_code),
                ticket_number: `VLT-${Date.now().toString(36).toUpperCase()}`,
                reservation_id: reservationId,
                status: 'parked',
                parked_by: userId,
                parked_at: nowUtc(),
            },
        });
        await logCustody(ticket.id, 'checked in', userId);
        return NextResponse.json({ data: ticket }, { status: 201 });
    });
}
