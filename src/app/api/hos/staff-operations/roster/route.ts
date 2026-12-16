import { NextResponse } from 'next/server';
import { z } from 'zod';
import { addDays, dayNumber, directus, fail, filterParam, isSupervisor, manilaNow, toMinutes, withStaff } from '../_lib';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CODES = { AM: ['06:00:00', '14:00:00'], PM: ['14:00:00', '22:00:00'], GY: ['22:00:00', '06:00:00'] } as const;
const DEPARTMENTS = ['Front Desk', 'Housekeeping', 'Concierge / Bell', 'Engineering', 'Security'] as const;
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const clock = z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/);
const withSeconds = (t: string) => (t.length === 5 ? `${t}:00` : t);

/** The staff list is staff_profiles_hos (the same list the old Staff Roster page uses). Its dept names differ from the spec names. */
const DEPT_MAP: Record<string, (typeof DEPARTMENTS)[number]> = {
    'Front Desk': 'Front Desk',
    Housekeeping: 'Housekeeping',
    Security: 'Security',
    Maintenance: 'Engineering',
    'Spa & Concierge': 'Concierge / Bell',
};

const postSchema = z.object({
    emp_code: z.string().trim().min(1).max(32),
    department: z.enum(DEPARTMENTS).optional(),
    shift_date: date,
    shift_code: z.enum(['AM', 'PM', 'GY', 'OFF', 'LEAVE']),
    start_time: clock.optional(),
    end_time: clock.optional(),
    assigned_zone_or_floor: z.string().trim().max(40).optional(),
});
const patchSchema = z.object({
    id: z.number().int().positive(),
    published: z.boolean().optional(),
    status: z.enum(['scheduled', 'on_duty', 'completed', 'absent', 'leave']).optional(),
    assigned_zone_or_floor: z.string().trim().max(40).optional(),
    shift_code: z.enum(['AM', 'PM', 'GY', 'OFF', 'LEAVE']).optional(),
}).refine((b) => Object.keys(b).length > 1, 'Nothing to change.');

interface Row { id: number; emp_code: string | null; department: string; shift_date: string; shift_code: string; start_time: string | null; end_time: string | null; published: boolean; status: string }
interface Profile { emp_code: string; full_name: string; dept: string; role_title: string }

/** Active staff with the department already mapped to the spec names. Profiles with an unknown dept are left out. */
async function activeStaff() {
    const rows = await directus<Profile[]>(`staff_profiles_hos?${filterParam({ active: { _eq: true } })}&fields=emp_code,full_name,dept,role_title&sort=full_name&limit=500`);
    return rows.filter((r) => DEPT_MAP[r.dept]).map((r) => ({ emp_code: r.emp_code, full_name: r.full_name, role_title: r.role_title, department: DEPT_MAP[r.dept] }));
}

/** Absolute minutes window of a shift. A shift that ends before it starts crosses midnight. */
const windowOf = (r: { shift_date: string; start_time: string | null; end_time: string | null }) => {
    if (!r.start_time || !r.end_time) return null;
    const start = dayNumber(r.shift_date) * 1440 + toMinutes(r.start_time);
    let end = dayNumber(r.shift_date) * 1440 + toMinutes(r.end_time);
    if (end <= start) end += 1440;
    return [start, end] as const;
};

/** Spec 9.1: the same staff member (emp_code) cannot have overlapping shifts. Back-to-back shifts are allowed. */
async function overlaps(empCode: string, d: string, start: string, end: string, excludeId?: number) {
    const mine = windowOf({ shift_date: d, start_time: start, end_time: end });
    const near = await directus<Row[]>(`staff_roster_hos?${filterParam({ _and: [{ emp_code: { _eq: empCode } }, { shift_date: { _between: [addDays(d, -1), addDays(d, 1)] } }] })}&limit=20`);
    return near.some((r) => {
        if (r.id === excludeId) return false;
        const w = windowOf(r);
        return !!(mine && w && mine[0] < w[1] && w[0] < mine[1]);
    });
}

/** OFF and LEAVE have no hours, so the overlap check cannot see them. A day with OFF or LEAVE must be changed, not doubled. */
async function dayTaken(empCode: string, d: string, isRest: boolean) {
    const same = await directus<Row[]>(`staff_roster_hos?${filterParam({ _and: [{ emp_code: { _eq: empCode } }, { shift_date: { _eq: d } }] })}&limit=20`);
    return same.some((r) => isRest || r.shift_code === 'OFF' || r.shift_code === 'LEAVE');
}

