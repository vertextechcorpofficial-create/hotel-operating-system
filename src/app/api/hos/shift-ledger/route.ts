import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { z } from 'zod';
import { decodeJwtPayload, COOKIE_NAME } from '@/lib/auth-utils';
import { getClockedInCashiersSummary } from '@/modules/hotel-operating-system/staff-roster/lib/roster-store';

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

const shiftLedgerPostSchema = z.discriminatedUnion('action', [
    z.object({
        action: z.literal('open'),
        starting_cash: z.coerce.number().finite().min(0).max(10_000_000),
    }),
    z.object({
        action: z.literal('close'),
        shiftId: z.coerce.number().int().positive(),
        actual_cash: z.coerce.number().finite().min(0).max(10_000_000),
        resolved_by: z.string().trim().max(120).optional(),
        resolution_notes: z.string().trim().max(500).optional(),
    }),
]);

/**
 * GET /api/hos/shift-ledger
 *
 * Returns the active shift for the current user, along with aggregated
 * payment/charge data within the shift window.
 */
export async function GET() {
    try {
        const userId = await requireStaffUserId();
        if (!userId) {
            return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
        }

        if (!API_BASE_URL) {
            return NextResponse.json({ error: 'Missing API configuration.' }, { status: 500 });
        }

        const staticToken = process.env.DIRECTUS_STATIC_TOKEN;
        const headers: Record<string, string> = {
            'Content-Type': 'application/json',
            ...(staticToken ? { 'Authorization': `Bearer ${staticToken}` } : {}),
        };

        // 1. Find active (Open) shift
        const shiftFilter = encodeURIComponent(JSON.stringify({
            status: { _eq: 'Open' },
        }));
        const shiftRes = await fetch(
            `${API_BASE_URL}/items/shifts_hos?filter=${shiftFilter}&sort=-opened_at&limit=1&fields=id,user_id,opened_at,starting_cash,status`,
            { headers }
        );

        console.log('[Shift Ledger API GET] Fetch shifts_hos response status:', shiftRes.status);

        let activeShift = null;
        if (shiftRes.ok) {
            const shiftData = await shiftRes.json();
            console.log('[Shift Ledger API GET] Fetch shifts_hos response data:', JSON.stringify(shiftData));
            const shifts = shiftData.data || [];
            if (shifts.length > 0) {
                activeShift = shifts[0];
            }
        } else {
            const errBody = await shiftRes.text().catch(() => '');
            console.error('[Shift Ledger API GET] Fetch shifts_hos failed:', errBody);
        }

        // 2. Fetch recent closed shifts for history (last 10)
        const closedFilter = encodeURIComponent(JSON.stringify({
            status: { _eq: 'Closed' },
        }));
        const closedShiftsRes = await fetch(
            `${API_BASE_URL}/items/shifts_hos?filter=${closedFilter}&sort=-closed_at&limit=10&fields=id,user_id,opened_at,closed_at,starting_cash,expected_cash,actual_cash,variance,status,resolved_by,resolution_notes`,
            { headers }
        );
        let closedShifts: unknown[] = [];
        if (closedShiftsRes.ok) {
            const closedData = await closedShiftsRes.json();
            closedShifts = closedData.data || [];
        }

        // 3. Aggregate payments & charges within shift window
        let payments: unknown[] = [];
        let charges: unknown[] = [];
        let recognizedRevenue = 0;
        let liabilities = 0;
        let expectedCash = 0;

        if (activeShift) {
            const shiftOpenedAt = activeShift.opened_at;

            // Fetch all payments created during this shift
            const payFilter = encodeURIComponent(JSON.stringify({
                payment_date: { _gte: shiftOpenedAt },
            }));
            const payRes = await fetch(
                `${API_BASE_URL}/items/payments_hos?filter=${payFilter}&sort=-payment_date&limit=-1&fields=id,reservation_id,amount,payment_method,payment_date,reference_number,status,notes,created_at`,
                { headers }
            );
            if (payRes.ok) {
                const payData = await payRes.json();
                payments = payData.data || [];
            }

            // Fetch all guest charges during this shift
            const chargeFilter = encodeURIComponent(JSON.stringify({
                charge_date: { _gte: shiftOpenedAt },
            }));
            const chargeRes = await fetch(
                `${API_BASE_URL}/items/guest_charges_hos?filter=${chargeFilter}&sort=-charge_date&limit=-1&fields=id,reservation_id,charge_type,description,amount,charge_date,created_at`,
                { headers }
            );
            if (chargeRes.ok) {
                const chargeData = await chargeRes.json();
                charges = chargeData.data || [];
            }

            // Calculate aggregates
            const startingCash = parseFloat(activeShift.starting_cash) || 0;

            for (const p of payments as { amount: number; payment_method: string; status: string; notes?: string }[]) {
                const amt = parseFloat(String(p.amount)) || 0;
                const method = (p.payment_method || '').toUpperCase();
                const status = (p.status || '').toLowerCase();

                // Recognized revenue = Settled or Completed payments
                if (status === 'settled' || status === 'completed') {
                    // Check if it's a liability hold or refund (incidental deposit / deposit refunded)
                    const notesLower = (p.notes || '').toLowerCase();
                    if (notesLower.includes('incidental deposit') || notesLower.includes('deposit refunded')) {
                        liabilities += amt;
                    } else {
                        recognizedRevenue += amt;
                    }
                }

                // Liability Held status
                if (status === 'liability held') {
                    liabilities += amt;
                }

                // Refunded/Voided (subtract from recognized revenue)
                if (status === 'refunded' || status === 'voided') {
                    recognizedRevenue -= amt;
                    if (method === 'CASH') {
                        expectedCash -= amt;
                    }
                }

                // Cash drawer: only CASH payments
                if (method === 'CASH' && (status === 'settled' || status === 'completed' || status === 'liability held')) {
                    expectedCash += amt;
                }
            }

            expectedCash += startingCash;
        }

        const rosterSummary = await getClockedInCashiersSummary().catch(() => null);

        return NextResponse.json({
            success: true,
            data: {
                activeShift,
                closedShifts,
                payments,
                charges,
                aggregates: {
                    recognizedRevenue: Math.round(recognizedRevenue * 100) / 100,
                    liabilities: Math.round(liabilities * 100) / 100,
                    expectedCash: Math.round(expectedCash * 100) / 100,
                },
                rosterSummary,
                userId,
            },
        });
    } catch (error) {
        console.error('Error fetching shift ledger:', error);
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}

/**
 * POST /api/hos/shift-ledger
 *
 * Body: { action: "open" | "close", ... }
 * - open: { action: "open", starting_cash: number }
 * - close: { action: "close", shiftId: number, actual_cash: number, expected_cash: number, resolved_by?: string, resolution_notes?: string }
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

        const staticToken = process.env.DIRECTUS_STATIC_TOKEN;
        const headers: Record<string, string> = {
            'Content-Type': 'application/json',
            ...(staticToken ? { 'Authorization': `Bearer ${staticToken}` } : {}),
        };

        let rawBody: unknown;
        try {
            rawBody = await request.json();
        } catch {
            return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
        }

        const parsed = shiftLedgerPostSchema.safeParse(rawBody);
        if (!parsed.success) {
            return NextResponse.json(
                { error: 'Invalid shift ledger payload.', issues: parsed.error.flatten().fieldErrors },
                { status: 400 }
            );
        }

        const payloadData = parsed.data;

        // ---- OPEN SHIFT ----
        if (payloadData.action === 'open') {
            const parsedStartingCash = payloadData.starting_cash;

            // Check for existing open shift
            const existingFilter = encodeURIComponent(JSON.stringify({ status: { _eq: 'Open' } }));
            const existingRes = await fetch(
                `${API_BASE_URL}/items/shifts_hos?filter=${existingFilter}&limit=1&fields=id`,
                { headers }
            );
            if (existingRes.ok) {
                const existingData = await existingRes.json();
                if ((existingData.data || []).length > 0) {
                    return NextResponse.json({ error: 'A shift is already open. Close it before opening a new one.' }, { status: 409 });
                }
            }

            const shiftPayload = {
                user_id: userId,
                opened_at: new Date().toISOString(),
                starting_cash: parsedStartingCash,
                status: 'Open',
                created_by: userId,
                updated_by: userId,
            };

            const createRes = await fetch(`${API_BASE_URL}/items/shifts_hos`, {
                method: 'POST',
                headers,
                body: JSON.stringify(shiftPayload),
            });

            if (!createRes.ok) {
                const err = await createRes.json().catch(() => ({}));
                console.error('Failed to open shift:', err);
                return NextResponse.json({ error: 'Failed to open shift.', details: err }, { status: 500 });
            }

            const created = await createRes.json();
            return NextResponse.json({ success: true, data: created.data, message: 'Shift opened successfully.' });
        }

        // ---- CLOSE SHIFT ----
        const { shiftId, actual_cash: actualCash, resolved_by, resolution_notes } = payloadData;

            // Fetch shift on server and recompute expected_cash from shift payments
            const shiftLookupRes = await fetch(
                `${API_BASE_URL}/items/shifts_hos/${shiftId}?fields=id,opened_at,starting_cash,status`,
                { headers }
            );
            if (!shiftLookupRes.ok) {
                return NextResponse.json({ error: 'Shift not found.' }, { status: 404 });
            }
            const shiftRow = (await shiftLookupRes.json()).data;
            if (!shiftRow || shiftRow.status !== 'Open') {
                return NextResponse.json({ error: 'Shift is not open.' }, { status: 409 });
            }

            let expCash = parseFloat(shiftRow.starting_cash) || 0;
            const shiftPayFilter = encodeURIComponent(JSON.stringify({
                payment_date: { _gte: shiftRow.opened_at },
            }));
            const shiftPayRes = await fetch(
                `${API_BASE_URL}/items/payments_hos?filter=${shiftPayFilter}&limit=-1&fields=amount,payment_method,status`,
                { headers }
            );
            if (!shiftPayRes.ok) {
                return NextResponse.json({ error: 'Failed to calculate expected cash.' }, { status: 500 });
            }
            const shiftPayments = ((await shiftPayRes.json()).data || []) as {
                amount: number;
                payment_method: string;
                status: string;
            }[];
            for (const p of shiftPayments) {
                const amt = parseFloat(String(p.amount)) || 0;
                const method = (p.payment_method || '').toUpperCase();
                const st = (p.status || '').toLowerCase();
                if (method === 'CASH') {
                    if (st === 'settled' || st === 'completed' || st === 'liability held') {
                        expCash += amt;
                    } else if (st === 'refunded' || st === 'voided') {
                        expCash -= amt;
                    }
                }
            }
            expCash = Math.round(expCash * 100) / 100;
            const variance = Math.round((actualCash - expCash) * 100) / 100;

            const closePayload: Record<string, unknown> = {
                closed_at: new Date().toISOString(),
                expected_cash: expCash,
                actual_cash: actualCash,
                variance,
                status: 'Closed',
                updated_by: userId,
            };

            if (resolved_by) closePayload.resolved_by = resolved_by;
            if (resolution_notes) closePayload.resolution_notes = resolution_notes;

            const patchRes = await fetch(`${API_BASE_URL}/items/shifts_hos/${shiftId}`, {
                method: 'PATCH',
                headers,
                body: JSON.stringify(closePayload),
            });

            if (!patchRes.ok) {
                const err = await patchRes.json().catch(() => ({}));
                console.error('Failed to close shift:', err);
                return NextResponse.json({ error: 'Failed to close shift.', details: err }, { status: 500 });
            }

            const patched = await patchRes.json();
            return NextResponse.json({ success: true, data: patched.data, message: 'Shift closed successfully.' });
    } catch (error) {
        console.error('Error in shift ledger operation:', error);
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}
