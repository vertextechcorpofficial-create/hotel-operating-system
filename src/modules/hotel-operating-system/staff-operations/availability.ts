import { directus, filterParam, manilaNow, windowOf, absMinutes } from "@/app/api/hos/staff-operations/_lib";

type Availability = { id: string; name: string; shift: "Morning" | "Swing" | "Graveyard" | "" };
interface Row { emp_code: string | null; shift_date: string; shift_code: string; start_time: string | null; end_time: string | null; status: string }

/**
 * Spec section 4: driver and therapist pickers follow who is on shift right now in the published Staff Operations roster.
 * Takes the old schedule list and overrides the staff that have a published shift today (or a night shift still running).
 * Everyone else is left as before, so nothing changes until a roster is published.
 */
export async function withStaffOpsRoster(list: Availability[]): Promise<Availability[]> {
    try {
        const now = manilaNow();
        const nowAbs = absMinutes(now.date, now.minutes);
        const yesterday = new Date(Date.parse(`${now.date}T00:00:00Z`) - 86400000).toISOString().slice(0, 10);
        const rows = await directus<Row[]>(`staff_roster_hos?${filterParam({ _and: [{ shift_date: { _between: [yesterday, now.date] } }, { published: { _eq: true } }] })}&limit=500`);
        const live = (r: Row) => {
            const w = windowOf(r);
            return !!w && r.status !== "absent" && r.status !== "leave" && nowAbs >= w[0] && nowAbs < w[1];
        };
        return list.map((person) => {
            const mine = rows.filter((r) => r.emp_code === person.id);
            const current = mine.find(live);
            if (current) return { ...person, shift: current.shift_code === "PM" ? "Swing" : current.shift_code === "GY" ? "Graveyard" : "Morning" };
            return mine.some((r) => r.shift_date.slice(0, 10) === now.date) ? { ...person, shift: "" } : person;
        });
    } catch {
        return list;
    }
}
