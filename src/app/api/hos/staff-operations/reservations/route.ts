import { NextResponse } from 'next/server';
import { directus, filterParam, manilaNow, withStaff } from '../_lib';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET /api/hos/staff-operations/reservations: active stays a wake-up call can be booked on. Ids and dates only, no guest data. */
export async function GET() {
    return withStaff(async () => {
        const where = { _and: [{ status: { _in: ['Checked-In', 'paid'] } }, { check_out: { _gte: manilaNow().date } }] };
        const reservations = await directus(`reservations_hos?${filterParam(where)}&fields=id,check_in,check_out,status&sort=check_in&limit=200`);
        return NextResponse.json({ source: 'directus', data: { reservations } });
    });
}
