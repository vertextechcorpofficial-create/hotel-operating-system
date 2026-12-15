import type {
  CalendarOverride,
  NightlyRateCalculation,
  PricingRole,
  PromoCode,
  RatePlan,
  RoomTypeGuardrail,
  StayQuoteResult,
  YieldRule,
} from "../types";

export function canRoleEditPricingRules(role: PricingRole): boolean {
  return role === "revenue_mgr";
}

export function canRoleEditPromos(role: PricingRole): boolean {
  return role === "revenue_mgr" || role === "sales_mktg";
}

export function resolvePricingRoleFromClaims(
  rawRole: string | null | undefined
): PricingRole {
  const normalized = (rawRole ?? "").trim().toLowerCase();
  if (
    normalized.includes("sales") ||
    normalized.includes("marketing") ||
    normalized.includes("mktg")
  ) {
    return "sales_mktg";
  }
  if (
    normalized.includes("front") ||
    normalized.includes("desk") ||
    normalized.includes("reception") ||
    normalized.includes("reservation")
  ) {
    return "front_desk";
  }
  return "revenue_mgr";
}

export function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

export function getDateWindow(startIso: string, count: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < count; i += 1) {
    out.push(addDaysIso(startIso, i));
  }
  return out;
}

export function formatShortDateParts(isoDate: string): {
  dow: string;
  day: number;
  month: string;
  dowNum: number;
} {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return {
    dow: dt.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" }),
    day: dt.getUTCDate(),
    month: dt.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" }),
    dowNum: dt.getUTCDay(),
  };
}

export function findMatchingYieldRule(
  yieldRules: YieldRule[],
  roomTypeId: number,
  occPct: number
): YieldRule | null {
  const sorted = yieldRules
    .filter(
      (r) => r.active && (r.roomTypeId === null || r.roomTypeId === roomTypeId)
    )
    .sort((a, b) => a.priority - b.priority);
  return sorted.find((r) => occPct >= r.minOcc && occPct <= r.maxOcc) ?? null;
}

/**
 * Authoritative deterministic nightly pricing pipeline:
 * 1. overrideRate ?? basePrice
 * 2. Highest-priority matching yield rule
 * 3. Rate plan modifier (base | derived_pct | derived_fixed)
 * 4. Clamp to [minFloor, maxCeiling]
 */
export function calculateNightlyRate(params: {
  roomType: RoomTypeGuardrail;
  plan: RatePlan;
  dateStr: string;
  occPct: number;
  override?: CalendarOverride;
  yieldRules: YieldRule[];
}): NightlyRateCalculation {
  const { roomType, plan, dateStr, occPct, override, yieldRules } = params;
  const ov = override ?? {
    overrideRate: null,
    minLos: null,
    maxLos: null,
    cta: false,
    ctd: false,
    stopSell: false,
  };

  const startingRate =
    ov.overrideRate !== null && ov.overrideRate !== undefined
      ? ov.overrideRate
      : roomType.basePrice;

  const yieldRule = findMatchingYieldRule(yieldRules, roomType.id, occPct);
  const yieldAdjAmt = yieldRule
    ? Math.round(startingRate * (yieldRule.adjustmentPct / 100))
    : 0;
  const afterYield = startingRate + yieldAdjAmt;

  let planAdjAmt = 0;
  if (plan.pricingMode === "derived_pct") {
    planAdjAmt = Math.round(afterYield * (plan.adjustmentValue / 100));
  } else if (plan.pricingMode === "derived_fixed") {
    planAdjAmt = plan.adjustmentValue;
  }
  const preClamp = afterYield + planAdjAmt;

  let finalRate = preClamp;
  let clampStatus: "floor" | "ceiling" | null = null;
  if (finalRate < roomType.minFloor) {
    finalRate = roomType.minFloor;
    clampStatus = "floor";
  } else if (finalRate > roomType.maxCeiling) {
    finalRate = roomType.maxCeiling;
    clampStatus = "ceiling";
  }

  return {
    roomType,
    plan,
    dateStr,
    occPct,
    basePrice: roomType.basePrice,
    overrideRate: ov.overrideRate ?? null,
    startingRate,
    yieldRule,
    yieldAdjAmt,
    afterYield,
    planAdjAmt,
    preClamp,
    finalRate,
    clampStatus,
    restrictions: {
      minLos: ov.minLos ?? null,
      maxLos: ov.maxLos ?? null,
      cta: Boolean(ov.cta),
      ctd: Boolean(ov.ctd),
      stopSell: Boolean(ov.stopSell),
    },
  };
}

