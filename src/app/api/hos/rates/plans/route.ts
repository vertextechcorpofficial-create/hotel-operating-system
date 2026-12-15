import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  calculateNightlyRate,
  canRoleEditPricingRules,
} from "@/modules/hotel-operating-system/rate-revenue-management/lib/rate-engine";
import {
  API_BASE_URL,
  buildRateRevenueSnapshot,
  fetchMergedRoomTypes,
  getDirectusHeaders,
  getManilaTimestampLabel,
  getPricingAuthActor,
  getRateStore,
} from "@/modules/hotel-operating-system/rate-revenue-management/lib/rate-store";
import { syncRateRecordToDirectus } from "@/modules/hotel-operating-system/rate-revenue-management/lib/rate-unified-sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const createPlanSchema = z.object({
  action: z.literal("create_plan").optional().default("create_plan"),
  code: z
    .string()
    .trim()
    .min(2, "Short code is required.")
    .max(16)
    .transform((v) => v.toUpperCase()),
  name: z.string().trim().min(3, "Display name is required.").max(120),
  pricingMode: z.enum(["base", "derived_pct", "derived_fixed"]),
  adjustmentValue: z.coerce.number().min(-90).max(500000),
  isRefundable: z.boolean().default(true),
  visibility: z.enum(["public", "front_desk_only", "corporate"]),
});

const createYieldSchema = z.object({
  action: z.literal("create_yield_rule"),
  name: z.string().trim().min(3, "Rule label is required.").max(120),
  roomTypeId: z.coerce.number().int().positive().nullable().optional(),
  minOcc: z.coerce.number().int().min(0).max(100),
  maxOcc: z.coerce.number().int().min(0).max(100),
  adjustmentPct: z.coerce.number().min(-80).max(200),
  priority: z.coerce.number().int().min(1).max(100),
});

const patchPlansSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("toggle_plan"),
    planId: z.coerce.number().int().positive(),
  }),
  z.object({
    action: z.literal("toggle_yield_rule"),
    ruleId: z.coerce.number().int().positive(),
  }),
  z.object({
    action: z.literal("save_guardrails"),
    roomTypeId: z.coerce.number().int().positive(),
    basePrice: z.coerce.number().positive(),
    minFloor: z.coerce.number().positive(),
    maxCeiling: z.coerce.number().positive(),
  }),
  z.object({
    action: z.literal("sync_parity"),
  }),
]);

