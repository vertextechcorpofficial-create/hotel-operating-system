import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ASSET_STATUSES, manilaDay, plusDays, type Asset } from '@/modules/hotel-operating-system/maintenance-engineering/shared';
import { directus, fail, filterParam, nowUtc, validCategory, withMaintenance } from '../_lib';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish();
const schema = z.object({
    id: z.number().int().positive().optional(),
    asset_tag: z.string().trim().min(1).max(64),
    name: z.string().trim().min(1).max(120),
    category: z.string().max(40),
    room_id: z.number().int().positive().nullish(),
    location: z.string().trim().max(120).nullish(),
    serial_number: z.string().trim().max(120).nullish(),
    vendor_name: z.string().trim().max(120).nullish(),
    warranty_until: date,
    pm_interval_days: z.number().int().positive().max(3650).nullish(),
    last_pm_at: date,
    next_pm_at: date,
    status: z.enum(ASSET_STATUSES).default('operational'),
});

export async function GET() {
    return withMaintenance(async () => NextResponse.json({ data: await directus<Asset[]>('maintenance_assets_hos?limit=-1&sort=asset_tag') }));
}

/** Creates an asset, or updates it when an id is sent. */
export async function POST(request: Request) {
    return withMaintenance(async (userId) => {
        const parsed = schema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return fail('Fill in the asset tag, name and category.', 400);
        const { id, ...input } = parsed.data;
        if (!(await validCategory(input.category))) return fail('Unknown category.', 400);
        const same = await directus<Asset[]>(`maintenance_assets_hos?limit=2&${filterParam({ asset_tag: { _eq: input.asset_tag } })}`);
        if (same.some((a) => a.id !== id)) return fail('That asset tag is already used.', 409);
        // Without a first due date the asset would never get a PM ticket.
        if (input.pm_interval_days && !input.next_pm_at) input.next_pm_at = plusDays(input.last_pm_at ?? manilaDay(Date.now()), input.pm_interval_days);
        await directus(id ? `maintenance_assets_hos/${id}` : 'maintenance_assets_hos', {
            method: id ? 'PATCH' : 'POST',
            body: { ...input, updated_by: userId, ...(id ? {} : { created_by: userId, created_at: nowUtc() }) },
        });
        return NextResponse.json({ success: true });
    });
}
