import { NextResponse } from 'next/server';
import { addDays, absMinutes, directus, filterParam, manilaNow, windowOf, withStaff } from '../_lib';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface Shift { emp_code: string | null; department: string; shift_date: string; shift_code: string; start_time: string | null; end_time: string | null; assigned_zone_or_floor: string | null; published: boolean; status: string }

/**
 * GET /api/hos/staff-operations/on-duty?department=Housekeeping
 * The contract for dispatch modules (spec section 4): who is on duty right now, from the published roster.
 * Department names: Front Desk, Housekeeping, Concierge / Bell, Engineering, Security. Leave it out for all departments.
 */
export async function GET(request: Request) {
    return withStaff(async () => {
        const dept = new URL(request.url).searchParams.get('department');
        const now = manilaNow();
        const nowAbs = absMinutes(now.date, now.minutes);
        const where: Record<string, unknown>[] = [
            { shift_date: { _between: [addDays(now.date, -1), now.date] } },
            { published: { _eq: true } },
            { shift_code: { _in: ['AM', 'PM', 'GY'] } },
        ];
        if (dept && dept !== 'All') where.push({ department: { _eq: dept } });

        const shifts = await directus<Shift[]>(`staff_roster_hos?${filterParam({ _and: where })}&limit=300`);
        const live = shifts.filter((s) => {
            const w = windowOf(s);
            return !!s.emp_code && !!w && s.status !== 'absent' && s.status !== 'leave' && nowAbs >= w[0] && nowAbs < w[1];
        });

        const codes = [...new Set(live.map((s) => s.emp_code as string))];
        const profiles = codes.length
            ? await directus<{ emp_code: string; full_name: string; role_title: string }[]>(`staff_profiles_hos?${filterParam({ emp_code: { _in: codes } })}&fields=emp_code,full_name,role_title&limit=${codes.length}`)
            : [];
        const byCode = new Map(profiles.map((p) => [p.emp_code, p]));

        const staff = live.map((s) => ({
            emp_code: s.emp_code as string,
            name: byCode.get(s.emp_code as string)?.full_name ?? (s.emp_code as string),
            role_title: byCode.get(s.emp_code as string)?.role_title ?? '',
            department: s.department,
            shift_code: s.shift_code,
            zone: s.assigned_zone_or_floor ?? '',
            until: (s.end_time ?? '').slice(0, 5),
        })).sort((a, b) => a.name.localeCompare(b.name));
        return NextResponse.json({ source: 'directus', data: { department: dept && dept !== 'All' ? dept : 'All', staff } });
    });
}
