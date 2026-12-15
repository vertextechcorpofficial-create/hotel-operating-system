export type AuditExceptionType =
  | "open_shift"
  | "no_show"
  | "overdue_departure"
  | "unsettled_folio";

export type AuditExceptionStatus = "open" | "resolved";

export type AuditResolutionAction =
  | "shift_closed"
  | "marked_no_show_with_fee"
  | "marked_no_show"
  | "extended_stay"
  | "checked_out"
  | "acknowledged";

export interface NightAuditConfig {
  currentBusinessDate: string;
  totalInventoryRooms: number;
  vatPct: number;
  serviceChargePct: number;
  noShowPenaltyFee: number;
  targetCutoff: string;
  autoEmailEnabled: boolean;
  flashRecipients: string;
}

export interface AuditExceptionRecord {
  id: number;
  code: string;
  businessDate: string;
  exceptionType: AuditExceptionType;
  referenceId: string;
  owner: string;
  detail: string;
  stayRecordId?: number | null;
  status: AuditExceptionStatus;
  resolutionAction: AuditResolutionAction | null;
  resolvedAt: string | null;
}

export interface InHouseStayItem {
  id: number;
  code: string;
  resItemId: number;
  roomNumber: string;
  roomType: string;
  guestName: string;
  ratePlan: string;
  guarantee: string;
  nightlyRate: number;
  nightsStayed: number;
  nightsRemaining: number;
  currentBalance: number;
  checkOutDate: string;
  status: "checked_in" | "checked_out";
}

export type LedgerEntryKind =
  | "room_charge"
  | "payment"
  | "incidental"
  | "no_show_fee"
  | "adjustment";

export interface AuditLedgerEntry {
  id: number;
  code: string;
  businessDate: string;
  nightAuditId: number | null;
  kind: LedgerEntryKind;
  reference: string;
  idempotencyKey: string | null;
  amount: number;
  status: "open" | "locked";
}

export interface NightAuditRunRecord {
  id: number;
  code: string;
  businessDate: string;
  auditor: string;
  completedAt: string;
  roomsPostedCount: number;
  roomRevenueTotal: number;
  taxTotal: number;
  incidentalTotal: number;
  paymentsTotal: number;
  occupancyPct: number;
  adr: number;
  revpar: number;
  mtdRoomRevenue: number;
  ytdRoomRevenue: number;
  paymentMix: {
    cash: number;
    card: number;
    paymongo: number;
  };
  variance: number;
}

export interface AuditActivityLog {
  id: string;
  time: string;
  actor: string;
  action: string;
  detail: string;
}

export interface PostingPreviewRow extends InHouseStayItem {
  roomAmt: number;
  taxAndSc: number;
  tonightTotal: number;
  projectedBalance: number;
  idempotencyKey: string;
  alreadyPosted: boolean;
}

export interface NightAuditPreview {
  businessDate: string;
  nextBusinessDate: string;
  rows: PostingPreviewRow[];
  roomsCount: number;
  roomRevenueTotal: number;
  taxTotal: number;
  incidentalTotal: number;
  paymentsTotal: number;
  openingLedger: number;
  todayCharges: number;
  closingLedger: number;
  variance: number;
}

export interface NightAuditSnapshot {
  config: NightAuditConfig;
  exceptions: AuditExceptionRecord[];
  openExceptionsCount: number;
  preview: NightAuditPreview;
  ledgerEntries: AuditLedgerEntry[];
  runs: NightAuditRunRecord[];
  activityLogs: AuditActivityLog[];
}
