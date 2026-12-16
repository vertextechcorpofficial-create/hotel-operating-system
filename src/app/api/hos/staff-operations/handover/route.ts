import { NextResponse } from 'next/server';
import { z } from 'zod';
import { addDays, currentShift, directus, fail, filterParam, nowUtc, previousShift, userNames, withStaff } from '../_lib';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const DEPARTMENTS = ['Front Desk', 'Housekeeping', 'Concierge / Bell', 'Engineering', 'Security'] as const;
const CATEGORIES = ['vip_alert', 'guest_request', 'room_issue', 'cash_note', 'general'] as const;

interface Note { id: number; business_date: string; shift_code: string; department: string; priority: string; requires_followup: boolean; status: string; created_by: number | null; resolved_by: number | null }
interface Ack { acknowledged_by: number | null }

const postSchema = z.object({
    department: z.enum(DEPARTMENTS),
    priority: z.enum(['normal', 'high', 'pinned']).default('normal'),
    category: z.enum(CATEGORIES).default('general'),
    room_number: z.string().trim().max(10, 'Room number is too long. Use only the room number, like 204.').optional(),
    reservation_id: z.number().int().positive().optional(),
    message: z.string().trim().min(1, 'Write a note first.').max(1000),
    requires_followup: z.boolean().default(false),
});

/** GET /api/hos/staff-operations/handover?date=&shift=&department=&pinned=1&followup=1 */
export async function GET(request: Request) {
    return withStaff(async () => {
        const q = new URL(request.url).searchParams;
        const cur = currentShift();
        const date = /^\d{4}-\d{2}-\d{2}$/.test(q.get('date') ?? '') ? (q.get('date') as string) : cur.date;
        const shift = ['AM', 'PM', 'GY'].includes(q.get('shift') ?? '') ? (q.get('shift') as string) : cur.shift;
        const dept = q.get('department');
        const prev = previousShift({ date, shift: shift as 'AM' | 'PM' | 'GY' });

        const where: Record<string, unknown>[] = [{ business_date: { _eq: date } }, { shift_code: { _eq: shift } }];
        if (dept && dept !== 'All') where.push({ department: { _eq: dept } });
        if (q.get('pinned') === '1') where.push({ priority: { _eq: 'pinned' } });
        if (q.get('followup') === '1') where.push({ requires_followup: { _eq: true } });

        const [notes, open, acks, ackHistory] = await Promise.all([
            directus<Note[]>(`shift_handover_notes_hos?${filterParam({ _and: where })}&sort=-created_at&limit=200`),
            // Spec 6.1: follow-up notes that are not resolved roll into every later shift. Pinned notes stay until unpinned or resolved.
            directus<Note[]>(`shift_handover_notes_hos?${filterParam({ _and: [{ _or: [{ requires_followup: { _eq: true } }, { priority: { _eq: 'pinned' } }] }, { status: { _neq: 'resolved' } }] })}&sort=business_date&limit=500`),
            directus<Ack[]>(`shift_handover_acks_hos?${filterParam({ _and: [{ business_date: { _eq: prev.date } }, { shift_code: { _eq: prev.shift } }] })}&limit=50`),
            directus<Ack[]>(`shift_handover_acks_hos?${filterParam({ business_date: { _gte: addDays(cur.date, -3) } })}&limit=100`),
        ]);
        const shown = new Set(notes.map((n) => n.id));
        const carryover = open.filter((n) => !shown.has(n.id))
            .filter((n) => !dept || dept === 'All' || n.department === dept);
        const names = await userNames([...notes, ...carryover].flatMap((n) => [n.created_by, n.resolved_by]).concat([...acks, ...ackHistory].map((a) => a.acknowledged_by)));
        return NextResponse.json({ source: 'directus', data: { date, shift, previous: prev, notes, carryover, previousAcks: acks, ackHistory, names } });
    });
}

/** POST /api/hos/staff-operations/handover: post a note. Author, date and shift are set by the server. */
export async function POST(request: Request) {
    return withStaff(async (userId) => {
        const parsed = postSchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? 'Invalid note.', 400);
        const b = parsed.data;
        const cur = currentShift();
        const created = await directus('shift_handover_notes_hos', {
            method: 'POST',
            body: { ...b, business_date: cur.date, shift_code: cur.shift, status: 'open', created_by: userId, created_at: nowUtc() },
        });
        return NextResponse.json({ data: created }, { status: 201 });
    });
}
