import { cookies } from "next/headers";
import { COOKIE_NAME, decodeJwtPayload } from "@/lib/auth-utils";
import type {
  CalendarOverride,
  OtaParityRow,
  PricingAuditEntry,
  PricingRole,
  PromoCode,
  RatePlan,
  RateRevenueSnapshot,
  RoomTypeGuardrail,
  YieldRule,
} from "../types";
import {
  addDaysIso,
  calculateNightlyRate,
  canRoleEditPricingRules,
  canRoleEditPromos,
  formatShortDateParts,
  getDateWindow,
  resolvePricingRoleFromClaims,
} from "./rate-engine";
import { fetchUnifiedRateRecords } from "./rate-unified-sync";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL || process.env.API_BASE_URL || "";

export function getManilaBusinessDate(now: Date = new Date()): string {
  const manilaMs = now.getTime() + 8 * 60 * 60 * 1000;
  return new Date(manilaMs).toISOString().split("T")[0];
}

export function getManilaTimestampLabel(now: Date = new Date()): string {
  return now.toLocaleString("en-PH", {
    timeZone: "Asia/Manila",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

export async function getPricingAuthActor(): Promise<{
  authenticated: boolean;
  userId: number | null;
  actorName: string;
  role: PricingRole;
}> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) {
    return {
      authenticated: false,
      userId: null,
      actorName: "Unauthenticated",
      role: "front_desk",
    };
  }
  const payload = decodeJwtPayload(token);
  if (!payload) {
    return {
      authenticated: false,
      userId: null,
      actorName: "Unauthenticated",
      role: "front_desk",
    };
  }
  if (typeof payload.exp === "number" && payload.exp * 1000 <= Date.now()) {
    return {
      authenticated: false,
      userId: null,
      actorName: "Expired Session",
      role: "front_desk",
    };
  }

  const rawSub = payload.sub;
  const userId =
    typeof rawSub === "number"
      ? rawSub
      : typeof rawSub === "string" && /^\d+$/.test(rawSub)
      ? parseInt(rawSub, 10)
      : null;

  const first =
    (typeof payload.Firstname === "string" && payload.Firstname) ||
    (typeof payload.first_name === "string" && payload.first_name) ||
    "";
  const last =
    (typeof payload.Lastname === "string" && payload.Lastname) ||
    (typeof payload.last_name === "string" && payload.last_name) ||
    "";
  const actorName =
    [first, last].filter(Boolean).join(" ") ||
    (typeof payload.name === "string" && payload.name) ||
    (typeof payload.email === "string" && payload.email) ||
    "Revenue Operator";

  const rawRole =
    (typeof payload.role === "string" && payload.role) ||
    (typeof payload.Role === "string" && payload.Role) ||
    (typeof payload.department === "string" && payload.department) ||
    "";

  return {
    authenticated: true,
    userId,
    actorName,
    role: resolvePricingRoleFromClaims(rawRole),
  };
}

export function getDirectusHeaders(): Record<string, string> {
  const staticToken = process.env.DIRECTUS_STATIC_TOKEN;
  return {
    "Content-Type": "application/json",
    ...(staticToken ? { Authorization: `Bearer ${staticToken}` } : {}),
  };
}

interface RateMemoryStore {
  baseStartDate: string;
  guardrailOverlay: Record<
    number,
    { basePrice?: number; minFloor: number; maxCeiling: number }
  >;
  fallbackRoomTypes: RoomTypeGuardrail[];
  ratePlans: RatePlan[];
  yieldRules: YieldRule[];
  fallbackPromos: PromoCode[];
  promoUsageOverlay: Record<number, { usedCount?: number; active?: boolean }>;
  dailyOccupancy: Record<string, number>;
  calendarOverrides: Record<string, CalendarOverride>;
  otaParityOverlay: Record<number, { bookingRate: number; agodaRate: number }>;
  auditLogs: PricingAuditEntry[];
}

const globalForRates = globalThis as unknown as {
  __hosRateRevenueStore?: RateMemoryStore;
};

function buildInitialStore(): RateMemoryStore {
  const baseStartDate = getManilaBusinessDate();
  const dates = getDateWindow(baseStartDate, 30);
  const dailyOccupancy: Record<string, number> = {};

  dates.forEach((d, idx) => {
    const info = formatShortDateParts(d);
    const isWeekend = info.dowNum === 5 || info.dowNum === 6;
    let occ = 58 + ((idx * 11) % 24);
    if (isWeekend) occ = Math.min(96, occ + 18);
    if (idx === 1 || idx === 2) occ = 28;
    if (idx === 9 || idx === 10) occ = 92;
    dailyOccupancy[d] = occ;
  });

  const d3 = addDaysIso(baseStartDate, 3);
  const d4 = addDaysIso(baseStartDate, 4);
  const d5 = addDaysIso(baseStartDate, 5);
  const d9 = addDaysIso(baseStartDate, 9);
  const d10 = addDaysIso(baseStartDate, 10);

  return {
    baseStartDate,
    guardrailOverlay: {},
    fallbackRoomTypes: [
      {
        id: 1,
        code: "DLX-OCN",
        name: "Deluxe Ocean Room",
        inventory: 12,
        basePrice: 5500,
        minFloor: 4200,
        maxCeiling: 8800,
      },
      {
        id: 2,
        code: "LUX-STE",
        name: "Luxury Suite",
        inventory: 8,
        basePrice: 8900,
        minFloor: 7000,
        maxCeiling: 14500,
      },
      {
        id: 3,
        code: "PRV-VLA",
        name: "Private Pool Villa",
        inventory: 4,
        basePrice: 15500,
        minFloor: 12500,
        maxCeiling: 24000,
      },
    ],
    ratePlans: [
      {
        id: 1,
        code: "BAR",
        name: "Best Available Rate (Flexible)",
        pricingMode: "base",
        adjustmentValue: 0,
        isRefundable: true,
        visibility: "public",
        active: true,
      },
      {
        id: 2,
        code: "NR15",
        name: "Non-Refundable Advance (-15%)",
        pricingMode: "derived_pct",
        adjustmentValue: -15,
        isRefundable: false,
        visibility: "public",
        active: true,
      },
      {
        id: 3,
        code: "BB",
        name: "Bed & Breakfast Package",
        pricingMode: "derived_fixed",
        adjustmentValue: 800,
        isRefundable: true,
        visibility: "public",
        active: true,
      },
      {
        id: 4,
        code: "CORP",
        name: "Corporate Negotiated Rate",
        pricingMode: "derived_pct",
        adjustmentValue: -20,
        isRefundable: true,
        visibility: "corporate",
        active: true,
      },
    ],
    yieldRules: [
      {
        id: 1,
        name: "Peak Demand Surge (>85%)",
        roomTypeId: null,
        minOcc: 85,
        maxOcc: 100,
        adjustmentPct: 20,
        priority: 1,
        active: true,
      },
      {
        id: 2,
        name: "High Demand Tier (70–84%)",
        roomTypeId: null,
        minOcc: 70,
        maxOcc: 84,
        adjustmentPct: 12,
        priority: 2,
        active: true,
      },
      {
        id: 3,
        name: "Low-Occupancy Flash Boost (<35%)",
        roomTypeId: null,
        minOcc: 0,
        maxOcc: 34,
        adjustmentPct: -10,
        priority: 3,
        active: true,
      },
    ],
    fallbackPromos: [
      {
        id: 1,
        code: "HOLIDAY15",
        discountType: "pct",
        discountValue: 15,
        validFrom: baseStartDate,
        validUntil: addDaysIso(baseStartDate, 30),
        minNights: 2,
        maxRedemptions: 50,
        usedCount: 47,
        active: true,
      },
      {
        id: 2,
        code: "STAY2SAVE",
        discountType: "fixed",
        discountValue: 1200,
        validFrom: addDaysIso(baseStartDate, -5),
        validUntil: addDaysIso(baseStartDate, 60),
        minNights: 2,
        maxRedemptions: 100,
        usedCount: 34,
        active: true,
      },
      {
        id: 3,
        code: "DIRECT500",
        discountType: "fixed",
        discountValue: 500,
        validFrom: addDaysIso(baseStartDate, -10),
        validUntil: addDaysIso(baseStartDate, 90),
        minNights: 1,
        maxRedemptions: 200,
        usedCount: 82,
        active: true,
      },
    ],
    promoUsageOverlay: {},
    dailyOccupancy,
    calendarOverrides: {
      [`1_${d3}`]: {
        overrideRate: 6200,
        minLos: 2,
        maxLos: null,
        cta: false,
        ctd: false,
        stopSell: false,
      },
      [`1_${d4}`]: {
        overrideRate: 6500,
        minLos: 2,
        maxLos: null,
        cta: true,
        ctd: false,
        stopSell: false,
      },
      [`2_${d5}`]: {
        overrideRate: null,
        minLos: null,
        maxLos: null,
        cta: false,
        ctd: false,
        stopSell: true,
      },
      [`3_${d9}`]: {
        overrideRate: 19500,
        minLos: 2,
        maxLos: null,
        cta: false,
        ctd: false,
        stopSell: false,
      },
      [`3_${d10}`]: {
        overrideRate: 19500,
        minLos: 2,
        maxLos: null,
        cta: true,
        ctd: false,
        stopSell: false,
      },
    },
    otaParityOverlay: {},
    auditLogs: [
      {
        id: "aud-1",
        time: "Today, 09:40",
        actor: "Revenue Manager",
        action: "Bulk Peak Override",
        detail: "Applied MinLOS 2 and seasonal uplift on peak weekend dates.",
      },
      {
        id: "aud-2",
        time: "Today, 08:15",
        actor: "System Yield Engine",
        action: "Occupancy Band Triggered",
        detail: "Peak dates crossed 85% occupancy (+20% Peak Demand Surge).",
      },
    ],
  };
}

export function getRateStore(): RateMemoryStore {
  if (!globalForRates.__hosRateRevenueStore) {
    globalForRates.__hosRateRevenueStore = buildInitialStore();
  }
  return globalForRates.__hosRateRevenueStore;
}

export async function fetchMergedRoomTypes(): Promise<RoomTypeGuardrail[]> {
  const store = getRateStore();
  if (!API_BASE_URL) return store.fallbackRoomTypes;

  try {
    const res = await fetch(
      `${API_BASE_URL.replace(/\/$/, "")}/items/room_types_hos?limit=50`,
      { headers: getDirectusHeaders(), cache: "no-store" }
    );
    if (!res.ok) return store.fallbackRoomTypes;
    const json = (await res.json()) as {
      data?: Array<Record<string, unknown>>;
    };
    const rows = json.data ?? [];
    if (rows.length === 0) return store.fallbackRoomTypes;

    return rows.map((row, idx) => {
      const id = Number(row.id);
      const rawBase = Number(row.base_price ?? row.rate ?? 5500);
      const baseFromDb =
        Number.isFinite(rawBase) && rawBase > 0 ? rawBase : 5500;
      const overlay = store.guardrailOverlay[id];
      const basePrice = overlay?.basePrice ?? baseFromDb;
      const defaultFloor = Math.round(basePrice * 0.75);
      const defaultCeiling = Math.round(basePrice * 1.65);

      return {
        id,
        code: String(row.code ?? `RM-${idx + 1}`).toUpperCase(),
        name: String(row.name ?? row.room_type_name ?? `Room Type #${id}`),
        inventory: Number(row.total_rooms ?? row.inventory ?? 10) || 10,
        basePrice,
        minFloor:
          overlay?.minFloor ??
          (Number(row.min_floor_price) > 0
            ? Number(row.min_floor_price)
            : defaultFloor),
        maxCeiling:
          overlay?.maxCeiling ??
          (Number(row.max_ceiling_price) > 0
            ? Number(row.max_ceiling_price)
            : defaultCeiling),
      };
    });
  } catch {
    return store.fallbackRoomTypes;
  }
}

export async function fetchMergedPromoCodes(): Promise<PromoCode[]> {
  const store = getRateStore();
  if (!API_BASE_URL) return store.fallbackPromos;

  try {
    const res = await fetch(
      `${API_BASE_URL.replace(/\/$/, "")}/items/promo_codes_hos?limit=50`,
      { headers: getDirectusHeaders(), cache: "no-store" }
    );
    if (!res.ok) return store.fallbackPromos;
    const json = (await res.json()) as {
      data?: Array<Record<string, unknown>>;
    };
    const rows = json.data ?? [];
    if (rows.length === 0) return store.fallbackPromos;

    const livePromos: PromoCode[] = rows.map((r) => {
      const id = Number(r.id);
      const overlay = store.promoUsageOverlay[id];
      return {
        id,
        code: String(r.code ?? `PROMO${id}`).toUpperCase(),
        discountType:
          String(r.discount_type ?? "pct") === "fixed" ? "fixed" : "pct",
        discountValue: Number(r.discount_value ?? 10) || 10,
        validFrom: String(r.valid_from ?? store.baseStartDate).slice(0, 10),
        validUntil: String(
          r.valid_until ?? addDaysIso(store.baseStartDate, 60)
        ).slice(0, 10),
        minNights: Number(r.min_nights ?? 1) || 1,
        maxRedemptions: Number(r.max_redemptions ?? 100) || 100,
        usedCount: overlay?.usedCount ?? (Number(r.used_count ?? 0) || 0),
        active:
          overlay?.active !== undefined
            ? overlay.active
            : r.active !== false,
      };
    });

    const merged = [...livePromos];
    for (const fb of store.fallbackPromos) {
      if (!merged.some((p) => p.code === fb.code)) {
        merged.push(fb);
      }
    }
    return merged;
  } catch {
    return store.fallbackPromos;
  }
}

export async function buildRateRevenueSnapshot(
  role: PricingRole
): Promise<RateRevenueSnapshot> {
  const store = getRateStore();
  const unified = await fetchUnifiedRateRecords();

  if (unified.ok) {
    for (const [rtId, g] of Object.entries(unified.guardrails)) {
      store.guardrailOverlay[Number(rtId)] = g;
    }
    for (const plan of unified.ratePlans) {
      const idx = store.ratePlans.findIndex((p) => p.code === plan.code);
      if (idx >= 0) store.ratePlans[idx] = plan;
      else store.ratePlans.push(plan);
    }
    for (const yr of unified.yieldRules) {
      const idx = store.yieldRules.findIndex((r) => r.name === yr.name);
      if (idx >= 0) store.yieldRules[idx] = yr;
      else store.yieldRules.push(yr);
    }
    for (const promo of unified.promoCodes) {
      const idx = store.fallbackPromos.findIndex((p) => p.code === promo.code);
      if (idx >= 0) store.fallbackPromos[idx] = promo;
      else store.fallbackPromos.unshift(promo);
    }
    Object.assign(store.calendarOverrides, unified.calendarOverrides);
  }

  const [roomTypes, promoCodes] = await Promise.all([
    fetchMergedRoomTypes(),
    fetchMergedPromoCodes(),
  ]);

  const barPlan = store.ratePlans[0];
  const otaParity: OtaParityRow[] = roomTypes.map((rt, idx) => {
    const existing = store.otaParityOverlay[rt.id];
    if (existing) {
      return { roomTypeId: rt.id, ...existing };
    }
    const directBar = calculateNightlyRate({
      roomType: rt,
      plan: barPlan,
      dateStr: store.baseStartDate,
      occPct: store.dailyOccupancy[store.baseStartDate] ?? 65,
      override: store.calendarOverrides[`${rt.id}_${store.baseStartDate}`],
      yieldRules: store.yieldRules,
    }).finalRate;

    // Seed 1 realistic OTA parity drift on the first room type so the monitor highlights it
    return {
      roomTypeId: rt.id,
      bookingRate: directBar,
      agodaRate: idx === 0 ? Math.max(rt.minFloor, directBar - 350) : directBar,
    };
  });

  return {
    currentUserRole: role,
    canEditPricingRules: canRoleEditPricingRules(role),
    canEditPromos: canRoleEditPromos(role),
    baseStartDate: store.baseStartDate,
    roomTypes,
    ratePlans: store.ratePlans,
    yieldRules: store.yieldRules,
    promoCodes,
    dailyOccupancy: store.dailyOccupancy,
    calendarOverrides: store.calendarOverrides,
    otaParity,
    auditLogs: store.auditLogs,
  };
}
