import { NextResponse } from 'next/server';
import { directus, filterParam, manilaNow, withStaff } from '../_lib';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET /api/hos/staff-operations/reservations: active stays for wake-up calls and note tags. Ids, dates and room numbers only, no guest data. */
export async function GET() {
    return withStaff(async () => {
        const today = manilaNow().date;
        const where = { _and: [{ status: { _in: ['Checked-In', 'paid'] } }, { check_out: { _gte: today } }] };
        const stays = await directus<{ id: number; check_in: string; check_out: string; status: string }[]>(`reservations_hos?${filterParam(where)}&fields=id,check_in,check_out,status&sort=check_in&limit=200`);
        const items = stays.length
            ? await directus<{ reservation_id: number; night_date: string | null; room_id: { room_number: string | number | null } | null }[]>(`reservation_items_hos?${filterParam({ reservation_id: { _in: stays.map((r) => r.id) } })}&fields=reservation_id,night_date,room_id.room_number&limit=-1`).catch(() => [])
            : [];
        const reservations = stays.map((r) => {
            const mine = items.filter((i) => i.reservation_id === r.id && i.room_id?.room_number != null);
            // Tonight's room first, in case the guest changes rooms during the stay.
            const tonight = mine.filter((i) => i.night_date?.slice(0, 10) === today);
            const rooms = [...new Set((tonight.length ? tonight : mine).map((i) => String(i.room_id?.room_number)))];
            return { ...r, rooms };
        });
        return NextResponse.json({ source: 'directus', data: { reservations } });
    });
}