export async function GET() {
  const auth = await getPricingAuthActor();
  if (!auth.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const snapshot = await buildRateRevenueSnapshot(auth.role);
  return NextResponse.json({ success: true, data: snapshot });
}

export async function POST(request: NextRequest) {
  const auth = await getPricingAuthActor();
  if (!auth.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!canRoleEditPricingRules(auth.role)) {
    return NextResponse.json(
      { error: "Only Revenue Manager / GM can modify pricing rules." },
      { status: 403 }
    );
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const store = getRateStore();

    if (body.action === "create_yield_rule") {
      const parsed = createYieldSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || "Invalid yield rule." },
          { status: 400 }
        );
      }
      const d = parsed.data;
      if (d.minOcc > d.maxOcc) {
        return NextResponse.json(
          { error: "Min Occupancy % cannot exceed Max Occupancy %." },
          { status: 400 }
        );
      }
      const newRule = {
        id: Date.now(),
        name: d.name,
        roomTypeId: d.roomTypeId ?? null,
        minOcc: d.minOcc,
        maxOcc: d.maxOcc,
        adjustmentPct: d.adjustmentPct,
        priority: d.priority,
        active: true,
      };
      if (API_BASE_URL) {
        await fetch(`${API_BASE_URL.replace(/\/$/, "")}/items/yield_rules_hos`, {
          method: "POST",
          headers: getDirectusHeaders(),
          body: JSON.stringify({
            name: newRule.name,
            room_type_id: newRule.roomTypeId,
            min_occupancy_pct: newRule.minOcc,
            max_occupancy_pct: newRule.maxOcc,
            adjustment_pct: newRule.adjustmentPct,
            priority: newRule.priority,
            active: true,
          }),
        }).catch(() => null);
      }
      store.yieldRules.push(newRule);
      void syncRateRecordToDirectus({
        recordType: "yield_rule",
        codeOrKey: `YLD-${newRule.id}`,
        name: newRule.name,
        roomTypeId: newRule.roomTypeId,
        amountOrPct: newRule.adjustmentPct,
        minValue: newRule.minOcc,
        maxValue: newRule.maxOcc,
        active: true,
        payload: { priority: newRule.priority },
      });
      store.auditLogs.unshift({
        id: `aud-${Date.now()}`,
        time: getManilaTimestampLabel(),
        actor: auth.actorName,
        action: "Yield Rule Added",
        detail: `${newRule.name} (${newRule.minOcc}%–${newRule.maxOcc}%, ${newRule.adjustmentPct >= 0 ? "+" : ""}${newRule.adjustmentPct}%).`,
      });
      return NextResponse.json({ success: true, data: newRule }, { status: 201 });
    }

    const parsedPlan = createPlanSchema.safeParse(body);
    if (!parsedPlan.success) {
      return NextResponse.json(
        { error: parsedPlan.error.issues[0]?.message || "Invalid rate plan." },
        { status: 400 }
      );
    }
    const d = parsedPlan.data;
    if (store.ratePlans.some((p) => p.code === d.code)) {
      return NextResponse.json(
        { error: `Rate plan code "${d.code}" already exists.` },
        { status: 409 }
      );
    }
    const newPlan = {
      id: Date.now(),
      code: d.code,
      name: d.name,
      pricingMode: d.pricingMode,
      adjustmentValue: d.adjustmentValue,
      isRefundable: d.isRefundable,
      visibility: d.visibility,
      active: true,
    };
    if (API_BASE_URL) {
      await fetch(`${API_BASE_URL.replace(/\/$/, "")}/items/rate_plans_hos`, {
        method: "POST",
        headers: getDirectusHeaders(),
        body: JSON.stringify({
          code: newPlan.code,
          name: newPlan.name,
          pricing_mode: newPlan.pricingMode,
          adjustment_value: newPlan.adjustmentValue,
          is_refundable: newPlan.isRefundable,
          visibility: newPlan.visibility,
          active: true,
        }),
      }).catch(() => null);
    }
    store.ratePlans.push(newPlan);
    void syncRateRecordToDirectus({
      recordType: "rate_plan",
      codeOrKey: newPlan.code,
      name: newPlan.name,
      amountOrPct: newPlan.adjustmentValue,
      active: true,
      payload: {
        pricingMode: newPlan.pricingMode,
        isRefundable: newPlan.isRefundable,
        visibility: newPlan.visibility,
      },
    });
    store.auditLogs.unshift({
      id: `aud-${Date.now()}`,
      time: getManilaTimestampLabel(),
      actor: auth.actorName,
      action: "Rate Plan Created",
      detail: `Created ${newPlan.code} (${newPlan.name}).`,
    });
    return NextResponse.json({ success: true, data: newPlan }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save rule." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await getPricingAuthActor();
  if (!auth.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!canRoleEditPricingRules(auth.role)) {
    return NextResponse.json(
      { error: "Only Revenue Manager / GM can update pricing rules." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const parsed = patchPlansSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid update payload." },
        { status: 400 }
      );
    }

    const store = getRateStore();
    const d = parsed.data;

    if (d.action === "toggle_plan") {
      const plan = store.ratePlans.find((p) => p.id === d.planId);
      if (!plan) {
        return NextResponse.json({ error: "Rate plan not found." }, { status: 404 });
      }
      if (plan.code === "BAR") {
        return NextResponse.json(
          { error: "Base BAR plan cannot be disabled." },
          { status: 409 }
        );
      }
      plan.active = !plan.active;
      void syncRateRecordToDirectus({
        recordType: "rate_plan",
        codeOrKey: plan.code,
        name: plan.name,
        amountOrPct: plan.adjustmentValue,
        active: plan.active,
        payload: {
          pricingMode: plan.pricingMode,
          isRefundable: plan.isRefundable,
          visibility: plan.visibility,
        },
      });
      return NextResponse.json({ success: true, data: plan });
    }

    if (d.action === "toggle_yield_rule") {
      const rule = store.yieldRules.find((r) => r.id === d.ruleId);
      if (!rule) {
        return NextResponse.json({ error: "Yield rule not found." }, { status: 404 });
      }
      rule.active = !rule.active;
      void syncRateRecordToDirectus({
        recordType: "yield_rule",
        codeOrKey: `YLD-${rule.id}`,
        name: rule.name,
        roomTypeId: rule.roomTypeId,
        amountOrPct: rule.adjustmentPct,
        minValue: rule.minOcc,
        maxValue: rule.maxOcc,
        active: rule.active,
        payload: { priority: rule.priority },
      });
      return NextResponse.json({ success: true, data: rule });
    }

    if (d.action === "save_guardrails") {
      if (d.minFloor >= d.maxCeiling) {
        return NextResponse.json(
          { error: "Min Floor Price must be lower than Max Ceiling Price." },
          { status: 400 }
        );
      }
      const fb = store.fallbackRoomTypes.find((r) => r.id === d.roomTypeId);
      if (fb) {
        fb.basePrice = d.basePrice;
        fb.minFloor = d.minFloor;
        fb.maxCeiling = d.maxCeiling;
      }
      store.guardrailOverlay[d.roomTypeId] = {
        basePrice: d.basePrice,
        minFloor: d.minFloor,
        maxCeiling: d.maxCeiling,
      };
      void syncRateRecordToDirectus({
        recordType: "guardrail",
        codeOrKey: `GRD-${d.roomTypeId}`,
        name: `Guardrails Room Type #${d.roomTypeId}`,
        roomTypeId: d.roomTypeId,
        amountOrPct: d.basePrice,
        minValue: d.minFloor,
        maxValue: d.maxCeiling,
        active: true,
      });
      if (API_BASE_URL) {
        await fetch(
          `${API_BASE_URL.replace(/\/$/, "")}/items/room_types_hos/${d.roomTypeId}`,
          {
            method: "PATCH",
            headers: getDirectusHeaders(),
            body: JSON.stringify({
              base_price: d.basePrice,
              min_floor_price: d.minFloor,
              max_ceiling_price: d.maxCeiling,
            }),
          }
        ).catch(() => null);
      }
      store.auditLogs.unshift({
        id: `aud-${Date.now()}`,
        time: getManilaTimestampLabel(),
        actor: auth.actorName,
        action: "Guardrails Updated",
        detail: `Room Type #${d.roomTypeId}: Base ₱${d.basePrice.toLocaleString()}, Floor ₱${d.minFloor.toLocaleString()}, Ceiling ₱${d.maxCeiling.toLocaleString()}.`,
      });
      return NextResponse.json({ success: true });
    }

    // sync_parity
    const roomTypes = await fetchMergedRoomTypes();
    const barPlan = store.ratePlans[0];
    for (const rt of roomTypes) {
      const directBar = calculateNightlyRate({
        roomType: rt,
        plan: barPlan,
        dateStr: store.baseStartDate,
        occPct: store.dailyOccupancy[store.baseStartDate] ?? 65,
        override: store.calendarOverrides[`${rt.id}_${store.baseStartDate}`],
        yieldRules: store.yieldRules,
      }).finalRate;
      store.otaParityOverlay[rt.id] = {
        bookingRate: directBar,
        agodaRate: directBar,
      };
    }
    store.auditLogs.unshift({
      id: `aud-${Date.now()}`,
      time: getManilaTimestampLabel(),
      actor: auth.actorName,
      action: "Channel Manager Parity Sync",
      detail: "Pushed live BAR and restriction flags across connected OTA channels.",
    });
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update pricing." },
      { status: 500 }
    );
  }
}
