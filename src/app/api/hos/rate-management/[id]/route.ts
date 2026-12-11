import { NextResponse } from "next/server";
import { z } from "zod";
import { formatPesoShort } from "@/modules/hotel-operating-system/rate-management/lib/rate-engine";
import {
  appendRateAudit,
  getAuthActor,
  getRateStoreRef,
  getRateWorkspace,
  syncPromoCodeToDirectus,
  syncRateRuleToDirectus,
} from "@/modules/hotel-operating-system/rate-management/lib/rate-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const roleSchema = z
  .enum(["Revenue/Hotel Manager", "Front Desk Agent", "Public Guest"])
  .default("Revenue/Hotel Manager");

const meaningfulText = (label: string, min: number, max: number) =>
  z
    .string()
    .trim()
    .min(min, `${label} must be at least ${min} characters.`)
    .max(max)
    .refine(
      (v) => /[A-Za-z]{2,}/.test(v) && !/(.)\1{5,}/.test(v),
      `${label} must include meaningful words (not only numbers or symbols).`
    );

const patchSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("status"),
    entityType: z.enum(["rule", "promo"]),
    role: roleSchema,
    nextStatus: z.enum([
      "Draft",
      "Scheduled",
      "Active",
      "Expired",
      "Deactivated",
    ]),
    reason: meaningfulText("Reason", 2, 400),
  }),
  z.object({
    action: z.literal("update"),
    entityType: z.literal("rule"),
    role: roleSchema,
    name: meaningfulText("Rule name", 2, 120),
    category: z.enum(["Holiday Override", "Seasonal Rule", "Weekend Rule"]),
    adjType: z.enum(["multiplier", "fixed"]),
    adjValue: z.coerce.number().positive(),
    status: z.enum(["Draft", "Scheduled", "Active"]),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    roomTypes: z.array(z.string().min(1)).min(1),
    daysOfWeek: z.array(z.coerce.number().int().min(0).max(6)).min(1),
    reason: meaningfulText("Reason", 2, 400),
  }),
  z.object({
    action: z.literal("update"),
    entityType: z.literal("promo"),
    role: roleSchema,
    code: z
      .string()
      .trim()
      .min(3)
      .max(40)
      .refine(
        (v) => /[A-Za-z]{2,}/.test(v) && !/(.)\1{5,}/.test(v),
        "Promo code must include letters (e.g. SUMMER20)."
      ),
    description: meaningfulText("Promo description", 3, 200),
    discType: z.enum(["percent", "flat"]),
    discValue: z.coerce.number().positive(),
    status: z.enum(["Draft", "Scheduled", "Active"]),
    validFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    validUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    minNights: z.coerce.number().int().min(1),
    minSpend: z.coerce.number().min(0),
    totalCap: z.coerce.number().int().min(1),
    roomTypes: z.array(z.string().min(1)).min(1),
    reason: meaningfulText("Reason", 2, 400),
  }),
]);

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await getAuthActor();
  if (!auth.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = patchSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid payload" },
      { status: 400 }
    );
  }

  const data = parsed.data;
  if (data.role !== "Revenue/Hotel Manager") {
    return NextResponse.json(
      { error: "Only Revenue/Hotel Managers can modify pricing or promos." },
      { status: 403 }
    );
  }

  const store = getRateStoreRef();
  const todayManila = new Date(Date.now() + 8 * 3600_000)
    .toISOString()
    .split("T")[0];

  if (data.action === "status") {
    if (data.entityType === "rule") {
      const item = store.rateRules.find((r) => r.id === id);
      if (!item) {
        return NextResponse.json(
          { error: "Rate rule not found." },
          { status: 404 }
        );
      }
      if (data.nextStatus === "Active" && item.endDate < todayManila) {
        return NextResponse.json(
          {
            error: `Cannot activate rate rule "${item.name}" because its end date (${item.endDate}) has already passed.`,
          },
          { status: 400 }
        );
      }
      const prev = item.status;
      item.status = data.nextStatus;
      await syncRateRuleToDirectus(item, false);
      await appendRateAudit(
        auth.actor,
        data.role,
        `rate_rules_hos (${item.id})`,
        `${prev} → ${data.nextStatus}`,
        data.reason
      );
      const workspace = await getRateWorkspace();
      return NextResponse.json({
        workspace,
        message: `Status updated to ${data.nextStatus}.`,
      });
    }

    const promo = store.promoCodes.find((p) => p.id === id);
    if (!promo) {
      return NextResponse.json(
        { error: "Promo code not found." },
        { status: 404 }
      );
    }
    if (data.nextStatus === "Active" && promo.validUntil < todayManila) {
      return NextResponse.json(
        {
          error: `Cannot activate promo "${promo.code}" because its valid-until date (${promo.validUntil}) has already passed.`,
        },
        { status: 400 }
      );
    }
    const prev = promo.status;
    promo.status = data.nextStatus;
    await syncPromoCodeToDirectus(promo, false);
    await appendRateAudit(
      auth.actor,
      data.role,
      `promo_codes_hos (${promo.code})`,
      `${prev} → ${data.nextStatus}`,
      data.reason
    );
    const workspace = await getRateWorkspace();
    return NextResponse.json({
      workspace,
      message: `Status updated to ${data.nextStatus}.`,
    });
  }

  if (data.entityType === "rule") {
    if (data.endDate < data.startDate) {
      return NextResponse.json(
        { error: "End date must be on or after start date." },
        { status: 400 }
      );
    }
    const idx = store.rateRules.findIndex((r) => r.id === id);
    if (idx === -1) {
      return NextResponse.json(
        { error: "Rate rule not found." },
        { status: 404 }
      );
    }
    const prev = store.rateRules[idx];
    const priority: 1 | 2 | 3 =
      data.category === "Holiday Override"
        ? 1
        : data.category === "Seasonal Rule"
        ? 2
        : 3;

    const updatedRule = {
      id,
      name: data.name,
      category: data.category,
      priority,
      adjType: data.adjType,
      adjValue: data.adjValue,
      roomTypes: data.roomTypes,
      startDate: data.startDate,
      endDate: data.endDate,
      daysOfWeek: data.daysOfWeek,
      status: data.status,
    };
    store.rateRules[idx] = updatedRule;
    await syncRateRuleToDirectus(updatedRule, false);
    await appendRateAudit(
      auth.actor,
      data.role,
      `rate_rules_hos (${id})`,
      `${prev.status} → ${data.status} (${
        data.adjType === "fixed"
          ? formatPesoShort(data.adjValue)
          : `${data.adjValue}x`
      })`,
      data.reason
    );
    const workspace = await getRateWorkspace();
    return NextResponse.json({
      workspace,
      message: `Updated rate rule "${data.name}".`,
    });
  }

  if (data.discType === "percent" && data.discValue > 100) {
    return NextResponse.json(
      { error: "Percentage discount cannot exceed 100%." },
      { status: 400 }
    );
  }
  if (data.validUntil < data.validFrom) {
    return NextResponse.json(
      { error: "Valid Until must be on or after Valid From." },
      { status: 400 }
    );
  }
  const pIdx = store.promoCodes.findIndex((p) => p.id === id);
  if (pIdx === -1) {
    return NextResponse.json(
      { error: "Promo code not found." },
      { status: 404 }
    );
  }
  const existing = store.promoCodes[pIdx];
  if (data.totalCap < existing.usedCount) {
    return NextResponse.json(
      {
        error: `Total usage cap (${data.totalCap}) cannot be less than already redeemed count (${existing.usedCount}).`,
      },
      { status: 400 }
    );
  }
  const nextCode = data.code.trim().toUpperCase();
  const updatedPromo = {
    id,
    code: nextCode,
    description: data.description,
    discType: data.discType,
    discValue: data.discValue,
    validFrom: data.validFrom,
    validUntil: data.validUntil,
    roomTypes: data.roomTypes,
    minNights: data.minNights,
    minSpend: data.minSpend,
    usedCount: existing.usedCount,
    totalCap: data.totalCap,
    status: data.status,
  };
  store.promoCodes[pIdx] = updatedPromo;
  await syncPromoCodeToDirectus(updatedPromo, false);
  await appendRateAudit(
    auth.actor,
    data.role,
    `promo_codes_hos (${nextCode})`,
    `Updated (${data.status}, Cap ${data.totalCap})`,
    data.reason
  );
  const workspace = await getRateWorkspace();
  return NextResponse.json({
    workspace,
    message: `Updated promo code ${nextCode}.`,
  });
}
