import { NextResponse } from 'next/server';
import { z } from 'zod';
import { currentShift, directus, fail, filterParam, isSupervisor, nowUtc, previousShift, withStaff } from '../../_lib';

const schema = z.object({
    department: z.enum(['Front Desk', 'Housekeeping', 'Concierge / Bell', 'Engineering', 'Security']),
    notes: z.string().trim().max(500).optional(),
});

/** POST /api/hos/staff-operations/handover/acknowledge: the incoming supervisor signs off the previous shift. */
export async function POST(request: Request) {
    return withStaff(async (userId) => {
        const parsed = schema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return fail('Choose a department.', 400);
        if (!(await isSupervisor())) return fail('Only a supervisor can acknowledge a handover.', 403);

        const prev = previousShift(currentShift());
        const where = { _and: [{ business_date: { _eq: prev.date } }, { shift_code: { _eq: prev.shift } }, { department: { _eq: parsed.data.department } }] };
        const done = await directus<unknown[]>(`shift_handover_acks_hos?${filterParam(where)}&limit=1`);
        if (done.length) return fail('This handover is already acknowledged.', 409);

        const ack = await directus('shift_handover_acks_hos', {
            method: 'POST',
            body: { business_date: prev.date, shift_code: prev.shift, department: parsed.data.department, acknowledged_by: userId, acknowledged_at: nowUtc(), notes: parsed.data.notes ?? null },
        });
        return NextResponse.json({ data: ack }, { status: 201 });
    });
}
