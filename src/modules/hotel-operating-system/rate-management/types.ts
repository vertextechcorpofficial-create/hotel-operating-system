export type RateRole =
  | "Revenue/Hotel Manager"
  | "Front Desk Agent"
  | "Public Guest";

export type RateRuleCategory =
  | "Holiday Override"
  | "Seasonal Rule"
  | "Weekend Rule";

export type RateAdjustmentType = "multiplier" | "fixed";

export type RuleLifecycleStatus =
  | "Draft"
  | "Scheduled"
  | "Active"
  | "Expired"
  | "Deactivated";

export type PromoDiscountType = "percent" | "flat";

export interface RoomTypeRate {
  code: string;
  name: string;
  basePrice: number;
}

export interface RateRule {
  id: string;
  name: string;
  category: RateRuleCategory;
  priority: 1 | 2 | 3;
  adjType: RateAdjustmentType;
  adjValue: number;
  roomTypes: string[];
  startDate: string;
  endDate: string;
  daysOfWeek: number[];
  status: RuleLifecycleStatus;
}

export interface PromoCode {
  id: string;
  code: string;
  description: string;
  discType: PromoDiscountType;
  discValue: number;
  validFrom: string;
  validUntil: string;
  roomTypes: string[];
  minNights: number;
  minSpend: number;
  usedCount: number;
  totalCap: number;
  status: RuleLifecycleStatus;
}

export interface LockedReservationQuote {
  id: string;
  channel: string;
  roomCode: string;
  dates: string;
  promo: string;
  total: string;
}

export interface RateAuditEntry {
  id: string;
  ts: string;
  actor: string;
  role: string;
  entity: string;
  change: string;
  reason: string;
}

export interface RateWorkspaceState {
  roomTypes: RoomTypeRate[];
  rateRules: RateRule[];
  promoCodes: PromoCode[];
  lockedReservations: LockedReservationQuote[];
  auditLogs: RateAuditEntry[];
  lastChannelSync: string;
  source: "directus" | "fallback";
}
