import { directus, fail, filterParam, nowUtc, staffUserId } from '../staff-operations/_lib';
import { getRoomOpsStore, pushRoomOpsAudit } from '@/modules/hotel-operating-system/room-management/lib/room-ops-store';
import { manilaDay, type Ticket } from '@/modules/hotel-operating-system/maintenance-engineering/shared';
import { NextResponse } from 'next/server';

export { directus, fail, filterParam, nowUtc, staffUserId };
export const ORDERS = 'maintenance_work_orders_hos';
export const today = () => manilaDay(Date.now());
export const truthy = (v: unknown) => v === true || v === 1 || v === '1';
export const relId = (v: unknown): number | null => (typeof v === 'number' ? v : v && typeof v === 'object' ? Number((v as { id: number }).id) : null);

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

async function isOccupied(roomId: number, operationalStatus: number | null) {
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

    if (blockers.length) {
        const reason = blockers.map((t) => t.ticket_code).join(', ');
        const until = blockers.map((t) => t.eta).filter(Boolean).sort().pop() ?? null;
        if (truthy(room.is_ooo)) {
            if (room.ooo_reason !== reason || (room.ooo_until ?? null) !== until) await save({ ooo_reason: reason, ooo_until: until });
            return 'blocked';
        }
        if (await isOccupied(roomId, relId(room.operational_status_id))) return 'pending';
        await save({ is_ooo: true, ooo_reason: reason, ooo_until: until, operational_status_id: 5 });
        await audit({ work_order_id: blockers[0].id, room_id: roomId, action: 'ooo_start', detail: reason, user_id: userId });
        syncStore(roomId, true, room.room_number, userId);
        return 'blocked';
    }
    // Only release blocks that this module made, never a manual Out of Order.
    if (!truthy(room.is_ooo) || !/^(WO|PM)-/.test(room.ooo_reason ?? '')) return 'none';
    await save({ is_ooo: false, ooo_reason: null, ooo_until: null, operational_status_id: 1, housekeeping_status_id: 2 });
    await audit({ work_order_id: null, room_id: roomId, action: 'ooo_end', detail: room.ooo_reason ?? undefined, user_id: userId });
    syncStore(roomId, false, room.room_number, userId);
    return 'released';
}
