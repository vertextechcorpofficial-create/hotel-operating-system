import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { decodeJwtPayload, COOKIE_NAME } from '@/lib/auth-utils';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || process.env.API_BASE_URL;

export const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/** Times are saved in UTC without a zone, to match Directus dateTime fields. */
export const nowUtc = () => new Date().toISOString().slice(0, 19);

export async function directus<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
    if (!API_BASE_URL) throw new Error('Missing API configuration.');
    const token = process.env.DIRECTUS_STATIC_TOKEN;
    const res = await fetch(`${API_BASE_URL}/items/${path}`, {
        method: init.method ?? 'GET',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: init.body ? JSON.stringify(init.body) : undefined,
    });
    if (!res.ok) throw new Error(`Directus ${res.status} on ${path.split('?')[0]}: ${await res.text()}`);
    return ((await res.json()) as { data: T }).data;
}

export const filterParam = (filter: unknown) => `filter=${encodeURIComponent(JSON.stringify(filter))}`;

/** Shifts: AM 06-14, PM 14-22, GY 22-06 (Asia/Manila, spec 2.1 and 9.3). GY belongs to the date it starts on. */
export type ShiftCode = 'AM' | 'PM' | 'GY';
export const SHIFT_START_HOUR: Record<ShiftCode, number> = { AM: 6, PM: 14, GY: 22 };
const manila = (d = new Date()) => new Date(d.getTime() + 8 * 3600000);
const isoDate = (d: Date) => d.toISOString().slice(0, 10);
export const addDays = (date: string, n: number) => isoDate(new Date(Date.parse(`${date}T00:00:00Z`) + n * 86400000));

export function currentShift(now = new Date()): { date: string; shift: ShiftCode } {
    const m = manila(now), h = m.getUTCHours();
    return { date: h < 6 ? addDays(isoDate(m), -1) : isoDate(m), shift: h < 6 || h >= 22 ? 'GY' : h < 14 ? 'AM' : 'PM' };
}
export function previousShift(cur: { date: string; shift: ShiftCode }): { date: string; shift: ShiftCode } {
    if (cur.shift === 'PM') return { date: cur.date, shift: 'AM' };
    if (cur.shift === 'GY') return { date: cur.date, shift: 'PM' };
    return { date: addDays(cur.date, -1), shift: 'GY' };
}

export async function staffUserId(): Promise<number | null> {
    const token = (await cookies()).get(COOKIE_NAME)?.value;
    const payload = token ? decodeJwtPayload(token) : null;
    if (!payload?.sub) return null;
    if (typeof payload.exp === 'number' && payload.exp * 1000 < Date.now()) return null;
    const id = parseInt(String(payload.sub), 10);
    return Number.isFinite(id) && id > 0 ? id : null;
}

/** No role checks yet: no HOS module has RBAC. When roles are defined, add the checks inside withStaff or in each route. */
/** Login check and error handling shared by all staff-operations routes. */
export async function withStaff(run: (userId: number) => Promise<NextResponse>) {
    try {
        const userId = await staffUserId();
        if (!userId) return fail('Unauthorized.', 401);
        return await run(userId);
    } catch (error) {
        console.error('Staff operations API error:', error);
        if (error instanceof Error && /Directus 40[13]/.test(error.message)) {
            return fail('Directus blocked this request. Give the API token Read, Create and Update on the staff operations tables.', 503);
        }
        return fail('Server Error', 500);
    }
}

/** Current Asia/Manila date and minutes since midnight. */
export function manilaNow(now = new Date()) {
    const m = new Date(now.getTime() + 8 * 3600000);
    return { date: m.toISOString().slice(0, 10), minutes: m.getUTCHours() * 60 + m.getUTCMinutes() };
}
export const toMinutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
export const dayNumber = (date: string) => Math.floor(Date.parse(`${date}T00:00:00Z`) / 86400000);

/**
 * Absolute minutes window of a roster shift (Asia/Manila). A shift that ends before it starts crosses midnight.
 * OFF and LEAVE have no hours, so they return null.
 */
export const windowOf = (r: { shift_date: string; start_time: string | null; end_time: string | null }) => {
    if (!r.start_time || !r.end_time) return null;
    const start = dayNumber(r.shift_date) * 1440 + toMinutes(r.start_time);
    let end = dayNumber(r.shift_date) * 1440 + toMinutes(r.end_time);
    if (end <= start) end += 1440;
    return [start, end] as const;
};

/** Absolute minutes for a Manila date and clock time, the same scale as windowOf. */
export const absMinutes = (date: string, minutes: number) => dayNumber(date) * 1440 + minutes;

/** Directus stores times in UTC without a zone. This returns epoch milliseconds, or null when empty. */
export const utcMs = (v: string | null | undefined) => (v ? Date.parse(/[zZ]|[+-]\d{2}:?\d{2}$/.test(v) ? v : `${v}Z`) : null);

/**
 * Names for user ids (created_by, resolved_by and so on). Reads /users in Directus. If the token cannot read users,
 * the names stay empty and the pages fall back to "User 370".
 */
export async function userNames(ids: (number | null | undefined)[]): Promise<Record<number, string>> {
    const list = [...new Set(ids.filter((n): n is number => typeof n === 'number' && n > 0))];
    if (!list.length || !API_BASE_URL) return {};
    try {
        const token = process.env.DIRECTUS_STATIC_TOKEN;
        const res = await fetch(`${API_BASE_URL}/users?filter=${encodeURIComponent(JSON.stringify({ id: { _in: list } }))}&fields=id,first_name,last_name,email&limit=${list.length}`, {
            cache: 'no-store',
            headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (!res.ok) return {};
        const rows = ((await res.json()) as { data?: { id: number | string; first_name: string | null; last_name: string | null; email: string | null }[] }).data ?? [];
        return Object.fromEntries(rows.map((u) => [Number(u.id), [u.first_name, u.last_name].filter(Boolean).join(' ').trim() || u.email || `User ${u.id}`]));
    } catch {
        return {};
    }
}
