import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { decodeJwtPayload, COOKIE_NAME } from '@/lib/auth-utils';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || process.env.API_BASE_URL;

export const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/** Dates are saved as UTC without a zone, to match Directus dateTime fields. */
export const nowUtc = () => new Date().toISOString().slice(0, 19);
export const toMillis = (value: string) => Date.parse(/(Z|[+-]\d\d:\d\d)$/.test(value) ? value : `${value}Z`);

export async function directus<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
    if (!API_BASE_URL) throw new Error('Missing API configuration.');
    const token = process.env.DIRECTUS_STATIC_TOKEN;
    const res = await fetch(`${API_BASE_URL}/items/${path}`, {
        method: init.method ?? 'GET',
        cache: 'no-store',
        headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: init.body ? JSON.stringify(init.body) : undefined,
    });
    if (!res.ok) throw new Error(`Directus ${res.status} on ${path.split('?')[0]}: ${await res.text()}`);
    return ((await res.json()) as { data: T }).data;
}

export const filterParam = (filter: unknown) => `filter=${encodeURIComponent(JSON.stringify(filter))}`;

export async function staffUserId(): Promise<number | null> {
    const token = (await cookies()).get(COOKIE_NAME)?.value;
    const payload = token ? decodeJwtPayload(token) : null;
    if (!payload?.sub) return null;
    if (typeof payload.exp === 'number' && payload.exp * 1000 < Date.now()) return null;
    const id = parseInt(String(payload.sub), 10);
    return Number.isFinite(id) && id > 0 ? id : null;
}

/**
 * Complimentary parking needs a supervisor (spec 7.1). Role names are not fixed in the app,
 * so allowed roles come from VALET_COMPLIMENTARY_ROLES in .env (comma separated, example: Admin,Manager,Concierge Supervisor).
 * If the variable is empty, the check is off and everyone is allowed.
 */
export async function canMarkComplimentary(): Promise<boolean> {
    const allowed = (process.env.VALET_COMPLIMENTARY_ROLES ?? '').split(',').map((r) => r.trim().toLowerCase()).filter(Boolean);
    if (!allowed.length) return true;
    const token = (await cookies()).get(COOKIE_NAME)?.value;
    const role = (token ? decodeJwtPayload(token)?.role : '') ?? '';
    return allowed.includes(String(role).trim().toLowerCase());
}

/** Login check and error handling shared by all valet routes. */
export async function withStaff(run: (userId: number) => Promise<NextResponse>) {
    try {
        const userId = await staffUserId();
        if (!userId) return fail('Unauthorized.', 401);
        return await run(userId);
    } catch (error) {
        console.error('Valet API error:', error);
        if (error instanceof Error && /Directus 40[13]/.test(error.message)) {
            return fail('Directus blocked this request. Give the API token Read, Create and Update on the valet tables.', 503);
        }
        return fail('Server Error', 500);
    }
}

export const logCustody = (ticketId: number, action: string, userId: number) =>
    directus('valet_custody_logs_hos', {
        method: 'POST',
        body: { ticket_id: ticketId, action, performed_by: userId, performed_at: nowUtc() },
    });
