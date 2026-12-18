import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { z } from 'zod';
import { decodeJwtPayload, COOKIE_NAME } from '@/lib/auth-utils';
import {
    getRoomOpsStore,
    pushRoomOpsAudit,
} from '@/modules/hotel-operating-system/room-management/lib/room-ops-store';
import { syncRoomOoo } from '../../maintenance-engineering/_lib';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || process.env.API_BASE_URL;

async function requireStaffUserId(): Promise<number | null> {
    const cookieStore = await cookies();
    const token = cookieStore.get(COOKIE_NAME)?.value;
    if (!token) return null;
    const payload = decodeJwtPayload(token);
    if (!payload?.sub) return null;
    if (typeof payload.exp === 'number' && payload.exp * 1000 < Date.now()) return null;
    const parsed = parseInt(String(payload.sub), 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

const checkOutSchema = z.object({
    reservationId: z.coerce.number().int().positive(),
    roomId: z.coerce.number().int().positive(),
    depositId: z.union([z.coerce.number().int().positive(), z.string().min(1)]).nullable().optional(),
    resolution: z.enum(['Refund', 'Forfeit']).optional(),
    refundAmount: z.coerce.number().finite().min(0).max(10_000_000).optional().default(0),
    forfeitAmount: z.coerce.number().finite().min(0).max(10_000_000).optional().default(0),
});

export async function POST(request: Request) {
    try {
        const userId = await requireStaffUserId();
        if (!userId) {
            return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
        }

        if (!API_BASE_URL) {
            return NextResponse.json({ error: 'Missing API configuration.' }, { status: 500 });
        }

        let rawBody: unknown;
        try {
            rawBody = await request.json();
        } catch {
            return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }

        const parsed = checkOutSchema.safeParse(rawBody);
        if (!parsed.success) {
            return NextResponse.json(
                { error: 'Invalid check-out payload.', issues: parsed.error.flatten().fieldErrors },
                { status: 400 }
            );
        }

        const { reservationId, roomId, depositId, resolution, refundAmount, forfeitAmount } = parsed.data;

        const staticToken = process.env.DIRECTUS_STATIC_TOKEN;
        const headers: Record<string, string> = {
            'Content-Type': 'application/json',
            ...(staticToken ? { 'Authorization': `Bearer ${staticToken}` } : {}),
        };

        // 0. Process Incidental Deposit Resolution (supports full refund, full forfeit, or partial forfeit + partial refund)
        if (depositId) {
            if (resolution === 'Forfeit' && forfeitAmount > 0) {
                // Log damage charge (covered by the held deposit; no duplicate cash payment added)
                const chargePayload = {
                    reservation_id: reservationId,
                    charge_type: 'Damage',
                    description: 'Incidental Deposit Forfeit - Damage Fee',
                    amount: forfeitAmount,
                    charge_date: new Date().toISOString(),
                    created_by: userId,
                    updated_by: userId,
                };
                const damageChargeRes = await fetch(`${API_BASE_URL}/items/guest_charges_hos`, {
                    method: 'POST',
                    headers,
                    body: JSON.stringify(chargePayload),
                });
                if (!damageChargeRes.ok) {
                    return NextResponse.json({ error: 'Failed to record incidental forfeit charge.' }, { status: 500 });
                }
            }

            if ((resolution === 'Refund' || resolution === 'Forfeit') && refundAmount > 0) {
                // Deduct refunded portion from expected cash balance
                const refundPayload = {
                    reservation_id: reservationId,
                    amount: -refundAmount,
                    payment_method: 'Cash',
                    reference_number: null,
                    status: 'Completed',
                    notes: 'Incidental Deposit Refund',
                    payment_date: new Date().toISOString(),
                    created_by: userId,
                    updated_by: userId,
                };
                const refundRes = await fetch(`${API_BASE_URL}/items/payments_hos`, {
                    method: 'POST',
                    headers,
                    body: JSON.stringify(refundPayload),
                });
                if (!refundRes.ok) {
                    return NextResponse.json({ error: 'Failed to record incidental deposit refund.' }, { status: 500 });
                }
            }
        }

        // 1. Update reservation status to "Checked-Out"
        const resUpdate = await fetch(`${API_BASE_URL}/items/reservations_hos/${reservationId}`, {
            method: 'PATCH',
            headers,
            body: JSON.stringify({
                status: 'Checked-Out',
                updated_by: userId,
            }),
        });

        if (!resUpdate.ok) {
            const err = await resUpdate.json().catch(() => ({}));
            console.error('Failed to update reservation:', err);
            return NextResponse.json({ error: 'Failed to update reservation status.' }, { status: 500 });
        }

        // 2. Update room: operational_status_id = 1 (Vacant), housekeeping_status_id = 2 (Dirty)
        const roomUpdate = await fetch(`${API_BASE_URL}/items/rooms_hos/${roomId}`, {
            method: 'PATCH',
            headers,
            body: JSON.stringify({
                operational_status_id: 1,
                housekeeping_status_id: 2,
                updated_by: userId,
            }),
        });

        if (!roomUpdate.ok) {
            return NextResponse.json({ error: 'Failed to update room status.' }, { status: 502 });
        }

        // 3. Create housekeeping task
        const taskCreate = await fetch(`${API_BASE_URL}/items/housekeeping_tasks`, {
            method: 'POST',
            headers,
            body: JSON.stringify({
                room_id: roomId,
                task_type: 'Checkout Clean',
                task_description: `Checkout cleaning required for room after guest departure.`,
                status: 'Pending',
                priority: 'Normal',
                created_by: userId,
                updated_by: userId,
            }),
        });

        if (!taskCreate.ok) {
            return NextResponse.json({ error: 'Failed to create housekeeping checkout task.' }, { status: 502 });
        }

        // 4. Auto-create bulk linen turnover ticket in laundry_orders_hos
        try {
            const roomInfoRes = await fetch(
                `${API_BASE_URL}/items/rooms_hos/${roomId}?fields=room_number`,
                { headers }
            );
            const roomInfo = roomInfoRes.ok
                ? ((await roomInfoRes.json()) as { data?: { room_number?: string } })
                : null;
            const roomLabel = roomInfo?.data?.room_number
                ? `Room ${roomInfo.data.room_number}`
                : `Room #${roomId}`;

            await fetch(`${API_BASE_URL}/items/laundry_orders_hos`, {
                method: 'POST',
                headers,
                body: JSON.stringify({
                    order_code: `LND-CO-${reservationId}-${Date.now().toString().slice(-4)}`,
                    category: 'LINEN',
                    room_or_dept: roomLabel,
                    tier: 'Standard',
                    channel: 'Internal',
                    vendor_batch_id: null,
                    sla_remaining_mins: 1440,
                    status: 'Collected / Tagged',
                    billed_to_folio: 0,
                    damage_notes: 'Auto-dispatched checkout linen turnover.',
                    items: [
                        {
                            name: 'Bed Sheet & Bath Towel Set',
                            service: 'Bulk Wash',
                            qty: 1,
                            unitPrice: 0,
                        },
                    ],
                    audit_logs: [
                        {
                            timestamp: new Date().toISOString(),
                            actor: `Front Desk Check-Out (User #${userId})`,
                            action: 'Auto-Dispatched Checkout Linen',
                            prev: '—',
                            next: 'Collected / Tagged',
                        },
                    ],
                }),
            });
        } catch (laundryErr) {
            console.warn('Non-blocking checkout laundry dispatch error:', laundryErr);
        }

        // 5. Revoke active guest RFID cards & initiate checkout power grace delay in Room Ops store
        const opsStore = getRoomOpsStore();
        const now = Date.now();
        let revokedCount = 0;
        for (const card of opsStore.cards) {
            if (card.roomId === roomId && card.cardType === 'Guest' && card.status === 'active') {
                card.status = 'revoked';
                card.revokedReason = 'checkout';
                card.revokedAt = now;
                card.revokedBy = 'System/Auto';
                revokedCount += 1;
            }
        }
        const storedRoom = opsStore.rooms.find((r) => r.id === roomId);
        const roomNumberLabel = storedRoom?.roomNumber || String(roomId);
        opsStore.roomOverrides[roomId] = {
            ...opsStore.roomOverrides[roomId],
            operationalStatusId: 1,
            housekeepingStatusId: 2,
            powerStatus: 'GRACE_DELAY',
            cutoffAt: now + 300_000,
            insertedCardId: null,
            lastPowerEventAt: now,
        };
        if (storedRoom) {
            storedRoom.operationalStatusId = 1;
            storedRoom.housekeepingStatusId = 2;
            storedRoom.cleanStatus = 'Dirty';
            storedRoom.powerStatus = 'GRACE_DELAY';
            storedRoom.cutoffAt = now + 300_000;
            storedRoom.insertedCardId = null;
            storedRoom.lastPowerEventAt = now;
            storedRoom.stay = null;
        }
        if (revokedCount > 0) {
            pushRoomOpsAudit(
                { id: roomId, roomNumber: roomNumberLabel },
                'guest_cards_revoked',
                `Revoked ${revokedCount} active guest RFID card(s) on checkout.`,
                `Staff #${userId}`
            );
        }
        pushRoomOpsAudit(
            { id: roomId, roomNumber: roomNumberLabel },
            'checkout',
            `Checked out RES-${reservationId}; room set Vacant/Dirty and 5m power grace delay started.`,
            `Staff #${userId}`
        );

        // Apply a Maintenance block that was waiting for this guest to leave. It must not fail the check-out.
        await syncRoomOoo(roomId, userId).catch((e) => console.error('Maintenance OOO sync failed:', e));

        return NextResponse.json({ success: true, message: 'Check-out completed successfully.' });
    } catch (error) {
        console.error('Error during check-out:', error);
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}
