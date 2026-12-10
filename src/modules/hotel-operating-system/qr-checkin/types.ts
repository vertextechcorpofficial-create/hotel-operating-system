export type ExpressStep =
  | "QR Issued"
  | "Scanned at Desk"
  | "ID Verified"
  | "Checked In"
  | "Expired";

export type QrReservationStatus =
  | "Confirmed/Arriving"
  | "Checked In"
  | "Checked Out";

export type PortalRequestStatus =
  | "Submitted"
  | "Routed to Department"
  | "In Progress"
  | "Resolved";

export type PortalDepartment = "Housekeeping" | "Maintenance";

export type RoomReadinessStatus = "Inspected / Clean" | "Dirty" | "Occupied";

export interface FolioLineItem {
  date: string;
  item: string;
  cat: "Room" | "Tax" | "POS" | "Amenity" | "Payment";
  amount: number;
}

export interface QrRoomInventory {
  id?: number;
  number: string;
  type: string;
  status: RoomReadinessStatus;
  isUpgradeTarget?: boolean;
}

export interface QrReservationRecord {
  id: string;
  numericReservationId?: number | null;
  directusTokenId?: number | null;
  guestName: string;
  lastName: string;
  email: string;
  roomType: string;
  assignedRoom: string | null;
  checkIn: string;
  checkOut: string;
  status: QrReservationStatus;
  isEarlyArrival?: boolean;
  expressStep: ExpressStep;
  qrToken: string;
  pin: string;
  earlyQueued: boolean;
  folio: FolioLineItem[];
}

export interface PortalDispatchTicket {
  id: string;
  directusId?: number | null;
  reservationId: string;
  room: string;
  guestName: string;
  dept: PortalDepartment;
  category: string;
  urgency: "Standard" | "High";
  notes: string;
  status: PortalRequestStatus;
  time: string;
}

export interface QrAuditLogEntry {
  id: string;
  ts: string;
  actor: string;
  type: string;
  details: string;
}

export interface QrWorkspaceState {
  reservations: QrReservationRecord[];
  roomsInventory: QrRoomInventory[];
  dispatchTickets: PortalDispatchTicket[];
  auditLogs: QrAuditLogEntry[];
  meta: {
    businessDate: string;
    directusMode: "live" | "fallback";
    smtpConfigured: boolean;
  };
}
