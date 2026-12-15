import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  addDaysIso,
  canRoleEditPricingRules,
  formatShortDateParts,
} from "@/modules/hotel-operating-system/rate-revenue-management/lib/rate-engine";
import {
  getManilaTimestampLabel,
  getPricingAuthActor,
  getRateStore,
} from "@/modules/hotel-operating-system/rate-revenue-management/lib/rate-store";
import { syncRateRecordToDirectus } from "@/modules/hotel-operating-system/rate-revenue-management/lib/rate-unified-sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const calendarPatchSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("single_cell"),
    roomTypeId: z.coerce.number().int().positive(),
    dateStr: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    overrideRate: z.coerce.number().positive().nullable().optional(),
    minLos: z.coerce.number().int().min(1).max(30).nullable().optional(),
    cta: z.boolean().default(false),
    ctd: z.boolean().default(false),
    stopSell: z.boolean().default(false),
  }),
  z.object({
    action: z.literal("bulk_update"),
    roomTypeId: z.coerce.number().int().positive(),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    weekdays: z.array(z.coerce.number().int().min(0).max(6)).min(1),
    overrideRate: z.coerce.number().positive().nullable().optional(),
    minLos: z.coerce.number().int().min(1).max(30).nullable().optional(),
    cta: z.boolean().default(false),
    ctd: z.boolean().default(false),
    stopSell: z.boolean().default(false),
  }),
]);

export async function GET() {
  const auth = await getPricingAuthActor();
  if (!auth.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const store = getRateStore();
  return NextResponse.json({
    success: true,
    data: {
      baseStartDate: store.baseStartDate,
      dailyOccupancy: store.dailyOccupancy,
      calendarOverrides: store.calendarOverrides,
    },
  });
}

export async function PATCH(request: NextRequest) {
  const auth = await getPricingAuthActor();
  if (!auth.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!canRoleEditPricingRules(auth.role)) {
    return NextResponse.json(
      { error: "Only Revenue Manager / GM can edit rate calendar overrides." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const parsed = calendarPatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid calendar update." },
        { status: 400 }
      );
    }

    const store = getRateStore();
    const d = parsed.data;

    if (d.action === "single_cell") {
      store.calendarOverrides[`${d.roomTypeId}_${d.dateStr}`] = {
        overrideRate: d.overrideRate ?? null,
        minLos: d.minLos ?? null,
        maxLos: null,
        cta: d.cta,
        ctd: d.ctd,
        stopSell: d.stopSell,
      };
      void syncRateRecordToDirectus({
        recordType: "calendar_override",
        codeOrKey: `${d.roomTypeId}_${d.dateStr}`,
        name: `Override Room #${d.roomTypeId} (${d.dateStr})`,
        roomTypeId: d.roomTypeId,
        targetDate: d.dateStr,
        amountOrPct: d.overrideRate ?? null,
        minValue: d.minLos ?? null,
        payload: { cta: d.cta, ctd: d.ctd, stopSell: d.stopSell },
      });
      store.auditLogs.unshift({
        id: `aud-${Date.now()}`,
        time: getManilaTimestampLabel(),
        actor: auth.actorName,
        action: "Cell Override Saved",
        detail: `Room Type #${d.roomTypeId} on ${d.dateStr} updated (Rate: ${
          d.overrideRate ? `₱${d.overrideRate.toLocaleString()}` : "Base"
        }, Stop-Sell: ${d.stopSell}).`,
      });
      return NextResponse.json({
        success: true,
        data: { updatedCount: 1, calendarOverrides: store.calendarOverrides },
      });
    }

    if (d.endDate < d.startDate) {
      return NextResponse.json(
        { error: "End date must be on or after start date." },
        { status: 400 }
      );
    }

    let cursor = d.startDate;
    let updatedCount = 0;
    while (cursor <= d.endDate && updatedCount < 90) {
      const info = formatShortDateParts(cursor);
      if (d.weekdays.includes(info.dowNum)) {
        const key = `${d.roomTypeId}_${cursor}`;
        const existing = store.calendarOverrides[key];
        store.calendarOverrides[key] = {
          overrideRate:
            d.overrideRate !== undefined
              ? d.overrideRate
              : existing?.overrideRate ?? null,
          minLos: d.minLos !== undefined ? d.minLos : existing?.minLos ?? null,
          maxLos: existing?.maxLos ?? null,
          cta: d.cta,
          ctd: d.ctd,
          stopSell: d.stopSell,
        };
        const saved = store.calendarOverrides[key];
        void syncRateRecordToDirectus({
          recordType: "calendar_override",
          codeOrKey: key,
          name: `Override Room #${d.roomTypeId} (${cursor})`,
          roomTypeId: d.roomTypeId,
          targetDate: cursor,
          amountOrPct: saved.overrideRate ?? null,
          minValue: saved.minLos ?? null,
          payload: { cta: saved.cta, ctd: saved.ctd, stopSell: saved.stopSell },
        });
        updatedCount += 1;
      }
      cursor = addDaysIso(cursor, 1);
    }

    store.auditLogs.unshift({
      id: `aud-${Date.now()}`,
      time: getManilaTimestampLabel(),
      actor: auth.actorName,
      action: "Bulk Calendar Update",
      detail: `Applied to ${updatedCount} night(s) for Room Type #${d.roomTypeId} (${d.startDate} → ${d.endDate}).`,
    });

    return NextResponse.json({
      success: true,
      data: { updatedCount, calendarOverrides: store.calendarOverrides },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update calendar." },
      { status: 500 }
    );
  }
}
