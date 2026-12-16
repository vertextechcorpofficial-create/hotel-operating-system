import { NextResponse } from 'next/server';
import { directus, filterParam, userNames, utcMs, withStaff } from '../_lib';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface Note { id: number; business_date: string; shift_code: string; department: string; room_number: string | null; priority: string; created_by: number | null; created_at: string | null; resolved_by: number | null; resolved_at: string | null }
interface Ack { business_date: string; shift_code: string; department: string; acknowledged_by: number | null; acknowledged_at: string | null }
interface Call { id: number; room_number: string; scheduled_date: string; scheduled_time: string; attempts: number; completed_by: number | null; completed_at: string | null }

/**
 * GET /api/hos/staff-operations/audit
 * Read-only audit trail built from the author, resolver and sign-off fields already saved in Directus (spec 7.2).
 * Nothing here can be edited or deleted. Roster edits are not listed because staff_roster_hos has no author fields.
 */
export async function GET() {
    return withStaff(async () => {
        const [notes, acks, calls] = await Promise.all([
            directus<Note[]>(`shift_handover_notes_hos?sort=-created_at&limit=200&fields=id,business_date,shift_code,department,room_number,priority,created_by,created_at,resolved_by,resolved_at`),
            directus<Ack[]>(`shift_handover_acks_hos?sort=-acknowledged_at&limit=200`),
            directus<Call[]>(`wakeup_calls_hos?${filterParam({ completed_at: { _nnull: true } })}&sort=-completed_at&limit=200`),
        ]);
        const names = await userNames([...notes.flatMap((n) => [n.created_by, n.resolved_by]), ...acks.map((a) => a.acknowledged_by), ...calls.map((c) => c.completed_by)]);
        const who = (id: number | null) => (id ? (names[id] ?? `User ${id}`) : 'System');
        const room = (r: string | null) => (r ? `, room ${r}` : '');

        const entries: { at: number; by: string; action: string; detail: string }[] = [];
        for (const n of notes) {
            const at = utcMs(n.created_at);
            if (at) entries.push({ at, by: who(n.created_by), action: n.priority === 'pinned' ? 'pinned handover note posted' : 'handover note posted', detail: `#${n.id} ${n.department} ${n.business_date} ${n.shift_code}${room(n.room_number)}` });
            const done = utcMs(n.resolved_at);
            if (done) entries.push({ at: done, by: who(n.resolved_by), action: 'handover note resolved', detail: `#${n.id} ${n.department} ${n.business_date} ${n.shift_code}${room(n.room_number)}` });
        }
        for (const a of acks) {
            const at = utcMs(a.acknowledged_at);
            if (at) entries.push({ at, by: who(a.acknowledged_by), action: 'handover acknowledged', detail: `${a.department}: ${a.business_date} ${a.shift_code}` });
        }
        for (const c of calls) {
            const at = utcMs(c.completed_at);
            if (at) entries.push({ at, by: who(c.completed_by), action: 'wake-up call completed', detail: `Room ${c.room_number} ${c.scheduled_date} ${c.scheduled_time.slice(0, 5)}, ${c.attempts} attempt${c.attempts === 1 ? '' : 's'}` });
        }
        entries.sort((a, b) => b.at - a.at);
        return NextResponse.json({ source: 'directus', data: { audit: entries.slice(0, 300) } });
    });
}
