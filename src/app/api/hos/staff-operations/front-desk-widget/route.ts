import { NextResponse } from 'next/server';
import { absMinutes, currentShift, directus, filterParam, manilaNow, previousShift, toMinutes, addDays, withStaff } from '../_lib';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface Note { id: number; business_date: string; shift_code: string; department: string; room_number: string | null; message: string; priority: string }
interface Call { id: number; room_number: string; scheduled_date: string; scheduled_time: string; status: string; attempts: number }

/**
 * GET /api/hos/staff-operations/front-desk-widget
 * What the Front Desk Dashboard shows (spec section 4): pinned handover notes, wake-up calls in the next hour,
 * and whether the Front Desk handover for the shift that just ended is signed off.
 */
export async function GET() {
    return withStaff(async () => {
        const now = manilaNow();
        const nowAbs = absMinutes(now.date, now.minutes);
        const cur = currentShift();
        const prev = previousShift(cur);

        const [pinned, calls, acks, open] = await Promise.all([
            directus<Note[]>(`shift_handover_notes_hos?${filterParam({ _and: [{ priority: { _eq: 'pinned' } }, { status: { _neq: 'resolved' } }] })}&sort=-created_at&limit=10`),
            directus<Call[]>(`wakeup_calls_hos?${filterParam({ _and: [{ scheduled_date: { _between: [now.date, addDays(now.date, 1)] } }, { status: { _in: ['scheduled', 'no_answer'] } }] })}&sort=scheduled_date,scheduled_time&limit=100`),
            directus<unknown[]>(`shift_handover_acks_hos?${filterParam({ _and: [{ business_date: { _eq: prev.date } }, { shift_code: { _eq: prev.shift } }, { department: { _eq: 'Front Desk' } }] })}&limit=1`),
            directus<unknown[]>(`shift_handover_notes_hos?${filterParam({ _and: [{ requires_followup: { _eq: true } }, { status: { _neq: 'resolved' } }] })}&fields=id&limit=500`),
        ]);

        // Next hour, with the same 5 minute grace as the wake-up queue. Calls that failed twice (no_answer) always show.
        const wakeUps = calls
            .map((c) => ({ ...c, scheduled_time: c.scheduled_time.slice(0, 5), minutes: absMinutes(c.scheduled_date, toMinutes(c.scheduled_time)) - nowAbs }))
            .filter((c) => c.status === 'no_answer' || (c.minutes >= -5 && c.minutes <= 60))
            .sort((a, b) => a.minutes - b.minutes);

        return NextResponse.json({
            source: 'directus',
            data: {
                pinned,
                wakeUps,
                openCarryover: open.length,
                handover: { shift: cur.shift, date: cur.date, previous: prev, frontDeskAcknowledged: acks.length > 0 },
            },
        });
    });
}
