import { NextResponse } from "next/server";
import { z } from "zod";
import { directus, fail, filterParam, withStaff } from "../_lib";
import { toZone, type ZoneRow } from "@/modules/hotel-operating-system/valet-parking/lib/valet-store";

const safeName = z.string().trim().min(2).max(60)
  .refine((v) => !/[<>]|javascript:/i.test(v), "Invalid characters in zone name.")
  .refine((v) => !/^\d+$/.test(v), "Zone name cannot be numbers only.");

const createSchema = z.object({
  name: safeName,
  total: z.coerce.number().int().min(1).max(500),
  ev: z.coerce.number().int().min(0).max(500),
  hourly: z.coerce.number().min(0).max(50000),
  overnight: z.coerce.number().min(0).max(100000),
});

const patchSchema = z.object({
  id: z.coerce.number().int().positive(),
  name: safeName.optional(),
  total: z.coerce.number().int().min(0).max(500).optional(),
  ev: z.coerce.number().int().min(0).max(500).optional(),
  hourly: z.coerce.number().min(0).max(50000).optional(),
  overnight: z.coerce.number().min(0).max(100000).optional(),
  active: z.boolean().optional(),
});

/** GET /api/hos/valet-parking/zones */
export async function GET() {
  return withStaff(async () => {
    const rows = await directus<ZoneRow[]>("parking_zones_hos?limit=-1&sort=id");
    return NextResponse.json({ success: true, source: "directus", zones: rows.map(toZone) });
  });
}

/** POST /api/hos/valet-parking/zones */
export async function POST(request: Request) {
  return withStaff(async () => {
    const parsed = createSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid zone.", 400);
    const z = parsed.data;
    if (z.ev > z.total) return fail("EV slots cannot exceed total slots.", 400);
    const row = await directus<ZoneRow>("parking_zones_hos", {
      method: "POST",
      body: { name: z.name, total_slots: z.total, ev_slots: z.ev, hourly_rate: z.hourly, overnight_rate: z.overnight, active: true },
    });
    return NextResponse.json({ success: true, zone: toZone(row) }, { status: 201 });
  });
}

/** PATCH /api/hos/valet-parking/zones (slots, rates, open or closed) */
export async function PATCH(request: Request) {
  return withStaff(async () => {
    const parsed = patchSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid zone update.", 400);
    const { id, name, total, ev, hourly, overnight, active } = parsed.data;

    if (active === false) {
      const open = await directus<{ id: number }[]>(
        `valet_tickets_hos?limit=1&fields=id&${filterParam({ zone_id: { _eq: id }, status: { _neq: "checked_out" } })}`,
      );
      if (open.length) return fail("Move the parked cars before closing this zone.", 409);
    }

    const body = {
      ...(name !== undefined && { name }), ...(total !== undefined && { total_slots: total }), ...(ev !== undefined && { ev_slots: ev }),
      ...(hourly !== undefined && { hourly_rate: hourly }), ...(overnight !== undefined && { overnight_rate: overnight }),
      ...(active !== undefined && { active }),
    };
    if (!Object.keys(body).length) return fail("Nothing to update.", 400);
    const row = await directus<ZoneRow>(`parking_zones_hos/${id}`, { method: "PATCH", body });
    return NextResponse.json({ success: true, zone: toZone(row) });
  });
}
