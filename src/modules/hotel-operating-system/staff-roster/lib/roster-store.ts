import { cookies } from "next/headers";
import type {
  AttendanceLog,
  AttendanceStatus,
  ForecastDay,
  LeaveSwapRequest,
  RequestStatus,
  RequestType,
  RosterAuditEntry,
  RosterDepartment,
  RosterWeekStatus,
  RosterWorkspaceState,
  ScheduleMatrix,
  ShiftTemplate,
  StaffMember,
} from "../types";

export const API_BASE_URL = (process.env.NEXT_PUBLIC_API_BASE_URL || "").replace(
  /\/+$/,
  ""
);
const COOKIE_NAME = "vos_access_token";

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const parts = token.split(".");
    if (parts.length < 2) return null;
    const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
    return JSON.parse(Buffer.from(padded, "base64").toString("utf8"));
  } catch {
    return null;
  }
}

export async function getAuthActor(): Promise<{
  authenticated: boolean;
  actor: string;
}> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) {
    return { authenticated: false, actor: "" };
  }
  const payload = decodeJwtPayload(token);
  if (!payload) {
    return { authenticated: false, actor: "" };
  }
  const exp = typeof payload.exp === "number" ? payload.exp : 0;
  if (exp > 0 && exp * 1000 <= Date.now()) {
    return { authenticated: false, actor: "" };
  }
  const name =
    [payload.first_name, payload.last_name].filter(Boolean).join(" ") ||
    (typeof payload.email === "string" ? payload.email : "") ||
    "HOS Staff";
  return { authenticated: true, actor: name };
}

export function getDirectusHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  const token = process.env.DIRECTUS_STATIC_TOKEN;
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

