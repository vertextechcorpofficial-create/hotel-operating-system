import { NextResponse } from 'next/server';
import { z } from 'zod';
import { addDays, directus, fail, filterParam, manilaNow, nowUtc, toMinutes, userNames, withStaff } from '../_lib';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Reservation statuses in the app that count as active (the spec says confirmed or checked_in). */
const ACTIVE = ['Checked-In', 'paid'];
const time = z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, 'Use a time like 05:30.');

const postSchema = z.object({
    reservation_id: z.number().int().positive(),
    room_number: z.string().trim().min(1, 'Enter the room number.').max(10),
    scheduled_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    scheduled_time: time,
});
const patchSchema = z.object({ id: z.number().int().positive(), outcome: z.enum(['completed', 'no_answer', 'cancelled']) });

interface Call { id: number; status: string; attempts: number }

/** GET /api/hos/staff-operations/wakeup-calls?from=&to=&status= (default: last 7 to next 7 days, plus every unfinished call) */
export async function GET(request: Request) {
    return withStaff(async () => {
        const q = new URL(request.url).searchParams;
        const ok = (v: string | null) => /^\d{4}-\d{2}-\d{2}$/.test(v ?? '');
        const today = manilaNow().date;
        const from = ok(q.get('from')) ? (q.get('from') as string) : addDays(today, -7);
        const to = ok(q.get('to')) ? (q.get('to') as string) : addDays(today, 7);
        const inRange = { scheduled_date: { _between: [from, to] } };
        const unfinished = { _and: [{ scheduled_date: { _lt: from } }, { status: { _in: ['scheduled', 'no_answer'] } }] };
        const where: Record<string, unknown>[] = [q.get('from') ? inRange : { _or: [inRange, unfinished] }];
        if (q.get('status')) where.push({ status: { _eq: q.get('status') } });
        const calls = await directus<{ completed_by: number | null }[]>(`wakeup_calls_hos?${filterParam({ _and: where })}&sort=-scheduled_date,scheduled_time&limit=500`);
        return NextResponse.json({ source: 'directus', data: { calls, names: await userNames(calls.map((c) => c.completed_by)) } });
    });
}

/** POST: schedule a call. The server checks the reservation, never the browser (spec 9.2). */
export async function POST(request: Request) {
    return withStaff(async () => {
        const parsed = postSchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? 'Invalid wake-up call.', 400);
        const b = parsed.data;
        const scheduled_time = b.scheduled_time.length === 5 ? `${b.scheduled_time}:00` : b.scheduled_time;

        const res = await directus<{ status: string; check_in: string; check_out: string } | null>(`reservations_hos/${b.reservation_id}`).catch(() => null);
        if (!res) return fail('Reservation not found.', 404);
        if (!ACTIVE.includes(res.status)) return fail(`Reservation is ${res.status}. Wake-up calls need an active stay.`, 409);
        if (b.scheduled_date < res.check_in.slice(0, 10) || b.scheduled_date > res.check_out.slice(0, 10)) return fail('The date is outside the guest stay.', 409);
        const now = manilaNow();
        if (b.scheduled_date < now.date || (b.scheduled_date === now.date && toMinutes(scheduled_time) <= now.minutes)) return fail('Choose a time that has not passed yet.', 409);

        const same = await directus<unknown[]>(`wakeup_calls_hos?${filterParam({ _and: [{ reservation_id: { _eq: b.reservation_id } }, { scheduled_date: { _eq: b.scheduled_date } }, { scheduled_time: { _eq: scheduled_time } }, { status: { _in: ['scheduled', 'no_answer'] } }] })}&limit=1`);
        if (same.length) return fail('This wake-up call is already scheduled.', 409);

        const created = await directus('wakeup_calls_hos', { method: 'POST', body: { ...b, scheduled_time, status: 'scheduled', attempts: 0 } });
        return NextResponse.json({ data: created }, { status: 201 });
    });
}

/** PATCH: log an attempt. Second failed call marks no_answer and says to send Bell/Security (spec 6.2). */
export async function PATCH(request: Request) {
    return withStaff(async (userId) => {
        const parsed = patchSchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return fail('Invalid update.', 400);
        const { id, outcome } = parsed.data;
        const call = await directus<Call>(`wakeup_calls_hos/${id}`).catch(() => null);
        if (!call) return fail('Wake-up call not found.', 404);
        // After two failed calls the status is no_answer, but Bell or Security can still knock, so it can still be completed or logged again.
        if (call.status !== 'scheduled' && call.status !== 'no_answer') return fail(`This call is already ${call.status}.`, 409);
        if (call.status === 'no_answer' && outcome === 'cancelled') return fail('Escalated calls cannot be cancelled. Log the knock result.', 409);

        const attempts = outcome === 'cancelled' ? call.attempts : call.attempts + 1;
        const escalate = outcome === 'no_answer' && attempts >= 2;
        const status = outcome === 'no_answer' ? (escalate ? 'no_answer' : 'scheduled') : outcome;
        const updated = await directus(`wakeup_calls_hos/${id}`, {
            method: 'PATCH',
            body: { status, attempts, ...(outcome === 'completed' && { completed_by: userId, completed_at: nowUtc() }) },
        });
        return NextResponse.json({ data: updated, escalate, message: escalate ? 'Two failed calls. Send Bell or Security to knock.' : undefined });
    });
}
