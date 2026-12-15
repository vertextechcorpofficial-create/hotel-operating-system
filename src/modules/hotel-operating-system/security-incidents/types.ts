export type SecurityRole =
  | "duty_manager"
  | "security_officer"
  | "front_desk"
  | "gm";

export type VisitorType = "guest_visitor" | "contractor" | "vendor_delivery";
export type VisitorPassStatus = "checked_in" | "overdue" | "checked_out";
export type VisitorIdType =
  | "Passport"
  | "Driver's License"
  | "National ID"
  | "Company ID"
  | "UMID / SSS";

export interface VisitorPass {
  id: number;
  passCode: string;
  visitorName: string;
  visitorType: VisitorType;
  idType: VisitorIdType;
  idLast4: string;
  visitingRoomId: number | null;
  visitingRoomNumber: string | null;
  hostName: string;
  purpose: string;
  expectedOutAt: string; // ISO string or YYYY-MM-DD HH:mm
  status: VisitorPassStatus;
  issuedBy: string;
  checkedInAt: string;
  checkedOutAt: string | null;
}

export interface WatchlistGuest {
  id: number;
  fullName: string;
  email: string;
  phone: string;
  doNotRent: boolean;
  securityNote: string | null; // Stripped for non-authorized roles
  securityNoteRedacted?: boolean;
  flaggedAt: string | null;
  flaggedBy: string | null;
  lastRoomNumber: string | null;
}

export type IncidentCategory =
  | "Medical"
  | "Noise/Disturbance"
  | "Property Damage"
  | "Theft/Loss"
  | "Fire/Safety"
  | "Access Breach";

export type IncidentSeverity = "critical" | "major" | "minor";
export type IncidentStatus =
  | "reported"
  | "investigating"
  | "action_taken"
  | "closed";

export interface IncidentTimelineEntry {
  id: string;
  timestamp: string;
  actor: string;
  type: "system" | "statement" | "addendum" | "folio" | "ticket" | "closure";
  message: string;
}

export interface SecurityIncident {
  id: number;
  incidentCode: string;
  category: IncidentCategory;
  severity: IncidentSeverity;
  title: string;
  description: string;
  location: string;
  roomId: number | null;
  roomNumber: string | null;
  reservationId: number | null;
  isConfidential: boolean;
  damageAmount: number | null;
  damagePosted: boolean;
  status: IncidentStatus;
  reportedBy: string;
  reviewedBy: string | null;
  resolutionNotes: string | null;
  occurredAt: string;
  closedAt: string | null;
  linkedMaintenanceId: string | null;
  linkedGuestRelationsId: string | null;
  timeline: IncidentTimelineEntry[];
}

export type PatrolScanStatus = "clear" | "issue_found";

export interface PatrolCheckpoint {
  id: string;
  name: string;
  zone: string;
  lastScannedAt: string | null;
  lastStatus: PatrolScanStatus | null;
  lastOfficer: string | null;
  lastNotes: string | null;
  linkedIncidentCode: string | null;
}

export interface PatrolLogEntry {
  id: number;
  checkpointId: string;
  checkpointName: string;
  patrolOfficerName: string;
  status: PatrolScanStatus;
  notes: string;
  linkedIncidentId: number | null;
  linkedIncidentCode: string | null;
  scannedAt: string;
}

export interface RoomOption {
  id: number;
  roomNumber: string;
  roomType: string;
}

export interface ReservationOption {
  id: number;
  guestName: string;
  roomId: number | null;
  roomNumber: string | null;
  status: string;
}

export interface SecurityModuleSnapshot {
  currentUserRole: SecurityRole;
  canViewConfidential: boolean;
  canManageWatchlistAndClose: boolean;
  visitorPasses: VisitorPass[];
  watchlistGuests: WatchlistGuest[];
  incidents: SecurityIncident[];
  checkpoints: PatrolCheckpoint[];
  patrolLogs: PatrolLogEntry[];
  rooms: RoomOption[];
  reservations: ReservationOption[];
  patrolCompliancePct: number;
  overdueVisitorCount: number;
  criticalOpenCount: number;
}
