import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { z } from 'zod';
import { decodeJwtPayload, COOKIE_NAME } from '@/lib/auth-utils';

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

const roomBookingSchema = z.object({
    guest: z.object({
        first_name: z.string().trim().min(1).max(100),
        last_name: z.string().trim().min(1).max(100),
        email: z.string().trim().email().optional().or(z.literal('')),
        contact_number: z.string().trim().max(40).optional(),
        phone_number: z.string().trim().max(40).optional(),
        id_passport_number: z
            .string()
            .trim()
            .max(20, 'ID / Passport Number cannot exceed 20 characters.')
            .refine(
                (v) => v === '' || (/^[A-Za-z0-9-]{6,20}$/.test(v) && !/(.)\1{5,}/.test(v)),
                'ID / Passport Number must be 6–20 valid alphanumeric characters or hyphens.'
            )
            .optional(),
        address: z.string().trim().max(255).optional(),
    }).passthrough(),
    check_in_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    check_out_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    booking_source: z.string().trim().max(80).optional(),
    room_type_id: z.coerce.number().int().positive(),
    room_id: z.coerce.number().int().positive().nullable().optional(),
    rooms_count: z.coerce.number().int().min(1).max(50).default(1),
    is_walk_in: z.boolean().optional(),
    adults_count: z.coerce.number().int().min(1).max(20).optional(),
    children_count: z.coerce.number().int().min(0).max(20).optional(),
    payment: z.object({
        method: z.string().trim().max(80).optional(),
        payment_method: z.string().trim().max(80).optional(),
        amount: z.coerce.number().finite().min(0).max(10_000_000).optional(),
        reference_number: z.string().trim().max(120).nullable().optional(),
        notes: z.string().trim().max(500).nullable().optional(),
        status: z.string().trim().max(60).optional(),
    }).passthrough().nullable().optional(),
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

        const parsed = roomBookingSchema.safeParse(rawBody);
        if (!parsed.success) {
            return NextResponse.json(
                { error: 'Invalid booking payload.', issues: parsed.error.flatten().fieldErrors },
                { status: 400 }
            );
        }

        const body = parsed.data;
        const {
            guest,
            check_in_date,
            check_out_date,
            booking_source,
            room_type_id,
            room_id,
            rooms_count,
            is_walk_in,
            payment,
        } = body;

        if (is_walk_in && !room_id && rooms_count < 5) {
            return NextResponse.json({ error: 'Walk-in bookings require a room assignment.' }, { status: 400 });
        }

        const staticToken = process.env.DIRECTUS_STATIC_TOKEN;
        const headers: Record<string, string> = {
            'Content-Type': 'application/json',
            ...(staticToken ? { 'Authorization': `Bearer ${staticToken}` } : {}),
        };

        // ──────────────────────────────────────────────
        // 1. GUEST — lookup by email or create new
        // ──────────────────────────────────────────────
        let guestId: number | null = null;

        if (guest.email) {
            // Try to find existing guest by email
            const lookupRes = await fetch(
                `${API_BASE_URL}/items/guests_hos?filter=${encodeURIComponent(JSON.stringify({ email: { _eq: guest.email } }))}&fields=id&limit=1`,
                { headers }
            );
            if (lookupRes.ok) {
                const lookupData = await lookupRes.json();
                if (lookupData.data && lookupData.data.length > 0) {
                    guestId = lookupData.data[0].id;
                }
            }
        }

        if (!guestId) {
            // Create new guest
            const guestPayload: Record<string, unknown> = {
                first_name: guest.first_name,
                last_name: guest.last_name,
                created_by: userId,
                updated_by: userId,
            };
            if (guest.email) guestPayload.email = guest.email;
            if (guest.phone_number) guestPayload.contact_number = guest.phone_number;
            if (guest.id_passport_number) guestPayload.id_passport_number = guest.id_passport_number;

            const createGuestRes = await fetch(`${API_BASE_URL}/items/guests_hos`, {
                method: 'POST',
                headers,
                body: JSON.stringify(guestPayload),
            });

            if (!createGuestRes.ok) {
                const err = await createGuestRes.json().catch(() => ({}));
                console.error('Failed to create guest:', err);
                return NextResponse.json({ error: 'Failed to create guest.', details: err }, { status: 500 });
            }

            const createdGuest = await createGuestRes.json();
            guestId = createdGuest.data?.id;
        }

        if (!guestId) {
            return NextResponse.json({ error: 'Failed to resolve guest.' }, { status: 500 });
        }

        // ──────────────────────────────────────────────
        // 2. Fetch room type price for calculation
        // ──────────────────────────────────────────────
        const typeRes = await fetch(`${API_BASE_URL}/items/room_types_hos/${room_type_id}?fields=id,price`, { headers });
        if (!typeRes.ok) {
            return NextResponse.json({ error: 'Failed to fetch room type.' }, { status: 500 });
        }
        const typeData = await typeRes.json();
        const basePrice = parseFloat(typeData.data?.price) || 0;

        // ──────────────────────────────────────────────
        // 3. Calculate nights (date-only UTC math to avoid timezone shifts)
        // ──────────────────────────────────────────────
        const parseDateOnlyUtc = (dateStr: string): number => {
            const [y, m, d] = dateStr.split('T')[0].split('-').map(Number);
            if (!y || !m || !d) return NaN;
            return Date.UTC(y, m - 1, d);
        };

        const startMs = parseDateOnlyUtc(check_in_date);
        const endMs = parseDateOnlyUtc(check_out_date);
        if (isNaN(startMs) || isNaN(endMs) || endMs <= startMs) {
            return NextResponse.json({ error: 'Check-out must be after check-in.' }, { status: 400 });
        }

        const nightDates: string[] = [];
        for (let ms = startMs; ms < endMs; ms += 86_400_000) {
            nightDates.push(new Date(ms).toISOString().split('T')[0]);
        }

        if (nightDates.length === 0) {
            return NextResponse.json({ error: 'Check-out must be after check-in.' }, { status: 400 });
        }

        // 3b. Verify room availability for the requested dates when a physical room is assigned
        if (room_id) {
            const conflictFilter = encodeURIComponent(JSON.stringify({
                _and: [
                    { room_id: { _eq: room_id } },
                    { night_date: { _in: nightDates } },
                    { reservation_id: { status: { _nin: ['Cancelled', 'Checked-Out'] } } },
                ],
            }));
            const conflictRes = await fetch(
                `${API_BASE_URL}/items/reservation_items_hos?filter=${conflictFilter}&fields=id,night_date&limit=1`,
                { headers }
            );
            if (!conflictRes.ok) {
                return NextResponse.json({ error: 'Failed to verify room availability.' }, { status: 500 });
            }
            const conflictData = await conflictRes.json();
            if ((conflictData.data || []).length > 0) {
                return NextResponse.json(
                    { error: 'Selected room is already booked for one or more nights in this date range.' },
                    { status: 409 }
                );
            }
        }

        const perRoomAmount = basePrice * nightDates.length;
        const totalAmount = perRoomAmount * rooms_count;
        const createdReservationIds: number[] = [];

        for (let roomIdx = 0; roomIdx < rooms_count; roomIdx++) {
            const assignedRoomId = roomIdx === 0 ? (room_id || null) : null;
            const rowCheckedIn = Boolean(is_walk_in && assignedRoomId);
            const reservationPayload = {
                guest_id: guestId,
                check_in: check_in_date,
                check_out: check_out_date,
                booking_source: booking_source || (is_walk_in ? 'Walk-In' : 'Website'),
                total_amount: perRoomAmount,
                status: rowCheckedIn ? 'Checked-In' : 'Pending',
                created_by: userId,
                updated_by: userId,
            };

        const resCreate = await fetch(`${API_BASE_URL}/items/reservations_hos`, {
            method: 'POST',
            headers,
            body: JSON.stringify(reservationPayload),
        });

        if (!resCreate.ok) {
            const err = await resCreate.json().catch(() => ({}));
            console.error('Failed to create reservation:', err);
            return NextResponse.json({ error: 'Failed to create reservation.', details: err }, { status: 500 });
        }

            const createdRes = await resCreate.json();
            const resId = Number(createdRes.data?.id);
            createdReservationIds.push(resId);

            const itemPayloads = nightDates.map((nightDate) => ({
                reservation_id: resId,
                room_id: assignedRoomId,
                night_date: nightDate,
                adults_count: body.adults_count || 1,
                children_count: body.children_count || 0,
                created_by: userId,
                updated_by: userId,
            }));

            const itemsCreate = await fetch(`${API_BASE_URL}/items/reservation_items_hos`, {
                method: 'POST',
                headers,
                body: JSON.stringify(itemPayloads),
            });

            if (!itemsCreate.ok) {
                return NextResponse.json({ error: 'Failed to create reservation night items.' }, { status: 502 });
            }

            const chargePayload = {
                reservation_id: resId,
                charge_type: 'Room Charge',
                description: `Base Room Charge (${nightDates.length} ${nightDates.length === 1 ? 'night' : 'nights'})`,
                amount: perRoomAmount,
                charge_date: new Date().toISOString(),
                created_by: userId,
                updated_by: userId,
            };

            const chargeCreate = await fetch(`${API_BASE_URL}/items/guest_charges_hos`, {
                method: 'POST',
                headers,
                body: JSON.stringify(chargePayload),
            });

            if (!chargeCreate.ok) {
                const chargeErr = await chargeCreate.json().catch(() => ({}));
                console.error('Failed to create base room charge in guest_charges_hos:', chargeErr);
                return NextResponse.json({ error: 'Failed to post room charge to guest folio.' }, { status: 502 });
            }
        }

        const reservationId = createdReservationIds[0];

        // ──────────────────────────────────────────────
        // 7. PAYMENT — record if Cash or Credit Card (non-QR methods)
        //    QR methods (GCash/PayMaya) are handled on the frontend via the folio API
        // ──────────────────────────────────────────────
        if (payment && (payment.amount ?? 0) > 0) {
            const isNonQrMethod = payment.payment_method === 'Cash' || payment.payment_method === 'Credit Card';
            if (isNonQrMethod) {
                const paymentPayload = {
                    reservation_id: reservationId,
                    amount: payment.amount,
                    payment_method: payment.payment_method,
                    reference_number: null,
                    status: 'Completed',
                    notes: payment.notes || `Payment collected at booking via ${payment.payment_method}`,
                    payment_date: new Date().toISOString(),
                    created_by: userId,
                    updated_by: userId,
                };

                const paymentCreate = await fetch(`${API_BASE_URL}/items/payments_hos`, {
                    method: 'POST',
                    headers,
                    body: JSON.stringify(paymentPayload),
                });

                if (!paymentCreate.ok) {
                    const payErr = await paymentCreate.json().catch(() => ({}));
                    console.error('Failed to record payment in payments_hos:', payErr);
                    return NextResponse.json({ error: 'Failed to record booking payment.' }, { status: 502 });
                }
            }
        }

        // ──────────────────────────────────────────────
        // 8. ROOM UPDATE — Walk-In only: set to Occupied
        // ──────────────────────────────────────────────
        if (is_walk_in && room_id) {
            const roomUpdate = await fetch(`${API_BASE_URL}/items/rooms_hos/${room_id}`, {
                method: 'PATCH',
                headers,
                body: JSON.stringify({
                    operational_status_id: 2, // Occupied
                    updated_by: userId,
                }),
            });

            if (!roomUpdate.ok) {
                return NextResponse.json({ error: 'Failed to update walk-in room status to Occupied.' }, { status: 502 });
            }
        }

        // ──────────────────────────────────────────────
        // 9. GROUP BLOCK SYNC — 5+ rooms auto-create group_blocks_hos (non-fatal)
        // ──────────────────────────────────────────────
        if (rooms_count >= 5 && createdReservationIds.length >= 5) {
            try {
                const blockCode = `GRP-RES-${reservationId}`;
                const roomingList = createdReservationIds.map((resId, idx) => ({
                    id: `RES-${resId}`,
                    firstName: guest.first_name,
                    lastName: guest.last_name,
                    email: guest.email || '',
                    roomType: `Room Type #${room_type_id}`,
                    roomNumber: idx === 0 && room_id ? `Room #${room_id}` : 'Unassigned',
                    roomCleanStatus: 'Clean',
                    checkIn: check_in_date,
                    checkOut: check_out_date,
                    status: idx === 0 && is_walk_in && room_id ? 'Checked In' : 'Assigned',
                    incidentals: 0,
                }));

                await fetch(`${API_BASE_URL}/items/group_blocks_hos`, {
                    method: 'POST',
                    headers,
                    body: JSON.stringify({
                        block_code: blockCode,
                        group_name: `${guest.first_name} ${guest.last_name} (Group)`,
                        status: 'Definite / Confirmed',
                        arrival_date: check_in_date,
                        departure_date: check_out_date,
                        cutoff_date: check_in_date,
                        allotted_rooms: rooms_count,
                        room_type_mix: `Room Type #${room_type_id}`,
                        deposit_paid: payment?.amount ?? 0,
                        negotiated_rate: basePrice,
                        routing_rule: 'Room + Tax to Lead Guest / Incidentals to Individual',
                        rooming_list: roomingList,
                        audit_logs: [
                            {
                                timestamp: new Date().toISOString(),
                                actor: `Staff #${userId}`,
                                action: 'Auto-Created Group Block from Room Booking',
                                reason: `${rooms_count} rooms booked (${createdReservationIds.map((id) => `RES-${id}`).join(', ')})`,
                            },
                        ],
                    }),
                });
            } catch {
                // Non-fatal: reservations_hos still syncs to Group Bookings via GET
            }
        }

        return NextResponse.json({
            success: true,
            data: {
                reservationId,
                reservationIds: createdReservationIds,
                isGroupBooking: rooms_count >= 5,
                guestId,
                nights: nightDates.length,
                totalAmount,
            },
        });
    } catch (error) {
        console.error('Error creating booking:', error);
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}
