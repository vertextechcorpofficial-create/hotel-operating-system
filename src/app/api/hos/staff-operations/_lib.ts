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

/**
 * Pinning, unpinning and acknowledging are for supervisors (spec 2.3, 7.1). Role names are not fixed in the app,
 * so allowed roles come from STAFF_OPS_SUPERVISOR_ROLES in .env (comma separated, example: Admin,Manager,Supervisor).
 * If the variable is empty, the check is off and everyone is allowed.
 */
export async function isSupervisor(): Promise<boolean> {
    const allowed = (process.env.STAFF_OPS_SUPERVISOR_ROLES ?? '').split(',').map((r) => r.trim().toLowerCase()).filter(Boolean);
    if (!allowed.length) return true;
    const token = (await cookies()).get(COOKIE_NAME)?.value;
    const role = (token ? decodeJwtPayload(token)?.role : '') ?? '';
    return allowed.includes(String(role).trim().toLowerCase());
}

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
