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

const checkInSchema = z.object({
    reservationId: z.coerce.number().int().positive(),
    roomId: z.coerce.number().int().positive(),
    depositAmount: z.coerce.number().finite().positive().max(10_000_000),
    depositMethod: z.string().trim().min(1).max(80),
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

        const parsed = checkInSchema.safeParse(rawBody);
        if (!parsed.success) {
            return NextResponse.json(
                { error: 'Invalid check-in payload.', issues: parsed.error.flatten().fieldErrors },
                { status: 400 }
            );
        }

        const { reservationId, roomId, depositAmount: parsedDeposit, depositMethod } = parsed.data;

        const staticToken = process.env.DIRECTUS_STATIC_TOKEN;
        const headers: Record<string, string> = {
            'Content-Type': 'application/json',
            ...(staticToken ? { 'Authorization': `Bearer ${staticToken}` } : {}),
        };

        // Re-apply any open Maintenance block first, in case the room status was changed elsewhere.
        await syncRoomOoo(roomId, userId).catch((e) => console.error('Maintenance OOO sync failed:', e));

        // 0. Clean Room Mandate & OOO Hold Validation
        const roomStatusRes = await fetch(`${API_BASE_URL}/items/rooms_hos/${roomId}?fields=id,room_number,housekeeping_status_id,operational_status_id`, { headers });
        if (!roomStatusRes.ok) {
            return NextResponse.json({ error: 'Failed to verify room housekeeping status.' }, { status: 400 });
        }
        const roomStatusData = await roomStatusRes.json();
        const opsStore = getRoomOpsStore();
        const roomOverride = opsStore.roomOverrides[roomId];
        const storedRoom = opsStore.rooms.find((r) => r.id === roomId);
        const isRoomOoo =
            roomStatusData.data?.operational_status_id === 5 ||
            roomOverride?.isOoo === true ||
            (roomOverride?.isOoo === undefined && storedRoom?.isOoo === true);
        if (isRoomOoo) {
            return NextResponse.json({ error: 'Room is marked Out of Order (OOO) and cannot be checked in.' }, { status: 409 });
        }
        const hkStatus = roomStatusData.data?.housekeeping_status_id;
        if (hkStatus !== 1) { // 1 is Clean/Available
            return NextResponse.json({ error: 'Room not ready. Reassign room or await Housekeeping clearance.' }, { status: 400 });
        }

        // 0b. Create Incidental Deposit Payment Record
        const depositPayload = {
            reservation_id: reservationId,
            amount: parsedDeposit,
            payment_method: depositMethod,
            reference_number: null,
            status: 'Completed',
            notes: 'Incidental Deposit Hold',
            payment_date: new Date().toISOString(),
            created_by: userId,
            updated_by: userId,
        };
        const depositRes = await fetch(`${API_BASE_URL}/items/payments_hos`, {
            method: 'POST',
            headers,
            body: JSON.stringify(depositPayload),
        });
        if (!depositRes.ok) {
            const err = await depositRes.json().catch(() => ({}));
            console.error('Failed to log incidental deposit:', err);
            return NextResponse.json({ error: 'Failed to record incidental deposit.' }, { status: 500 });
        }

        // 1. Update reservation status to "Checked-In"
        const resUpdate = await fetch(`${API_BASE_URL}/items/reservations_hos/${reservationId}`, {
            method: 'PATCH',
            headers,
            body: JSON.stringify({
                status: 'Checked-In',
                updated_by: userId,
            }),
        });

        if (!resUpdate.ok) {
            const err = await resUpdate.json().catch(() => ({}));
            console.error('Failed to update reservation:', err);
            return NextResponse.json({ error: 'Failed to update reservation status.' }, { status: 500 });
        }

        // 2. Update reservation_items — assign room_id to all items of this reservation
        const itemsRes = await fetch(`${API_BASE_URL}/items/reservation_items_hos?filter=${encodeURIComponent(JSON.stringify({
            reservation_id: { _eq: reservationId },
        }))}&fields=id`, { headers });

        if (itemsRes.ok) {
            const itemsData = await itemsRes.json();
            const items = itemsData.data || [];
            for (const item of items) {
                const itemUpdate = await fetch(`${API_BASE_URL}/items/reservation_items_hos/${item.id}`, {
                    method: 'PATCH',
                    headers,
                    body: JSON.stringify({
                        room_id: roomId,
                        updated_by: userId,
                    }),
                });
                if (!itemUpdate.ok) {
                    return NextResponse.json({ error: 'Failed to assign room to reservation items.' }, { status: 502 });
                }
            }
        }

        // 3. Update room operational_status_id to 2 (Occupied)
        const roomUpdate = await fetch(`${API_BASE_URL}/items/rooms_hos/${roomId}`, {
            method: 'PATCH',
            headers,
            body: JSON.stringify({
                operational_status_id: 2,
                updated_by: userId,
            }),
        });

        if (!roomUpdate.ok) {
            return NextResponse.json({ error: 'Failed to update room status.' }, { status: 502 });
        }

        const roomNumLabel = String(roomStatusData.data?.room_number || storedRoom?.roomNumber || roomId);
        opsStore.roomOverrides[roomId] = {
            ...opsStore.roomOverrides[roomId],
            operationalStatusId: 2,
            housekeepingStatusId: 1,
        };
        if (storedRoom) {
            storedRoom.operationalStatusId = 2;
            storedRoom.housekeepingStatusId = 1;
            storedRoom.cleanStatus = 'Clean';
        }
        pushRoomOpsAudit(
            { id: roomId, roomNumber: roomNumLabel },
            'check_in',
            `Reservation RES-${reservationId} checked in via Front Desk Dashboard.`,
            `Staff #${userId}`
        );

        return NextResponse.json({ success: true, message: 'Check-in completed successfully.' });
    } catch (error) {
        console.error('Error during check-in:', error);
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}
