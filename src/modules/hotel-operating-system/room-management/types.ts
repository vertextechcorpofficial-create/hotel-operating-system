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
