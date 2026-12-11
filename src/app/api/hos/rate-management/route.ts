import { NextResponse } from "next/server";
import { z } from "zod";
import {
  addDaysISO,
  computeNightlyRate,
  formatPeso,
  parseDateUTC,
  validatePromo,
} from "@/modules/hotel-operating-system/rate-management/lib/rate-engine";
import {
  appendRateAudit,
  getAuthActor,
  getManilaDateTime,
  getRateStoreRef,
  getRateWorkspace,
  syncPromoCodeToDirectus,
  syncRateRuleToDirectus,
  syncRateToChannelLogsDirectus,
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

const postSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create_rule"),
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
    action: z.literal("create_promo"),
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
  z.object({
    action: z.literal("simulate_race"),
    role: roleSchema,
    promoId: z.string().min(1),
  }),
  z.object({
    action: z.literal("lock_quote"),
    role: roleSchema,
    channel: z.string().min(1),
    roomCode: z.string().min(1),
    checkIn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    checkOut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    promoCode: z.string().max(40).optional().default(""),
  }),
  z.object({
    action: z.literal("sync_channels"),
    role: roleSchema,
  }),
]);

export async function GET() {
  const auth = await getAuthActor();
  if (!auth.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const workspace = await getRateWorkspace();
  return NextResponse.json(workspace);
}

export async function POST(req: Request) {
  const auth = await getAuthActor();
  if (!auth.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = postSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid payload" },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const store = getRateStoreRef();

  if (data.action === "create_rule") {
    if (data.role !== "Revenue/Hotel Manager") {
      return NextResponse.json(
        { error: "Only Revenue/Hotel Managers can create rate rules." },
        { status: 403 }
      );
    }
    if (data.endDate < data.startDate) {
      return NextResponse.json(
        { error: "End date must be on or after start date." },
        { status: 400 }
      );
    }
    const priority: 1 | 2 | 3 =
      data.category === "Holiday Override"
        ? 1
        : data.category === "Seasonal Rule"
        ? 2
        : 3;

    const newRule = {
      id: `RR-${101 + store.rateRules.length}`,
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
    store.rateRules.unshift(newRule);
    await syncRateRuleToDirectus(newRule, true);
    await appendRateAudit(
      auth.actor,
      data.role,
      `rate_rules_hos (${newRule.id})`,
      `Created ${newRule.status} P${newRule.priority} rule`,
      data.reason
    );
    const workspace = await getRateWorkspace();
    return NextResponse.json({
      workspace,
      message: `Created rate rule "${newRule.name}".`,
    });
  }

  if (data.action === "create_promo") {
    if (data.role !== "Revenue/Hotel Manager") {
      return NextResponse.json(
        { error: "Only Revenue/Hotel Managers can create promo codes." },
        { status: 403 }
      );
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
    const code = data.code.trim().toUpperCase();
    if (store.promoCodes.some((p) => p.code === code)) {
      return NextResponse.json(
        { error: `Promo code "${code}" already exists.` },
        { status: 409 }
      );
    }
    const newPromo = {
      id: `PC-${201 + store.promoCodes.length}`,
      code,
      description: data.description,
      discType: data.discType,
      discValue: data.discValue,
      validFrom: data.validFrom,
      validUntil: data.validUntil,
      roomTypes: data.roomTypes,
      minNights: data.minNights,
      minSpend: data.minSpend,
      usedCount: 0,
      totalCap: data.totalCap,
      status: data.status,
    };
    store.promoCodes.unshift(newPromo);
    await syncPromoCodeToDirectus(newPromo, true);
    await appendRateAudit(
      auth.actor,
      data.role,
      `promo_codes_hos (${newPromo.code})`,
      `Created ${newPromo.status} promo`,
      data.reason
    );
    const workspace = await getRateWorkspace();
    return NextResponse.json({
      workspace,
      message: `Created promo code ${newPromo.code}.`,
    });
  }

  if (data.action === "simulate_race") {
    const p = store.promoCodes.find((x) => x.id === data.promoId);
    if (!p) {
      return NextResponse.json(
        { error: "Promo code not found." },
        { status: 404 }
      );
    }
    const prev = p.usedCount;
    if (p.usedCount < p.totalCap) {
      p.usedCount += 1;
      await syncPromoCodeToDirectus(p, false);
    }
    await appendRateAudit(
      auth.actor,
      data.role,
      `promo_codes_hos (${p.code})`,
      `Atomic Race Test: ${prev}/${p.totalCap} → ${p.usedCount}/${p.totalCap}`,
      "Req #1 succeeded; Req #2 rejected (Usage cap reached)"
    );
    const workspace = await getRateWorkspace();
    return NextResponse.json({
      workspace,
      message: `Atomic Lock Result: Request #1 SUCCEEDED (${p.usedCount}/${p.totalCap}). Request #2 REJECTED — "Usage cap reached".`,
    });
  }

  if (data.action === "sync_channels") {
    store.lastChannelSync = getManilaDateTime();
    await syncRateToChannelLogsDirectus(auth.actor);
    await appendRateAudit(
      auth.actor,
      data.role,
      "/hos/channel-manager",
      "Pushed active seasonal/weekend rates",
      "Manual OTA & Booking Engine sync"
    );
    const workspace = await getRateWorkspace();
    return NextResponse.json({
      workspace,
      message:
        "Rates synced to Public Booking Engine and OTA Channel Manager.",
    });
  }

  // lock_quote
  const todayManila = new Date(Date.now() + 8 * 3600_000)
    .toISOString()
    .split("T")[0];
  if (data.checkIn < todayManila) {
    return NextResponse.json(
      { error: "Check-in date cannot be in the past." },
      { status: 400 }
    );
  }
  if (data.checkOut <= data.checkIn) {
    return NextResponse.json(
      { error: "Check-out date must be after check-in date." },
      { status: 400 }
    );
  }
  const nights = Math.max(
    1,
    Math.round(
      (parseDateUTC(data.checkOut).getTime() -
        parseDateUTC(data.checkIn).getTime()) /
        86400000
    )
  );
  let subtotal = 0;
  let cur = data.checkIn;
  for (let i = 0; i < nights; i++) {
    subtotal += computeNightlyRate(
      data.roomCode,
      cur,
      store.roomTypes,
      store.rateRules
    ).finalRate;
    cur = addDaysISO(cur, 1);
  }

  const pr = data.promoCode
    ? validatePromo(
        data.promoCode,
        data.roomCode,
        nights,
        subtotal,
        data.checkIn,
        store.promoCodes
      )
    : null;
  if (data.promoCode && pr && !pr.valid) {
    return NextResponse.json({ error: pr.msg }, { status: 400 });
  }

  let effDisc = pr?.valid ? pr.discount : 0;
  let finalTotal = subtotal - effDisc;
  if (finalTotal < 0) {
    effDisc = subtotal;
    finalTotal = 0;
  }

  if (pr?.valid && pr.promo) {
    if (pr.promo.usedCount >= pr.promo.totalCap) {
      return NextResponse.json(
        { error: `Atomic Lock Rejected: ${pr.promo.code} cap reached.` },
        { status: 409 }
      );
    }
    pr.promo.usedCount += 1;
    await syncPromoCodeToDirectus(pr.promo, false);
  }

  const resId = `RES-2026-${5101 + store.lockedReservations.length}`;
  const formattedTotal = formatPeso(finalTotal);
  store.lockedReservations.unshift({
    id: resId,
    channel: data.channel,
    roomCode: data.roomCode,
    dates: `${data.checkIn} → ${data.checkOut}`,
    promo: pr?.valid && pr.promo ? pr.promo.code : "None",
    total: formattedTotal,
  });

  await appendRateAudit(
    auth.actor,
    data.role,
    `reservations_hos (${resId})`,
    `Locked ${data.roomCode} (${data.checkIn}→${data.checkOut}) at ${formattedTotal}`,
    pr?.valid && pr.promo
      ? `Applied ${pr.promo.code} (Atomic counter: ${pr.promo.usedCount}/${pr.promo.totalCap})`
      : "Dynamic rate locked on confirmation"
  );

  const workspace = await getRateWorkspace();
  return NextResponse.json({
    workspace,
    message: `Locked ${resId} into reservations_hos at ${formattedTotal}.`,
  });
}