/**
 * Authoritative stay quote calculator enforcing restrictions, yield rules,
 * floor/ceiling guardrails, and promo code eligibility.
 */
export function calculateStayQuote(params: {
  roomType: RoomTypeGuardrail;
  plan: RatePlan;
  checkIn: string;
  checkOut: string;
  promoCodeStr?: string;
  dailyOccupancy: Record<string, number>;
  calendarOverrides: Record<string, CalendarOverride>;
  yieldRules: YieldRule[];
  promoCodes: PromoCode[];
}): StayQuoteResult {
  const {
    roomType,
    plan,
    checkIn,
    checkOut,
    promoCodeStr,
    dailyOccupancy,
    calendarOverrides,
    yieldRules,
    promoCodes,
  } = params;

  const nights: string[] = [];
  let cursor = checkIn;
  let guard = 0;
  while (cursor < checkOut && guard < 31) {
    nights.push(cursor);
    cursor = addDaysIso(cursor, 1);
    guard += 1;
  }

  if (nights.length === 0) {
    return {
      valid: false,
      errors: ["Check-out date must be after check-in date."],
      nightsCount: 0,
      breakdown: [],
      subtotal: 0,
      promoApplied: null,
      promoDiscount: 0,
      promoError: null,
      promoFloorClamped: false,
      netTotal: 0,
    };
  }

  const errors: string[] = [];
  const breakdown = nights.map((d) =>
    calculateNightlyRate({
      roomType,
      plan,
      dateStr: d,
      occPct: dailyOccupancy[d] ?? 65,
      override: calendarOverrides[`${roomType.id}_${d}`],
      yieldRules,
    })
  );

  breakdown.forEach((b, idx) => {
    if (b.restrictions.stopSell) {
      errors.push(`Stop-Sell active on ${b.dateStr} for ${b.roomType.name}.`);
    }
    if (idx === 0 && b.restrictions.cta) {
      errors.push(`Closed to Arrival (CTA) on check-in night ${b.dateStr}.`);
    }
    if (b.restrictions.minLos && nights.length < b.restrictions.minLos) {
      errors.push(
        `Minimum Length of Stay (MinLOS ${b.restrictions.minLos} nights) required for ${b.dateStr}.`
      );
    }
    if (b.restrictions.maxLos && nights.length > b.restrictions.maxLos) {
      errors.push(
        `Maximum Length of Stay (MaxLOS ${b.restrictions.maxLos} nights) exceeded for ${b.dateStr}.`
      );
    }
  });

  const checkoutOv = calendarOverrides[`${roomType.id}_${checkOut}`];
  if (checkoutOv?.ctd) {
    errors.push(`Closed to Departure (CTD) on check-out date ${checkOut}.`);
  }

  const subtotal = breakdown.reduce((s, b) => s + b.finalRate, 0);
  let promoApplied: PromoCode | null = null;
  let promoDiscount = 0;
  let promoError: string | null = null;

  if (promoCodeStr && promoCodeStr.trim()) {
    const codeUpper = promoCodeStr.trim().toUpperCase();
    const promo = promoCodes.find((p) => p.code.toUpperCase() === codeUpper);
    if (!promo || !promo.active) {
      promoError = `Promo code "${codeUpper}" is invalid or inactive.`;
    } else if (checkIn < promo.validFrom || checkIn > promo.validUntil) {
      promoError = `Promo "${codeUpper}" is only valid ${promo.validFrom} to ${promo.validUntil}.`;
    } else if (nights.length < promo.minNights) {
      promoError = `Promo "${codeUpper}" requires at least ${promo.minNights} night(s).`;
    } else if (promo.usedCount >= promo.maxRedemptions) {
      promoError = `Promo "${codeUpper}" has reached its redemption cap (${promo.maxRedemptions}).`;
    } else {
      promoApplied = promo;
      promoDiscount =
        promo.discountType === "pct"
          ? Math.round(subtotal * (promo.discountValue / 100))
          : Math.min(subtotal, promo.discountValue);
    }
  }

  const minStayFloor = roomType.minFloor * nights.length;
  let netTotal = subtotal - promoDiscount;
  let promoFloorClamped = false;
  if (netTotal < minStayFloor) {
    netTotal = minStayFloor;
    promoDiscount = Math.max(0, subtotal - netTotal);
    promoFloorClamped = true;
  }

  return {
    valid: errors.length === 0,
    errors,
    nightsCount: nights.length,
    breakdown,
    subtotal,
    promoApplied,
    promoDiscount,
    promoError,
    promoFloorClamped,
    netTotal,
  };
}

export function formatPhp(amount: number): string {
  return `₱${Math.round(amount).toLocaleString("en-PH")}`;
}
