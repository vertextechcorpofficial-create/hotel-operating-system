import { NextResponse } from 'next/server';
import { z } from 'zod';
import { directus, fail, logCustody, nowUtc, withStaff } from '../../../_lib';

const statusSchema = z.object({
    status: z.enum(['parked', 'retrieval_requested', 'at_lobby', 'out_temporary', 'checked_out']),
});

const NEXT: Record<string, string[]> = {
    parked: ['retrieval_requested', 'checked_out'],
    retrieval_requested: ['at_lobby'],
    at_lobby: ['out_temporary', 'checked_out'],
    out_temporary: ['parked', 'checked_out'],
};

/** PATCH /api/hos/valet-parking/tickets/:id/status */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
    return withStaff(async (userId) => {
        const { id } = await params;
        if (!/^\d+$/.test(id)) return fail('Invalid ticket id.', 400);
        const parsed = statusSchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return fail('Invalid status.', 400);
        const { status } = parsed.data;

        const ticket = await directus<{ status: string; rate_type: string; settlement_status: string | null }>(
            `valet_tickets_hos/${id}`
        );
        if (!NEXT[ticket.status]?.includes(status)) return fail(`Cannot change ${ticket.status} to ${status}.`, 409);
        if (status === 'checked_out' && ticket.rate_type !== 'complimentary' && !['paid', 'waived'].includes(ticket.settlement_status ?? '')) {
            return fail('Settle the fee in Billing first.', 409);
        }

        const updated = await directus(`valet_tickets_hos/${id}`, {
            method: 'PATCH',
            body: {
                status,
                ...(status === 'retrieval_requested' && { requested_at: nowUtc(), lobby_at: null }),
                ...(status === 'at_lobby' && { lobby_at: nowUtc() }),
                ...(status === 'checked_out' && { checked_out_at: nowUtc(), retrieved_by: userId }),
            },
        });
        await logCustody(Number(id), status.replace(/_/g, ' '), userId);
        return NextResponse.json({ data: updated });
    });
}
