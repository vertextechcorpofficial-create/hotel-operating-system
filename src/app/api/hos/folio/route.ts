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

const folioPostSchema = z.discriminatedUnion('type', [
    z.object({
        type: z.literal('charge'),
        reservationId: z.coerce.number().int().positive(),
        charge_type: z.string().trim().min(1).max(80),
        description: z.string().trim().min(1).max(255),
        amount: z.coerce.number().finite().positive().max(10_000_000),
    }),
    z.object({
        type: z.literal('payment'),
        reservationId: z.coerce.number().int().positive(),
        amount: z.coerce.number().finite().positive().max(10_000_000),
        payment_method: z.string().trim().min(1).max(80),
        reference_number: z.string().trim().max(120).nullable().optional(),
        notes: z.string().trim().max(500).nullable().optional(),
    }),
]);

/**
 * GET /api/hos/folio?reservationId=123
 * Fetches all charges (guest_charges_hos) and payments (payments_hos) for a reservation.
 */
export async function GET(request: Request) {
    try {
        const staffUserId = await requireStaffUserId();
        if (!staffUserId) {
            return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
        }

        if (!API_BASE_URL) {
            return NextResponse.json({ error: 'Missing API configuration.' }, { status: 500 });
        }

        const { searchParams } = new URL(request.url);
        const reservationIdParam = searchParams.get('reservationId');

        if (!reservationIdParam || !/^\d+$/.test(reservationIdParam) || parseInt(reservationIdParam, 10) <= 0) {
            return NextResponse.json({ error: 'Valid positive integer reservationId is required.' }, { status: 400 });
        }
        const reservationId = reservationIdParam;

        const staticToken = process.env.DIRECTUS_STATIC_TOKEN;
        const headers: Record<string, string> = {
            'Content-Type': 'application/json',
            ...(staticToken ? { 'Authorization': `Bearer ${staticToken}` } : {}),
        };

        // Fetch reservation details for base info
        const resRes = await fetch(
            `${API_BASE_URL}/items/reservations_hos/${reservationId}?fields=id,guest_id,check_in,check_out,total_amount,status`,
            { headers }
        );

        let reservation = null;
        if (resRes.ok) {
            const resData = await resRes.json();
            const rawRes = resData.data || null;
            if (rawRes) {
                const itemRes = await fetch(
                    `${API_BASE_URL}/items/reservation_items_hos?filter=${encodeURIComponent(JSON.stringify({ reservation_id: { _eq: parseInt(reservationId, 10) } }))}&fields=room_id&limit=1`,
                    { headers }
                );
                let resolvedRoomId: number | null = null;
                if (itemRes.ok) {
                    const itemJson = await itemRes.json();
                    resolvedRoomId = itemJson.data?.[0]?.room_id ?? null;
                }
                reservation = {
                    ...rawRes,
                    room_id: resolvedRoomId,
                    check_in_date: rawRes.check_in,
                    check_out_date: rawRes.check_out
                };
            }
        }

        // Fetch charges from guest_charges_hos
        const chargeFilter = encodeURIComponent(JSON.stringify({ reservation_id: { _eq: parseInt(reservationId, 10) } }));
        const chargesRes = await fetch(
            `${API_BASE_URL}/items/guest_charges_hos?filter=${chargeFilter}&sort=charge_date&fields=id,reservation_id,charge_type,description,amount,charge_date,created_at`,
            { headers }
        );

        let charges: unknown[] = [];
        if (chargesRes.ok) {
            const chargesData = await chargesRes.json();
            charges = chargesData.data || [];
        }

        // Fetch payments from payments_hos
        const paymentFilter = encodeURIComponent(JSON.stringify({ reservation_id: { _eq: parseInt(reservationId, 10) } }));
        const paymentsRes = await fetch(
            `${API_BASE_URL}/items/payments_hos?filter=${paymentFilter}&sort=payment_date&fields=id,reservation_id,amount,payment_method,payment_date,reference_number,status,notes,created_at`,
            { headers }
        );

        let payments: unknown[] = [];
        if (paymentsRes.ok) {
            const paymentsData = await paymentsRes.json();
            payments = paymentsData.data || [];
        }

        return NextResponse.json({
            success: true,
            data: {
                reservation,
                charges,
                payments,
            },
        });
    } catch (error) {
        console.error('Error fetching folio:', error);
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}

/**
 * POST /api/hos/folio
 * Adds a charge or payment entry.
 * Body: { type: "charge" | "payment", reservationId, ...fields }
 */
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

        const parsed = folioPostSchema.safeParse(rawBody);
        if (!parsed.success) {
            return NextResponse.json(
                { error: 'Invalid folio payload.', issues: parsed.error.flatten().fieldErrors },
                { status: 400 }
            );
        }

        const payloadData = parsed.data;
        const { reservationId } = payloadData;

        const staticToken = process.env.DIRECTUS_STATIC_TOKEN;
        const headers: Record<string, string> = {
            'Content-Type': 'application/json',
            ...(staticToken ? { 'Authorization': `Bearer ${staticToken}` } : {}),
        };

        if (payloadData.type === 'charge') {
            const { charge_type, description, amount } = payloadData;

            const chargePayload = {
                reservation_id: reservationId,
                charge_type,
                description,
                amount,
                charge_date: new Date().toISOString(),
                created_by: userId,
                updated_by: userId,
            };

            const createRes = await fetch(`${API_BASE_URL}/items/guest_charges_hos`, {
                method: 'POST',
                headers,
                body: JSON.stringify(chargePayload),
            });

            if (!createRes.ok) {
                const err = await createRes.json().catch(() => ({}));
                console.error('Failed to create charge:', err);
                return NextResponse.json({ error: 'Failed to add charge.' }, { status: 500 });
            }

            const created = await createRes.json();
            return NextResponse.json({ success: true, data: created.data });
        }

        const { amount, payment_method, reference_number, notes } = payloadData;
        const trimmedRef = reference_number ? reference_number.trim() : '';
        const methodLower = payment_method.trim().toLowerCase();
        const isDigital = methodLower === 'gcash' || methodLower === 'paymaya' || methodLower === 'maya';

        if (isDigital) {
            if (!trimmedRef) {
                return NextResponse.json(
                    { error: `${payment_method} payments require a valid reference number.` },
                    { status: 400 }
                );
            }
            const isSequentialDummy =
                '01234567890123456789'.includes(trimmedRef) ||
                '98765432109876543210'.includes(trimmedRef);
            if (/(.)\1{5,}/.test(trimmedRef) || isSequentialDummy) {
                return NextResponse.json(
                    { error: 'Payment reference number appears invalid (dummy or repeated pattern).' },
                    { status: 400 }
                );
            }
            if (methodLower === 'gcash' && !/^\d{13}$/.test(trimmedRef)) {
                return NextResponse.json(
                    { error: `GCash reference number must be exactly 13 digits (${trimmedRef.length} entered).` },
                    { status: 400 }
                );
            }
            if ((methodLower === 'paymaya' || methodLower === 'maya') && !/^[A-Za-z0-9]{12,16}$/.test(trimmedRef)) {
                return NextResponse.json(
                    { error: 'PayMaya reference number must be 12–16 alphanumeric characters.' },
                    { status: 400 }
                );
            }

            const dupFilter = encodeURIComponent(
                JSON.stringify({
                    _and: [
                        { reference_number: { _eq: trimmedRef } },
                        { reservation_id: { _neq: reservationId } },
                    ],
                })
            );
            const dupRes = await fetch(
                `${API_BASE_URL}/items/payments_hos?filter=${dupFilter}&fields=id&limit=1`,
                { headers }
            );
            if (dupRes.ok) {
                const dupJson = await dupRes.json();
                if ((dupJson.data || []).length > 0) {
                    return NextResponse.json(
                        { error: 'This payment reference number has already been used on another reservation.' },
                        { status: 409 }
                    );
                }
            }
        } else if (trimmedRef && (/(.)\1{5,}/.test(trimmedRef) || !/^[A-Za-z0-9-]{4,30}$/.test(trimmedRef))) {
            return NextResponse.json(
                { error: 'Reference number must be 4–30 valid alphanumeric characters or hyphens.' },
                { status: 400 }
            );
        }

        const paymentPayload = {
            reservation_id: reservationId,
            amount,
            payment_method,
            reference_number: trimmedRef || null,
            status: isDigital ? 'Pending Reconciliation' : 'Completed',
            notes: notes || null,
            payment_date: new Date().toISOString(),
            created_by: userId,
            updated_by: userId,
        };

        const createRes = await fetch(`${API_BASE_URL}/items/payments_hos`, {
            method: 'POST',
            headers,
            body: JSON.stringify(paymentPayload),
        });

        if (!createRes.ok) {
            const err = await createRes.json().catch(() => ({}));
            console.error('Failed to create payment:', err);
            return NextResponse.json({ error: 'Failed to add payment.' }, { status: 500 });
        }

        const created = await createRes.json();
        return NextResponse.json({ success: true, data: created.data });
    } catch (error) {
        console.error('Error creating folio entry:', error);
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}
