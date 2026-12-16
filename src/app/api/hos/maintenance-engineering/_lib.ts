import { directus, fail, filterParam, nowUtc, staffUserId } from '../staff-operations/_lib';
import { getRoomOpsStore, pushRoomOpsAudit } from '@/modules/hotel-operating-system/room-management/lib/room-ops-store';
import { CATEGORIES, manilaDay, type Asset, type Policy, type Ticket } from '@/modules/hotel-operating-system/maintenance-engineering/shared';
import { NextResponse } from 'next/server';

export { directus, fail, filterParam, nowUtc, staffUserId };
export const ORDERS = 'maintenance_work_orders_hos';
export const today = () => manilaDay(Date.now());
export const truthy = (v: unknown) => v === true || v === 1 || v === '1';
export const relId = (v: unknown): number | null => (typeof v === 'number' ? v : v && typeof v === 'object' ? Number((v as { id: number }).id) : null);

const busy = new Set<string>();
/** Refuses a second identical write while the first is still running (one app server). */
export async function once(key: string, run: () => Promise<NextResponse>) {
    if (busy.has(key)) return fail('This is already being saved. Refresh and try again.', 409);
    busy.add(key);
    try {
        return await run();
    } finally {
        busy.delete(key);
    }
}

/** Login check and error handling. No role checks: HOS has no RBAC yet. */
export async function withMaintenance(run: (userId: number) => Promise<NextResponse>) {
    try {
        const userId = await staffUserId();
        if (!userId) return fail('Unauthorized.', 401);
        return await run(userId);
    } catch (error) {
        console.error('Maintenance API error:', error);
        if (error instanceof Error && /Directus 40[134]/.test(error.message)) {
            return fail('Directus blocked this request. Run the maintenance setup script and give the API token access to the maintenance tables.', 503);
        }
        return fail('Server Error', 500);
    }
}

export const audit = (entry: { work_order_id: number | null; room_id: number | null; action: string; detail?: string; user_id: number }) =>
    directus('maintenance_audit_hos', { method: 'POST', body: { ...entry, created_at: nowUtc() } });

export async function isOccupied(roomId: number, operationalStatus: number | null) {
    if (operationalStatus === 2) return true;
    const items = await directus<unknown[]>(`reservation_items_hos?limit=1&fields=id&${filterParam({ _and: [
        { room_id: { _eq: roomId } }, { night_date: { _eq: today() } }, { reservation_id: { status: { _eq: 'Checked-In' } } },
    ] })}`);
    return items.length > 0;
}

/** Keeps the in-memory room store (used by check-in and Room Management) in step with Directus. */
function syncStore(roomId: number, blocked: boolean, roomNumber: string, userId: number) {
    const store = getRoomOpsStore();
    const override = store.roomOverrides[roomId];
    if (override) {
        delete override.isOoo;
        delete override.operationalStatusId;
        delete override.housekeepingStatusId;
    }
    const room = store.rooms.find((r) => r.id === roomId);
    if (room) {
        room.isOoo = blocked;
        room.operationalStatusId = blocked ? 5 : 1;
        if (!blocked) { room.housekeepingStatusId = 2; room.cleanStatus = 'Dirty'; }
    }
    pushRoomOpsAudit({ id: roomId, roomNumber }, blocked ? 'ooo_hold' : 'ooo_release',
        blocked ? 'Out of Order set by Maintenance.' : 'Out of Order cleared by Maintenance; room marked Dirty.', `Staff #${userId}`);
}

/**
 * The only place that sets or clears Out of Order (spec 8.2, 9.1, 9.3).
 * "pending" means a guest is still in the room: the block applies on a later load, after check-out.
 */
