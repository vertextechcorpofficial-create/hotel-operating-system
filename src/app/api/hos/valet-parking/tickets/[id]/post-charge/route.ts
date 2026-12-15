import { NextResponse } from 'next/server';
import { directus, fail, logCustody, nowUtc, toMillis, withStaff } from '../../../_lib';

interface Ticket {
    ticket_number: string;
    plate_number: string;
    reservation_id: number | null;
    zone_id: number;
    rate_type: string;
    parked_at: string;
    settlement_status: string | null;
}

/** POST /api/hos/valet-parking/tickets/:id/post-charge (adds the parking fee to the guest folio) */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
    return withStaff(async (userId) => {
        const { id } = await params;
        if (!/^\d+$/.test(id)) return fail('Invalid ticket id.', 400);

        const ticket = await directus<Ticket>(`valet_tickets_hos/${id}`);
        if (ticket.settlement_status === 'posting') return fail('A charge is being posted. Refresh and try again.', 409);
        if (ticket.settlement_status) return fail('This ticket is already settled.', 409);
        if (ticket.rate_type === 'complimentary') return fail('Complimentary parking has no charge.', 400);
        if (ticket.rate_type === 'overnight_folio' && !ticket.reservation_id) return fail('This ticket has no room folio.', 400);

        const zone = await directus<{ hourly_rate: string; overnight_rate: string; event_rate: string | null }>(
            `parking_zones_hos/${ticket.zone_id}`
        );
        const hours = Math.max(1, Math.ceil((Date.now() - toMillis(ticket.parked_at)) / 3_600_000));
        const amount =
            ticket.rate_type === 'overnight_folio' ? Number(zone.overnight_rate)
                : ticket.rate_type === 'event_pass' ? Number(zone.event_rate ?? 0)
                    : Number(zone.hourly_rate) * hours;
        if (!(amount > 0)) return fail('Set the zone rate first.', 400);

        // Mark the ticket before charging, so a second click cannot bill the guest twice.
        await directus(`valet_tickets_hos/${id}`, { method: 'PATCH', body: { settlement_status: 'posting' } });
        try {
            // Walk-in cars have no room: the fee is collected at the desk and only recorded here.
            if (ticket.reservation_id) await directus('guest_charges_hos', {
                method: 'POST',
                body: {
                    reservation_id: ticket.reservation_id,
                    charge_type: 'Parking',
                    description: `Valet parking ${ticket.ticket_number} (${ticket.plate_number})`,
                    amount,
                    charge_date: new Date().toISOString(),
                    created_by: userId,
                    updated_by: userId,
                },
            });
        } catch (error) {
            await directus(`valet_tickets_hos/${id}`, { method: 'PATCH', body: { settlement_status: null } });
            throw error;
        }

        const updated = await directus(`valet_tickets_hos/${id}`, {
            method: 'PATCH',
            body: { settlement_status: 'paid', charge_amount: amount, settled_at: nowUtc() },
        });
        await logCustody(Number(id), 'fee posted', userId);
        return NextResponse.json({ data: updated });
    });
}
