export type PricingRole = "revenue_mgr" | "sales_mktg" | "front_desk";

export interface RoomTypeGuardrail {
  id: number;
  code: string;
  name: string;
  inventory: number;
  basePrice: number;
  minFloor: number;
  maxCeiling: number;
}

export type RatePlanPricingMode = "base" | "derived_pct" | "derived_fixed";
export type RatePlanVisibility = "public" | "front_desk_only" | "corporate";

export interface RatePlan {
  id: number;
  code: string;
  name: string;
  pricingMode: RatePlanPricingMode;
  adjustmentValue: number;
  isRefundable: boolean;
  visibility: RatePlanVisibility;
  active: boolean;
}

export interface YieldRule {
  id: number;
  name: string;
  roomTypeId: number | null;
  minOcc: number;
  maxOcc: number;
  adjustmentPct: number;
  priority: number;
  active: boolean;
}

export type PromoDiscountType = "pct" | "fixed";

export interface PromoCode {
  id: number;
  code: string;
  discountType: PromoDiscountType;
  discountValue: number;
  validFrom: string;
  validUntil: string;
  minNights: number;
  maxRedemptions: number;
  usedCount: number;
  active: boolean;
}

export interface CalendarOverride {
  overrideRate: number | null;
  minLos: number | null;
  maxLos: number | null;
  cta: boolean;
  ctd: boolean;
  stopSell: boolean;
}

export interface NightlyRateCalculation {
  roomType: RoomTypeGuardrail;
  plan: RatePlan;
  dateStr: string;
  occPct: number;
  basePrice: number;
  overrideRate: number | null;
  startingRate: number;
  yieldRule: YieldRule | null;
  yieldAdjAmt: number;
  afterYield: number;
  planAdjAmt: number;
  preClamp: number;
  finalRate: number;
  clampStatus: "floor" | "ceiling" | null;
  restrictions: {
    minLos: number | null;
    maxLos: number | null;
    cta: boolean;
    ctd: boolean;
    stopSell: boolean;
  };
}

export interface StayQuoteResult {
  valid: boolean;
  errors: string[];
  nightsCount: number;
  breakdown: NightlyRateCalculation[];
  subtotal: number;
  promoApplied: PromoCode | null;
  promoDiscount: number;
  promoError: string | null;
  promoFloorClamped: boolean;
  netTotal: number;
}

export interface OtaParityRow {
  roomTypeId: number;
  bookingRate: number;
  agodaRate: number;
}

export interface PricingAuditEntry {
  id: string;
  time: string;
  actor: string;
  action: string;
  detail: string;
}

export interface RateRevenueSnapshot {
  currentUserRole: PricingRole;
  canEditPricingRules: boolean;
  canEditPromos: boolean;
  baseStartDate: string;
  roomTypes: RoomTypeGuardrail[];
  ratePlans: RatePlan[];
  yieldRules: YieldRule[];
  promoCodes: PromoCode[];
  dailyOccupancy: Record<string, number>;
  calendarOverrides: Record<string, CalendarOverride>;
  otaParity: OtaParityRow[];
  auditLogs: PricingAuditEntry[];
}
