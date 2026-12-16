import { NextResponse } from 'next/server';
import { z } from 'zod';
import { PRIORITIES, type Policy } from '@/modules/hotel-operating-system/maintenance-engineering/shared';
import { directus, fail, filterParam, withMaintenance } from '../_lib';

const schema = z.object({ kind: z.enum(['sla', 'part']), code: z.string().trim().min(1).max(120), value: z.number().min(0) });

/** Saves an SLA target (hours) or a parts catalog price. */
export async function POST(request: Request) {
    return withMaintenance(async (userId) => {
        const parsed = schema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return fail('Enter a name and a number.', 400);
        const { kind, code, value } = parsed.data;
        if (kind === 'sla' && (!(PRIORITIES as readonly string[]).includes(code) || value <= 0)) return fail('Invalid SLA target.', 400);
        const found = await directus<Policy[]>(`maintenance_policies_hos?limit=1&${filterParam({ _and: [{ kind: { _eq: kind } }, { code: { _eq: code } }] })}`);
        await directus(found.length ? `maintenance_policies_hos/${found[0].id}` : 'maintenance_policies_hos', {
            method: found.length ? 'PATCH' : 'POST', body: { kind, code, value, updated_by: userId },
        });
        return NextResponse.json({ success: true });
    });
}