export async function syncRoomOoo(roomId: number, userId: number): Promise<'blocked' | 'pending' | 'released' | 'none'> {
    const [room, tickets] = await Promise.all([
        directus<{ room_number: string; operational_status_id: unknown; is_ooo: unknown; ooo_reason: string | null; ooo_until: string | null }>(
            `rooms_hos/${roomId}?fields=room_number,operational_status_id,is_ooo,ooo_reason,ooo_until`),
        directus<Ticket[]>(`${ORDERS}?limit=-1&${filterParam({ _and: [{ room_id: { _eq: roomId } }, { status: { _nin: ['verified', 'cancelled'] } }] })}`),
    ]);
    const blockers = tickets.filter((t) => truthy(t.blocks_availability));
    const save = (body: Record<string, unknown>) => directus(`rooms_hos/${roomId}`, { method: 'PATCH', body: { ...body, updated_by: userId } });

    const current = room.ooo_reason ?? '';
    const opStatus = relId(room.operational_status_id);
    // A block set by hand (Room Management) must survive after the repair is verified.
    const held = current.startsWith('HOLD:') ? current.slice(5).split(' | ')[0]
        : (truthy(room.is_ooo) ? !/^(WO|PM)-/.test(current) : opStatus === 5) ? current || 'Manual hold' : null;

    if (blockers.length) {
        const codes = blockers.map((t) => t.ticket_code).join(', ');
        const reason = held ? `HOLD:${held} | ${codes}` : codes;
        const until = blockers.map((t) => t.eta).filter(Boolean).sort().pop() ?? null;
        if (truthy(room.is_ooo) && (!held || current.startsWith('HOLD:'))) {
            if (current !== reason || (room.ooo_until ?? null) !== until || opStatus !== 5) await save({ ooo_reason: reason, ooo_until: until, operational_status_id: 5 });
            return 'blocked';
        }
        if (await isOccupied(roomId, opStatus)) return 'pending';
        await save({ is_ooo: true, ooo_reason: reason, ooo_until: until, operational_status_id: 5 });
        await audit({ work_order_id: blockers[0].id, room_id: roomId, action: 'ooo_start', detail: codes, user_id: userId });
        syncStore(roomId, true, room.room_number, userId);
        return 'blocked';
    }
    // Only release blocks that this module made, never a manual Out of Order.
    if (truthy(room.is_ooo) && current.startsWith('HOLD:')) {
        await save({ ooo_reason: held, operational_status_id: 5 });
        await audit({ work_order_id: null, room_id: roomId, action: 'ooo_end', detail: current.split(' | ')[1], user_id: userId });
        return 'none';
    }
    if (!truthy(room.is_ooo) || !/^(WO|PM)-/.test(current)) return 'none';
    await save({ is_ooo: false, ooo_reason: null, ooo_until: null, operational_status_id: 1, housekeeping_status_id: 2 });
    await audit({ work_order_id: null, room_id: roomId, action: 'ooo_end', detail: room.ooo_reason ?? undefined, user_id: userId });
    syncStore(roomId, false, room.room_number, userId);
    return 'released';
}

/** Ticket codes that currently block a room. Empty when the maintenance tables are not set up yet. */
export async function maintenanceHold(roomId: number): Promise<string | null> {
    try {
        const tickets = await directus<Ticket[]>(`${ORDERS}?limit=-1&${filterParam({ _and: [{ room_id: { _eq: roomId } }, { status: { _nin: ['verified', 'cancelled'] } }] })}`);
        return tickets.filter((t) => truthy(t.blocks_availability)).map((t) => t.ticket_code).join(', ') || null;
    } catch (error) {
        console.warn('Maintenance check skipped:', error);
        return null;
    }
}

export async function validCategory(code: string) {
    if ((CATEGORIES as readonly string[]).includes(code)) return true;
    const found = await directus<Policy[]>(`maintenance_policies_hos?limit=1&${filterParam({ _and: [{ kind: { _eq: 'category' } }, { code: { _eq: code } }, { value: { _eq: 1 } }] })}`);
    return found.length > 0;
}

/** One work order per asset and due date, so running it again makes no duplicates. */
let generating: Promise<number> | null = null;
export function generatePm(userId: number) {
    generating ??= createDuePm(userId).finally(() => { generating = null; });
    return generating;
}

async function createDuePm(userId: number) {
    const assets = await directus<Asset[]>(`maintenance_assets_hos?limit=-1&${filterParam({ _and: [{ next_pm_at: { _lte: today() } }, { status: { _neq: 'decommissioned' } }] })}`);
    let created = 0;
    for (const a of assets) {
        if (!a.pm_interval_days || !a.next_pm_at) continue;
        const same = await directus<Ticket[]>(`${ORDERS}?limit=1&${filterParam({ _and: [{ asset_id: { _eq: a.id } }, { source_type: { _eq: 'preventive' } }, { due_date: { _eq: a.next_pm_at } }] })}`);
        if (same.length) continue;
        // The code holds asset and due date, and ticket_code is unique, so two runs at once cannot both insert.
        const code = `PM-${a.id}-${a.next_pm_at.replace(/-/g, '')}`;
        const ticket = await directus<Ticket>(ORDERS, {
            method: 'POST',
            body: {
                ticket_code: code, room_id: a.room_id, location_label: a.location || a.name, area_type: a.room_id ? 'room' : 'boh', asset_id: a.id,
                source_type: 'preventive', category: a.category, priority: 'medium', status: 'open', blocks_availability: false,
                description: `Preventive maintenance: ${a.name} (${a.asset_tag})`, due_date: a.next_pm_at,
                reported_by: userId, created_by: userId, updated_by: userId, created_at: nowUtc(),
            },
        });
        await audit({ work_order_id: ticket.id, room_id: a.room_id, action: 'created', detail: `${code} generated`, user_id: userId });
        created++;
    }
    return created;
}
