import { NextResponse } from 'next/server';
import { z } from 'zod';
import { directus, fail, logCustody, nowUtc, withStaff } from '../../../_lib';

const waiveSchema = z.object({
    reason: z.string().trim().min(1).max(200),
    approver: z.string().trim().min(1).max(100),
});

/** POST /api/hos/valet-parking/tickets/:id/waive (no fee, with a reason and an approver) */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
    return withStaff(async (userId) => {
        const { id } = await params;
        if (!/^\d+$/.test(id)) return fail('Invalid ticket id.', 400);
        const parsed = waiveSchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return fail('A waiver needs a reason and an approver.', 400);

        const ticket = await directus<{ rate_type: string; settlement_status: string | null }>(`valet_tickets_hos/${id}`);
        if (ticket.settlement_status) return fail('This ticket is already settled or being posted.', 409);
        if (ticket.rate_type === 'complimentary') return fail('Complimentary parking has no charge.', 400);

        const updated = await directus(`valet_tickets_hos/${id}`, {
            method: 'PATCH',
            body: {
                settlement_status: 'waived',
                waive_reason: `${parsed.data.reason} (approved by ${parsed.data.approver})`,
                approved_by: userId,
                settled_at: nowUtc(),
            },
        });
        await logCustody(Number(id), 'fee waived', userId);
        return NextResponse.json({ data: updated });
    });
}