export function getManilaTimestamp(): string {
  return new Date().toLocaleTimeString("en-US", {
    timeZone: "Asia/Manila",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getManilaTodayKey(): string {
  return new Date(Date.now() + 8 * 3600_000).toISOString().split("T")[0];
}

export const TODAY_KEY = getManilaTodayKey();

const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
const MONTH_NAMES = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
] as const;
const DAY_OCCUPANCY = [72, 78, 84, 88, 95, 98, 82] as const;
const DAY_REC_STAFF = [6, 6, 7, 7, 8, 8, 7] as const;

function buildCurrentWeekDays(todayKey: string = getManilaTodayKey()): ForecastDay[] {
  const [y, m, d] = todayKey.split("-").map(Number);
  const todayUtc = new Date(Date.UTC(y, m - 1, d));
  const monOffset = (todayUtc.getUTCDay() + 6) % 7;
  const mondayMs = todayUtc.getTime() - monOffset * 86_400_000;

  return DAY_LABELS.map((label, idx) => {
    const dt = new Date(mondayMs + idx * 86_400_000);
    const key = dt.toISOString().split("T")[0];
    const dateShort = `${MONTH_NAMES[dt.getUTCMonth()]} ${dt.getUTCDate()}`;
    return {
      key,
      label,
      dateShort,
      occupancy: DAY_OCCUPANCY[idx],
      recStaff: DAY_REC_STAFF[idx],
      ...(key === todayKey ? { isToday: true } : {}),
    };
  });
}

const INITIAL_DAYS: ForecastDay[] = buildCurrentWeekDays();

const INITIAL_STAFF: StaffMember[] = [
  { id: "EMP-101", name: "Camille Bautista", dept: "Front Desk", roleTitle: "Lead Cashier", active: true },
  { id: "EMP-102", name: "Marco Villanueva", dept: "Front Desk", roleTitle: "Front Desk Agent", active: true },
  { id: "EMP-103", name: "Jessa Mendoza", dept: "Front Desk", roleTitle: "Night Auditor", active: true },
  { id: "EMP-104", name: "Rico Dela Cruz", dept: "Housekeeping", roleTitle: "Room Attendant", active: true },
  { id: "EMP-105", name: "Liza Aquino", dept: "Housekeeping", roleTitle: "Floor Supervisor", active: true },
  { id: "EMP-106", name: "Dante Soriano", dept: "Security", roleTitle: "Duty Officer", active: true },
  { id: "EMP-107", name: "Arnel Ramos", dept: "Maintenance", roleTitle: "HVAC Technician", active: true },
  { id: "EMP-108", name: "Maya Santos", dept: "Spa & Concierge", roleTitle: "Senior Therapist", active: true },
  { id: "EMP-109", name: "Kevin Tan", dept: "Front Desk", roleTitle: "Former Agent", active: false },
];

// Mon..Sun recurring shift templates per employee
const WEEKLY_SHIFT_PATTERNS: Record<string, Array<ShiftTemplate | "">> = {
  "EMP-101": ["Morning", "Morning", "Morning", "Morning", "Morning", "", "Morning"],
  "EMP-102": ["Swing", "Swing", "Swing", "Swing", "Swing", "Morning", "Swing"],
  "EMP-103": ["Graveyard", "Graveyard", "Graveyard", "Graveyard", "", "Graveyard", "Graveyard"],
  "EMP-104": ["Morning", "Morning", "Morning", "", "Morning", "Morning", "Morning"],
  "EMP-105": ["Morning", "Swing", "Swing", "Swing", "Swing", "Swing", ""],
  "EMP-106": ["Graveyard", "Graveyard", "Graveyard", "Graveyard", "Graveyard", "Graveyard", "Graveyard"],
  "EMP-107": ["Morning", "Morning", "Morning", "Morning", "Morning", "", ""],
  "EMP-108": ["Swing", "Swing", "Swing", "Swing", "Swing", "Swing", "Morning"],
  "EMP-109": ["Morning", "", "", "", "", "", ""],
};

function buildInitialSchedules(days: ForecastDay[]): ScheduleMatrix {
  const matrix: ScheduleMatrix = {};
  for (const [empId, pattern] of Object.entries(WEEKLY_SHIFT_PATTERNS)) {
    matrix[empId] = {};
    days.forEach((day, idx) => {
      matrix[empId][day.key] = pattern[idx] ?? "";
    });
  }
  return matrix;
}

const INITIAL_SCHEDULES: ScheduleMatrix = buildInitialSchedules(INITIAL_DAYS);

const INITIAL_ATTENDANCE: AttendanceLog[] = [
  {
    id: "ATT-501",
    empId: "EMP-101",
    shiftDate: "2026-12-09",
    shiftType: "Morning",
    clockIn: "05:56",
    clockOut: "",
    status: "Clocked In",
    flag: "",
    overnightAttr: false,
  },
  {
    id: "ATT-502",
    empId: "EMP-103",
    shiftDate: "2026-12-08",
    shiftType: "Graveyard",
    clockIn: "21:58",
    clockOut: "06:05 (+1d)",
    status: "Clocked Out",
    flag: "",
    overnightAttr: true,
  },
  {
    id: "ATT-503",
    empId: "EMP-104",
    shiftDate: "2026-12-09",
    shiftType: "Morning",
    clockIn: "06:24",
    clockOut: "",
    status: "Flagged Exception",
    flag: "Late Arrival (+24m)",
    overnightAttr: false,
  },
  {
    id: "ATT-504",
    empId: "EMP-106",
    shiftDate: "2026-12-08",
    shiftType: "Graveyard",
    clockIn: "22:02",
    clockOut: "",
    status: "Flagged Exception",
    flag: "Missed Clock-Out (>10h max)",
    overnightAttr: true,
  },
  {
    id: "ATT-505",
    empId: "EMP-109",
    shiftDate: "2026-12-07",
    shiftType: "Morning",
    clockIn: "06:00",
    clockOut: "14:02",
    status: "Clocked Out",
    flag: "",
    overnightAttr: false,
  },
];

const INITIAL_REQUESTS: LeaveSwapRequest[] = [
  {
    id: "REQ-301",
    type: "Shift Swap",
    empId: "EMP-102",
    peerId: "EMP-101",
    dateKey: "2026-12-10",
    notes: "Family medical appointment in afternoon; requesting Morning swap with Camille.",
    status: "Submitted",
  },
  {
    id: "REQ-302",
    type: "Leave",
    empId: "EMP-107",
    peerId: null,
    dateKey: "2026-12-11",
    notes: "Scheduled dental procedure (1-day Sick Leave).",
    status: "Submitted",
  },
];

const INITIAL_AUDIT: RosterAuditEntry[] = [
  {
    id: "AUD-1",
    ts: "Dec 9, 06:10 AM",
    actor: "System",
    action: "Auto-Flagged Missed Clock-Out",
    detail: "EMP-106 (Dante Soriano) exceeded 10h shift limit on Dec 8 Graveyard.",
  },
  {
    id: "AUD-2",
    ts: "Dec 8, 05:30 PM",
    actor: "HR / Admin",
    action: "Deactivated Employee",
    detail: "EMP-109 (Kevin Tan) deactivated; historical attendance & roster preserved.",
  },
];

interface RosterStoreInternal {
  weekLabel: string;
  rosterStatus: RosterWeekStatus;
  days: ForecastDay[];
  staffList: StaffMember[];
  staffSchedules: ScheduleMatrix;
  attendanceLogs: AttendanceLog[];
  leaveSwapRequests: LeaveSwapRequest[];
  auditTrail: RosterAuditEntry[];
}

const globalKey = "__hos_staff_roster_store__";

function getGlobalStore(): RosterStoreInternal {
  const g = globalThis as unknown as Record<string, RosterStoreInternal | undefined>;
  if (!g[globalKey]) {
    g[globalKey] = {
      weekLabel: "Week of Dec 7 – Dec 13, 2026",
      rosterStatus: "Draft",
      days: INITIAL_DAYS.map((d) => ({ ...d })),
      staffList: INITIAL_STAFF.map((s) => ({ ...s })),
      staffSchedules: JSON.parse(JSON.stringify(INITIAL_SCHEDULES)) as ScheduleMatrix,
      attendanceLogs: INITIAL_ATTENDANCE.map((a) => ({ ...a })),
      leaveSwapRequests: INITIAL_REQUESTS.map((r) => ({ ...r })),
      auditTrail: INITIAL_AUDIT.map((a) => ({ ...a })),
    };
  }
  return g[globalKey]!;
}

async function fetchDirectusItems<T>(
  collection: string,
  query = "?limit=-1"
): Promise<{ ok: boolean; data: T[] }> {
  if (!API_BASE_URL) return { ok: false, data: [] };
  try {
    const res = await fetch(`${API_BASE_URL}/items/${collection}${query}`, {
      headers: getDirectusHeaders(),
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return { ok: false, data: [] };
    const json = (await res.json()) as { data?: T[] };
    return { ok: true, data: Array.isArray(json.data) ? json.data : [] };
  } catch {
    return { ok: false, data: [] };
  }
}

async function postDirectusItem(
  collection: string,
  payload: Record<string, unknown>
): Promise<boolean> {
  if (!API_BASE_URL) return false;
  try {
    const res = await fetch(`${API_BASE_URL}/items/${collection}`, {
      method: "POST",
      headers: getDirectusHeaders(),
      body: JSON.stringify(payload),
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function patchDirectusByFilter(
  collection: string,
  filter: Record<string, unknown>,
  payload: Record<string, unknown>
): Promise<boolean> {
  if (!API_BASE_URL) return false;
  try {
    const query = encodeURIComponent(JSON.stringify(filter));
    const existing = await fetchDirectusItems<{ id: number | string }>(
      collection,
      `?filter=${query}&limit=1`
    );
    if (!existing.ok || existing.data.length === 0) return false;
    const rowId = existing.data[0].id;
    const res = await fetch(`${API_BASE_URL}/items/${collection}/${rowId}`, {
      method: "PATCH",
      headers: getDirectusHeaders(),
      body: JSON.stringify(payload),
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function seedDirectusIfEmpty(): Promise<void> {
  const store = getGlobalStore();
  for (const s of store.staffList) {
    await postDirectusItem("staff_profiles_hos", {
      emp_code: s.id,
      full_name: s.name,
      dept: s.dept,
      role_title: s.roleTitle,
      active: s.active ? 1 : 0,
    });
  }
  for (const [empCode, dayMap] of Object.entries(store.staffSchedules)) {
    for (const [shiftDate, shiftTemplate] of Object.entries(dayMap)) {
      if (!shiftTemplate) continue;
      await postDirectusItem("staff_schedules_hos", {
        emp_code: empCode,
        shift_date: shiftDate,
        shift_template: shiftTemplate,
        roster_status: store.rosterStatus,
      });
    }
  }
  for (const a of store.attendanceLogs) {
    await postDirectusItem("attendance_logs_hos", {
      log_code: a.id,
      emp_code: a.empId,
      shift_date: a.shiftDate,
      shift_type: a.shiftType,
      clock_in: a.clockIn,
      clock_out: a.clockOut || null,
      status: a.status,
      flag: a.flag || null,
      overnight_attr: a.overnightAttr ? 1 : 0,
    });
  }
  for (const r of store.leaveSwapRequests) {
    await postDirectusItem("leave_swap_requests_hos", {
      request_code: r.id,
      type: r.type,
      emp_code: r.empId,
      peer_code: r.peerId,
      date_key: r.dateKey,
      notes: r.notes,
      status: r.status,
    });
  }
  for (const aud of store.auditTrail) {
    await postDirectusItem("roster_audit_logs_hos", {
      actor: aud.actor,
      action: aud.action,
      detail: aud.detail,
    });
  }
}

export async function getRosterWorkspace(): Promise<RosterWorkspaceState> {
  const store = getGlobalStore();
  let source: "directus" | "fallback" = "fallback";

  const profilesRes = await fetchDirectusItems<{
    emp_code: string;
    full_name: string;
    dept: RosterDepartment;
    role_title: string;
    active: number | boolean;
  }>("staff_profiles_hos");

  if (profilesRes.ok) {
    source = "directus";
    if (profilesRes.data.length === 0) {
      await seedDirectusIfEmpty();
    } else {
      store.staffList = profilesRes.data.map((r) => ({
        id: r.emp_code,
        name: r.full_name,
        dept: r.dept,
        roleTitle: r.role_title,
        active: Boolean(r.active),
      }));

      const schedulesRes = await fetchDirectusItems<{
        emp_code: string;
        shift_date: string;
        shift_template: ShiftTemplate | null;
        roster_status: RosterWeekStatus;
      }>("staff_schedules_hos");
      if (schedulesRes.ok && schedulesRes.data.length > 0) {
        const nextMatrix: ScheduleMatrix = {};
        for (const s of store.staffList) nextMatrix[s.id] = {};
        let latestStatus: RosterWeekStatus = "Draft";
        for (const row of schedulesRes.data) {
          const dateKey = String(row.shift_date).slice(0, 10);
          if (!nextMatrix[row.emp_code]) nextMatrix[row.emp_code] = {};
          nextMatrix[row.emp_code][dateKey] = row.shift_template || "";
          if (row.roster_status) latestStatus = row.roster_status;
        }
        store.staffSchedules = nextMatrix;
        store.rosterStatus = latestStatus;
      }

      const attRes = await fetchDirectusItems<{
        log_code: string;
        emp_code: string;
        shift_date: string;
        shift_type: ShiftTemplate;
        clock_in: string;
        clock_out: string | null;
        status: AttendanceStatus;
        flag: string | null;
        overnight_attr: number | boolean;
      }>("attendance_logs_hos", "?sort=-id&limit=100");
      if (attRes.ok && attRes.data.length > 0) {
        store.attendanceLogs = attRes.data.map((a) => ({
          id: a.log_code,
          empId: a.emp_code,
          shiftDate: String(a.shift_date).slice(0, 10),
          shiftType: a.shift_type,
          clockIn: a.clock_in,
          clockOut: a.clock_out || "",
          status: a.status,
          flag: a.flag || "",
          overnightAttr: Boolean(a.overnight_attr),
        }));
      }

      const reqRes = await fetchDirectusItems<{
        request_code: string;
        type: RequestType;
        emp_code: string;
        peer_code: string | null;
        date_key: string;
        notes: string;
        status: RequestStatus;
      }>("leave_swap_requests_hos", "?sort=-id&limit=100");
      if (reqRes.ok && reqRes.data.length > 0) {
        store.leaveSwapRequests = reqRes.data.map((r) => ({
          id: r.request_code,
          type: r.type,
          empId: r.emp_code,
          peerId: r.peer_code,
          dateKey: String(r.date_key).slice(0, 10),
          notes: r.notes,
          status: r.status,
        }));
      }

      const audRes = await fetchDirectusItems<{
        id: number;
        actor: string;
        action: string;
        detail: string;
        created_at?: string;
      }>("roster_audit_logs_hos", "?sort=-id&limit=50");
      if (audRes.ok && audRes.data.length > 0) {
        store.auditTrail = audRes.data.map((aud) => ({
          id: `AUD-${aud.id}`,
          ts: aud.created_at
            ? new Date(aud.created_at).toLocaleTimeString("en-US", {
                timeZone: "Asia/Manila",
                month: "short",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })
            : "Recent",
          actor: aud.actor,
          action: aud.action,
          detail: aud.detail,
        }));
      }
    }
  }

  // Live 7-day occupancy overlay from rooms_hos + reservations_hos
  const [roomsRes, resvRes] = await Promise.all([
    fetchDirectusItems<{ id: number }>("rooms_hos", "?fields=id&limit=-1"),
    fetchDirectusItems<{
      check_in?: string;
      check_out?: string;
      status?: string;
    }>(
      "reservations_hos",
      "?fields=check_in,check_out,status&filter[status][_neq]=cancelled&limit=-1"
    ),
  ]);

  if (roomsRes.ok && roomsRes.data.length > 0 && resvRes.ok) {
    const totalRooms = roomsRes.data.length;
    store.days = store.days.map((day) => {
      const occupied = resvRes.data.filter((r) => {
        if (!r.check_in || !r.check_out) return false;
        const ci = String(r.check_in).slice(0, 10);
        const co = String(r.check_out).slice(0, 10);
        return day.key >= ci && day.key < co;
      }).length;
      if (occupied > 0) {
        const occPct = Math.min(100, Math.round((occupied / totalRooms) * 100));
        const recStaff = Math.max(5, Math.min(9, Math.ceil((occPct / 100) * 8)));
        return { ...day, occupancy: occPct, recStaff };
      }
      return day;
    });
  }

  return {
    weekLabel: store.weekLabel,
    rosterStatus: store.rosterStatus,
    days: store.days,
    staffList: store.staffList,
    staffSchedules: store.staffSchedules,
    attendanceLogs: store.attendanceLogs,
    leaveSwapRequests: store.leaveSwapRequests,
    auditTrail: store.auditTrail,
    source,
  };
}

/**
 * Shared read-only helpers for sister modules (Shift Ledger, Amenity Scheduling, Transport Dispatch).
 */
export async function getClockedInCashiersSummary(): Promise<{
  rosterStatus: RosterWeekStatus;
  clockedInCashiers: Array<{ id: string; name: string; shift: string }>;
}> {
  const ws = await getRosterWorkspace();
  const clockedInIds = new Set(
    ws.attendanceLogs
      .filter((a) => a.status === "Clocked In")
      .map((a) => a.empId)
  );
  const clockedInCashiers = ws.staffList
    .filter((s) => s.active && s.dept === "Front Desk" && clockedInIds.has(s.id))
    .map((s) => ({
      id: s.id,
      name: s.name,
      shift: ws.staffSchedules[s.id]?.[TODAY_KEY] || "Morning",
    }));

  return {
    rosterStatus: ws.rosterStatus,
    clockedInCashiers,
  };
}

export async function getDeptScheduleAvailability(
  dept: RosterDepartment,
  dateKey: string = getManilaTodayKey()
): Promise<Array<{ id: string; name: string; shift: ShiftTemplate | "" }>> {
  const ws = await getRosterWorkspace();
  const [y, m, d] = dateKey.split("-").map(Number);
  const dowIdx =
    Number.isInteger(y) && Number.isInteger(m) && Number.isInteger(d)
      ? (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7
      : 0;
  return ws.staffList
    .filter((s) => s.active && s.dept === dept)
    .map((s) => {
      const explicit = ws.staffSchedules[s.id]?.[dateKey];
      const shift =
        explicit !== undefined
          ? explicit
          : (WEEKLY_SHIFT_PATTERNS[s.id]?.[dowIdx] ?? "");
      return {
        id: s.id,
        name: s.name,
        shift,
      };
    });
}

export function getRosterStoreRef(): RosterStoreInternal {
  return getGlobalStore();
}

export async function syncScheduleCellToDirectus(
  empCode: string,
  shiftDate: string,
  shiftTemplate: ShiftTemplate | "",
  rosterStatus: RosterWeekStatus,
  overrideReason?: string,
  updatedBy?: string
): Promise<void> {
  const payload = {
    shift_template: shiftTemplate || null,
    roster_status: rosterStatus,
    override_reason: overrideReason || null,
    updated_by: updatedBy || null,
  };
  const updated = await patchDirectusByFilter(
    "staff_schedules_hos",
    { _and: [{ emp_code: { _eq: empCode } }, { shift_date: { _eq: shiftDate } }] },
    payload
  );
  if (!updated) {
    await postDirectusItem("staff_schedules_hos", {
      emp_code: empCode,
      shift_date: shiftDate,
      ...payload,
    });
  }
}

export async function syncStaffActiveToDirectus(
  empCode: string,
  active: boolean
): Promise<void> {
  await patchDirectusByFilter(
    "staff_profiles_hos",
    { emp_code: { _eq: empCode } },
    { active: active ? 1 : 0 }
  );
}

export async function syncAttendanceToDirectus(
  log: AttendanceLog,
  isNew: boolean,
  auditReason?: string
): Promise<void> {
  const payload = {
    log_code: log.id,
    emp_code: log.empId,
    shift_date: log.shiftDate,
    shift_type: log.shiftType,
    clock_in: log.clockIn,
    clock_out: log.clockOut || null,
    status: log.status,
    flag: log.flag || null,
    overnight_attr: log.overnightAttr ? 1 : 0,
    audit_reason: auditReason || null,
  };
  if (isNew) {
    await postDirectusItem("attendance_logs_hos", payload);
  } else {
    await patchDirectusByFilter(
      "attendance_logs_hos",
      { log_code: { _eq: log.id } },
      payload
    );
  }
}

export async function syncRequestToDirectus(
  reqItem: LeaveSwapRequest,
  isNew: boolean,
  decidedBy?: string
): Promise<void> {
  const payload = {
    request_code: reqItem.id,
    type: reqItem.type,
    emp_code: reqItem.empId,
    peer_code: reqItem.peerId,
    date_key: reqItem.dateKey,
    notes: reqItem.notes,
    status: reqItem.status,
    decided_by: decidedBy || null,
  };
  if (isNew) {
    await postDirectusItem("leave_swap_requests_hos", payload);
  } else {
    await patchDirectusByFilter(
      "leave_swap_requests_hos",
      { request_code: { _eq: reqItem.id } },
      payload
    );
  }
}

export async function appendRosterAudit(
  actor: string,
  action: string,
  detail: string
): Promise<void> {
  const store = getGlobalStore();
  store.auditTrail.unshift({
    id: `AUD-${Date.now()}`,
    ts: `Dec 9, ${getManilaTimestamp()}`,
    actor,
    action,
    detail,
  });
  await postDirectusItem("roster_audit_logs_hos", {
    actor,
    action,
    detail,
  });
}
