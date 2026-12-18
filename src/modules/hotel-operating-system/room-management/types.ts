export type RoomOperationalDisplay =
  | "Ready"
  | "Occupied"
  | "Turnaround"
  | "Out of Order";

export type RoomPowerStatus =
  | "POWER_ON"
  | "POWER_OFF"
  | "GRACE_DELAY"
  | "ECO_SETBACK"
  | "REMOTE_OVERRIDE"
  | "DEVICE_OFFLINE";

export type RfidCardStatus = "active" | "revoked" | "lost" | "expired";

/** Why a card was cancelled. Matches revoked_reason in the module specification. */
export type RfidRevokeReason =
  | "manual"
  | "checkout"
  | "room_transfer"
  | "expired"
  | "lost_card";

/** Reasons staff must pick before a remote power override. */
export type PowerOverrideReason =
  | "pre_arrival_cool"
  | "emergency"
  | "maintenance_test"
  | "guest_request";

/** Answer the room controller gives back after a card operation. */
export interface RfidActionResult {
  ok: boolean;
  message: string;
}

export interface RoomStaySummary {
  guestName: string;
  reservationId: string;
  numericReservationId?: number | null;
  checkOutAt: number;
}

export interface RoomOpsRecord {
  id: number;
  roomNumber: string;
  floor: number;
  roomType: string;
  operationalStatusId: number;
  housekeepingStatusId: number;
  cleanStatus: "Clean" | "Dirty";
  isOoo: boolean;
  oooReason: string | null;
  oooUntil: string | null;
  powerStatus: RoomPowerStatus;
  online: boolean;
  keyGeneration: number;
  insertedCardId: string | null;
  cutoffAt: number | null;
  lastPowerEventAt: number | null;
  stay: RoomStaySummary | null;
}

export interface RfidCardRecord {
  id: string;
  roomId: number;
  roomNumber: string;
  reservationId: string;
  cardType: "Guest" | "Housekeeping" | "Maintenance";
  keyGeneration: number;
  validUntil: number;
  status: RfidCardStatus;
  issuedAt: number;
  /** Filled when the card is revoked or reported lost. Kept forever for audit. */
  revokedReason?: RfidRevokeReason | null;
  revokedAt?: number | null;
  revokedBy?: string | null;
}

export interface RoomOpsAuditEntry {
  id: string;
  time: number;
  roomId: number;
  roomNumber: string;
  event: string;
  details: string;
  actor: string;
}

export interface RoomOpsWorkspace {
  rooms: RoomOpsRecord[];
  cards: RfidCardRecord[];
  logs: RoomOpsAuditEntry[];
  meta: {
    syncedAt: number;
    directusRoomsMode: "live" | "fallback";
    directusHardwareMode: "live" | "fallback";
  };
}
