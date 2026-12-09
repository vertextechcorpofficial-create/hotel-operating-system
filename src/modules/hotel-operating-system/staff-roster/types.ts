export type RosterRole = "Manager" | "Staff" | "HR";

export type RosterDepartment =
  | "Front Desk"
  | "Housekeeping"
  | "Security"
  | "Maintenance"
  | "Spa & Concierge";

export type ShiftTemplate = "Morning" | "Swing" | "Graveyard";

export type RosterWeekStatus = "Draft" | "Published" | "Completed";

export type AttendanceStatus =
  | "Clocked In"
  | "Clocked Out"
  | "Flagged Exception";

export type RequestType = "Shift Swap" | "Leave";

export type RequestStatus =
  | "Submitted"
  | "Peer Accepted"
  | "Approved"
  | "Rejected";

export interface ForecastDay {
  key: string;
  label: string;
  dateShort: string;
  occupancy: number;
  recStaff: number;
  isToday?: boolean;
}

export interface StaffMember {
  id: string;
  name: string;
  dept: RosterDepartment;
  roleTitle: string;
  active: boolean;
}

export type ScheduleMatrix = Record<string, Record<string, ShiftTemplate | "">>;

export interface AttendanceLog {
  id: string;
  empId: string;
  shiftDate: string;
  shiftType: ShiftTemplate;
  clockIn: string;
  clockOut: string;
  status: AttendanceStatus;
  flag: string;
  overnightAttr: boolean;
}

export interface LeaveSwapRequest {
  id: string;
  type: RequestType;
  empId: string;
  peerId: string | null;
  dateKey: string;
  notes: string;
  status: RequestStatus;
}

export interface RosterAuditEntry {
  id: string;
  ts: string;
  actor: string;
  action: string;
  detail: string;
}

export interface RosterWorkspaceState {
  weekLabel: string;
  rosterStatus: RosterWeekStatus;
  days: ForecastDay[];
  staffList: StaffMember[];
  staffSchedules: ScheduleMatrix;
  attendanceLogs: AttendanceLog[];
  leaveSwapRequests: LeaveSwapRequest[];
  auditTrail: RosterAuditEntry[];
  source: "directus" | "fallback";
}
