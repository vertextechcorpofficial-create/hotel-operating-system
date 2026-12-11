import type { PromoCode, RateRule, RoomTypeRate } from "../types";

export const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
export const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6] as const;

export function formatPeso(v: number): string {
  return (
    "₱" +
    Number(v).toLocaleString("en-PH", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  );
}

export function formatPesoShort(v: number): string {
  return "₱" + Math.round(Number(v)).toLocaleString("en-PH");
}

export function parseDateUTC(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function addDaysISO(s: string, days: number): string {
  const dt = parseDateUTC(s);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export function formatShortDate(s: string): string {
  return parseDateUTC(s).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export interface NightlyRateComputation {
  finalRate: number;
  basePrice: number;
  winningRule: RateRule | null;
  matchingRules: RateRule[];
}

export function computeNightlyRate(
  roomCode: string,
  dateStr: string,
  roomTypes: RoomTypeRate[],
  rateRules: RateRule[]
): NightlyRateComputation {
  const room = roomTypes.find((r) => r.code === roomCode);
  if (!room) {
    return { finalRate: 0, basePrice: 0, winningRule: null, matchingRules: [] };
  }

  const dow = parseDateUTC(dateStr).getUTCDay();
  const matching = rateRules
    .filter(
      (r) =>
        r.status === "Active" &&
        r.roomTypes.includes(roomCode) &&
        dateStr >= r.startDate &&
        dateStr <= r.endDate &&
        r.daysOfWeek.includes(dow)
    )
    .sort((a, b) => a.priority - b.priority);

  if (matching.length === 0) {
    return {
      finalRate: room.basePrice,
      basePrice: room.basePrice,
      winningRule: null,
      matchingRules: [],
    };
  }

  const winner = matching[0];
  const finalRate =
    winner.adjType === "fixed"
      ? Math.max(0, winner.adjValue)
      : Math.max(0, Math.round(room.basePrice * winner.adjValue));

  return {
    finalRate,
    basePrice: room.basePrice,
    winningRule: winner,
    matchingRules: matching,
  };
}

export interface PromoValidationResult {
  valid: boolean;
  promo: PromoCode | null;
  discount: number;
  msg: string;
}

export function validatePromo(
  codeStr: string,
  roomCode: string,
  nights: number,
  subtotal: number,
  checkIn: string,
  promoCodes: PromoCode[]
): PromoValidationResult {
  const normalized = codeStr.trim().toUpperCase();
  if (!normalized) {
    return { valid: false, promo: null, discount: 0, msg: "" };
  }

  const p = promoCodes.find((x) => x.code === normalized);
  if (!p) {
    return {
      valid: false,
      promo: null,
      discount: 0,
      msg: `Code "${normalized}" not found.`,
    };
  }
  if (p.status === "Expired" || checkIn > p.validUntil) {
    return {
      valid: false,
      promo: p,
      discount: 0,
      msg: `Expired on ${p.validUntil}.`,
    };
  }
  if (p.status === "Scheduled" || checkIn < p.validFrom) {
    return {
      valid: false,
      promo: p,
      discount: 0,
      msg: `Not active until ${p.validFrom}.`,
    };
  }
  if (p.status !== "Active") {
    return {
      valid: false,
      promo: p,
      discount: 0,
      msg: `Promo code is ${p.status}.`,
    };
  }
  if (!p.roomTypes.includes(roomCode)) {
    return {
      valid: false,
      promo: p,
      discount: 0,
      msg: "Ineligible room type selected.",
    };
  }
  if (nights < p.minNights) {
    return {
      valid: false,
      promo: p,
      discount: 0,
      msg: `Minimum stay of ${p.minNights} nights required (stay is ${nights}n).`,
    };
  }
  if (subtotal < p.minSpend) {
    return {
      valid: false,
      promo: p,
      discount: 0,
      msg: `Minimum spend of ${formatPesoShort(p.minSpend)} required.`,
    };
  }
  if (p.usedCount >= p.totalCap) {
    return {
      valid: false,
      promo: p,
      discount: 0,
      msg: `Usage cap reached (${p.usedCount}/${p.totalCap}).`,
    };
  }

  const rawDisc =
    p.discType === "percent"
      ? Math.round(subtotal * (Math.min(100, p.discValue) / 100))
      : p.discValue;
  const disc = Math.min(subtotal, Math.max(0, rawDisc));

  return {
    valid: true,
    promo: p,
    discount: disc,
    msg: `Valid! Applied ${p.code} (${p.totalCap - p.usedCount} redemptions remaining).`,
  };
}
