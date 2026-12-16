import { NextResponse } from 'next/server';
import type { Asset, Ticket } from '@/modules/hotel-operating-system/maintenance-engineering/shared';
import { ORDERS, audit, directus, filterParam, nowUtc, today, withMaintenance } from '../_lib';

/** One work order per asset and due date, so running it again makes no duplicates. */
async function generate(userId: number) {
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
    return NextResponse.json({ success: true, created });
}

export async function POST(request: Request) {
    // A scheduled job sends the Directus static token; the button uses the login cookie.
    const token = process.env.DIRECTUS_STATIC_TOKEN;
    if (token && request.headers.get('authorization') === `Bearer ${token}`) return generate(0);
    return withMaintenance(generate);
}