/** GET /api/hos/staff-operations/roster?from=&to=&department= with who is on duty now and the occupancy overlay. */
export async function GET(request: Request) {
    return withStaff(async () => {
        const q = new URL(request.url).searchParams;
        const now = manilaNow();
        const from = date.safeParse(q.get('from')).success ? (q.get('from') as string) : now.date;
        const to = date.safeParse(q.get('to')).success ? (q.get('to') as string) : addDays(from, 6);
        const where: Record<string, unknown>[] = [{ shift_date: { _between: [from, to] } }];
        if (q.get('department') && q.get('department') !== 'All') where.push({ department: { _eq: q.get('department') } });

        const [rows, rooms, stays, staff, canEdit] = await Promise.all([
            directus<Row[]>(`staff_roster_hos?${filterParam({ _and: where })}&sort=shift_date&limit=1000`),
            directus<{ count: { id: string } }[]>('rooms_hos?aggregate[count]=id').catch(() => []),
            directus<{ check_in: string; check_out: string }[]>(`reservations_hos?${filterParam({ _and: [{ status: { _in: ['Checked-In', 'paid'] } }, { check_in: { _lte: `${to}T23:59:59` } }, { check_out: { _gte: from } }] })}&fields=check_in,check_out&limit=3000`).catch(() => []),
            activeStaff(),
            isSupervisor(),
        ]);
        const nowAbs = dayNumber(now.date) * 1440 + now.minutes;
        const roster = rows.map((r) => {
            const w = windowOf(r);
            return { ...r, onDuty: !!w && r.published && r.status !== 'absent' && r.status !== 'leave' && nowAbs >= w[0] && nowAbs < w[1] };
        });
        // Overlay: one active reservation counts as one occupied room (an approximation).
        const totalRooms = Number(rooms[0]?.count?.id ?? 0);
        const overlay = Array.from({ length: dayNumber(to) - dayNumber(from) + 1 }, (_, i) => {
            const d = addDays(from, i);
            const occupied = stays.filter((s) => s.check_in.slice(0, 10) <= d && s.check_out.slice(0, 10) > d).length;
            return {
                date: d,
                arrivals: stays.filter((s) => s.check_in.slice(0, 10) === d).length,
                departures: stays.filter((s) => s.check_out.slice(0, 10) === d).length,
                occupancyPct: totalRooms ? Math.round((occupied / totalRooms) * 100) : null,
            };
        });
        return NextResponse.json({ source: 'directus', data: { from, to, roster, staff, canEdit, overlay, totalRooms } });
    });
}

/** POST: add a shift to the roster (not published yet). The staff member comes from staff_profiles_hos by emp_code. */
export async function POST(request: Request) {
    return withStaff(async () => {
        const parsed = postSchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return fail('Check the shift details.', 400);
        if (!(await isSupervisor())) return fail('Only a department head, HR or manager can edit the roster.', 403);
        const b = parsed.data;
        const person = (await activeStaff()).find((p) => p.emp_code === b.emp_code);
        if (!person) return fail('Staff member not found or not active.', 404);
        if (b.department && b.department !== person.department) return fail(`${person.full_name} belongs to ${person.department}.`, 409);

        const isRest = b.shift_code === 'OFF' || b.shift_code === 'LEAVE';
        const [defStart, defEnd] = b.shift_code in CODES ? CODES[b.shift_code as keyof typeof CODES] : [null, null];
        const start = isRest ? null : withSeconds(b.start_time ?? defStart ?? '');
        const end = isRest ? null : withSeconds(b.end_time ?? defEnd ?? '');
        if (start && end && start === end) return fail('Start and end time cannot be the same.', 400);

        if (await dayTaken(b.emp_code, b.shift_date, isRest)) return fail(isRest ? 'This staff member already has a shift that day. Change it instead.' : 'This staff member is set to OFF or LEAVE that day. Change it instead.', 409);
        if (start && end && (await overlaps(b.emp_code, b.shift_date, start, end))) return fail('This staff member already has a shift at that time.', 409);

        const created = await directus('staff_roster_hos', {
            method: 'POST',
            body: {
                emp_code: b.emp_code, department: person.department, shift_date: b.shift_date, shift_code: b.shift_code,
                start_time: start, end_time: end, assigned_zone_or_floor: b.assigned_zone_or_floor ?? null,
                status: b.shift_code === 'LEAVE' ? 'leave' : 'scheduled', published: false,
            },
        });
        return NextResponse.json({ data: created }, { status: 201 });
    });
}

/** PATCH: publish, change status or zone, or change the shift code (overlap is checked again and the shift goes back to draft). */
export async function PATCH(request: Request) {
    return withStaff(async () => {
        const parsed = patchSchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? 'Invalid change.', 400);
        if (!(await isSupervisor())) return fail('Only a department head, HR or manager can edit the roster.', 403);
        const { id, shift_code, ...rest } = parsed.data;
        const row = await directus<Row>(`staff_roster_hos/${id}`).catch(() => null);
        if (!row) return fail('Shift not found.', 404);
        if (!row.emp_code) return fail('This shift has no staff code. Add it again from the roster.', 409);
        const body: Record<string, unknown> = { ...rest };
        if (shift_code) {
            if (shift_code === 'OFF' || shift_code === 'LEAVE') {
                Object.assign(body, { shift_code, start_time: null, end_time: null, status: shift_code === 'LEAVE' ? 'leave' : 'scheduled', published: false });
            } else {
                const [start, end] = CODES[shift_code];
                if (await overlaps(row.emp_code, row.shift_date, start, end, id)) return fail('This staff member already has a shift at that time.', 409);
                Object.assign(body, { shift_code, start_time: start, end_time: end, status: rest.status ?? 'scheduled', published: false });
            }
        }
        return NextResponse.json({ data: await directus(`staff_roster_hos/${id}`, { method: 'PATCH', body }) });
    });
}
