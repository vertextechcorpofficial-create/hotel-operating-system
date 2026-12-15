import { NextResponse } from 'next/server';
import { directus, fail, filterParam, withStaff } from '../_lib';

/** GET /api/hos/valet-parking/active-cars?reservationId=89&room=104 (cars still parked for this guest, used by the Front Desk checkout warning) */
export async function GET(request: Request) {
    return withStaff(async () => {
        const url = new URL(request.url);
        const reservationId = Number(url.searchParams.get('reservationId'));
        const room = (url.searchParams.get('room') ?? '').trim();
        const or: unknown[] = [];
        if (Number.isInteger(reservationId) && reservationId > 0) or.push({ reservation_id: { _eq: reservationId } });
        if (room) or.push({ room_number: { _eq: room } });
        if (!or.length) return fail('Send reservationId or room.', 400);

        const rows = await directus<{ ticket_number: string; plate_number: string; status: string; settlement_status: string | null }[]>(
            `valet_tickets_hos?limit=-1&fields=ticket_number,plate_number,status,settlement_status&${filterParam({
                _and: [{ status: { _neq: 'checked_out' } }, { _or: or }],
            })}`
        );
        return NextResponse.json({ data: rows.map((t) => ({ ticket: t.ticket_number, plate: t.plate_number, status: t.status, settled: t.settlement_status })) });
    });
}
