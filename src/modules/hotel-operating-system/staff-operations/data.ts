export const PAGES = {
  handover: "Daily Handover Logbook",
  "wake-up": "Wake-Up Call Queue",
  roster: "Weekly Department Roster",
  coverage: "Shift Coverage vs. Occupancy",
  alerts: "Operational Alerts",
  reports: "Reports",
  "audit-log": "Audit Trail",
} as const;
export type PageKey = keyof typeof PAGES;

export const DEPTS = ["Front Desk", "Housekeeping", "Concierge", "Engineering", "Security"] as const;
export type Dept = (typeof DEPTS)[number];
export const DEPT_LABEL: Record<Dept, string> = {
  "Front Desk": "Front Desk", Housekeeping: "Housekeeping", Concierge: "Concierge / Bell", Engineering: "Engineering", Security: "Security",
};
export const SHIFT_CODES = ["AM", "PM", "GY"] as const;
export type ShiftCode = (typeof SHIFT_CODES)[number];
export const ROSTER_CODES = ["AM", "PM", "GY", "OFF", "LEAVE"] as const;
export type RosterCode = (typeof ROSTER_CODES)[number];
export const SHIFT: Record<ShiftCode, { start: string; end: string; label: string }> = {
  AM: { start: "06:00", end: "14:00", label: "AM (06:00–14:00)" },
  PM: { start: "14:00", end: "22:00", label: "PM (14:00–22:00)" },
  GY: { start: "22:00", end: "06:00", label: "Night / GY (22:00–06:00)" },
};
export const PRIORITIES = ["normal", "high", "pinned"] as const;
export type Priority = (typeof PRIORITIES)[number];
export const CATEGORIES = ["general", "vip_alert", "guest_request", "room_issue", "cash_note"] as const;
export type Category = (typeof CATEGORIES)[number];
export type NoteStatus = "open" | "in_progress" | "resolved";
export type Role = "staff" | "supervisor" | "hr";
export const label = (s: string) => s.replace(/_/g, " ");

export interface Person { id: string; name: string; dept?: Dept; role: Role; title: string }
export interface Reservation {
  id: string; room: string; guest: string; checkIn: string; checkOut: string;
  status: "confirmed" | "checked_in" | "checked_out" | "cancelled";
}
export interface Note {
  id: number; date: string; shift: ShiftCode; dept: Dept; priority: Priority; category: Category;
  room: string; reservationId?: string; message: string; followup: boolean; status: NoteStatus;
  createdBy: string; createdAt: number; resolvedBy?: string; resolvedAt?: number;
}
export interface Ack { id: number; date: string; shift: ShiftCode; dept: Dept; by: string; at: number; notes: string }
export interface Wake {
  id: number; reservationId: string; room: string; guest: string; date: string; time: string;
  status: "scheduled" | "completed" | "no_answer" | "cancelled"; attempts: number;
  createdBy: string; completedBy?: string; completedAt?: number;
}
export interface Shift {
  id: number; userId: string; dept: Dept; date: string; code: RosterCode; start: string; end: string; zone: string;
  status: "scheduled" | "on_duty" | "completed" | "absent" | "leave"; published: boolean;
}
export interface Audit { at: number; by: string; action: string; detail: string }
export interface Store {
  actor: string; reservations: Reservation[]; notes: Note[]; acks: Ack[]; wakes: Wake[]; shifts: Shift[]; audit: Audit[];
}

/* ---------- People ---------- */
const P = (id: string, name: string, dept: Dept | undefined, role: Role, title: string): Person => ({ id, name, dept, role, title });
export const PEOPLE: Person[] = [
  P("fd0", "Carla Mendoza", "Front Desk", "supervisor", "Front Desk Supervisor"),
  P("fd1", "Ana Reyes", "Front Desk", "staff", "Front Desk Agent"),
  P("fd2", "Paolo Lim", "Front Desk", "staff", "Front Desk Agent"),
  P("fd3", "Ben Torres", "Front Desk", "staff", "Front Desk Agent"),
  P("fd4", "Iris Navarro", "Front Desk", "staff", "Front Desk Agent"),
  P("hk0", "Grace Villanueva", "Housekeeping", "supervisor", "Executive Housekeeper"),
  ...["Liza Ramos", "Joy Dizon", "Mark Aquino", "Nena Cruz", "Rey Bautista", "Tess Garcia", "Dina Flores", "Jose Mercado"]
    .map((n, i) => P(`hk${i + 1}`, n, "Housekeeping", "staff", "Room Attendant")),
  P("cn0", "Dante Uy", "Concierge", "supervisor", "Concierge Head"),
  P("cn1", "Mia Sison", "Concierge", "staff", "Bell / Concierge"),
  P("cn2", "Paul Ortega", "Concierge", "staff", "Bell / Concierge"),
  P("en0", "Oscar Pineda", "Engineering", "supervisor", "Chief Engineer"),
  P("en1", "Vic Lopez", "Engineering", "staff", "Technician"),
  P("en2", "Leo Castro", "Engineering", "staff", "Technician"),
  P("sc0", "Ramon Cabrera", "Security", "supervisor", "Security Head"),
  P("sc1", "Jun Santos", "Security", "staff", "Security Guard"),
  P("sc2", "Eddie Ong", "Security", "staff", "Security Guard"),
  P("sc3", "Rico Abad", "Security", "staff", "Security Guard"),
  P("hr1", "Lea Mendoza", undefined, "hr", "HR Lead"),
  P("gm1", "Ricardo Tan", undefined, "hr", "General Manager"),
];
export const ROSTERED = PEOPLE.filter((p) => p.dept);
/** Live mode: staff from staff_profiles_hos (id = emp_code). Set by the page before it renders live data. */
let livePeople: Person[] = [];
export const setLivePeople = (list: Person[]) => { livePeople = list; };
export const personOf = (id: string) => PEOPLE.find((p) => p.id === id) ?? livePeople.find((p) => p.id === id);
export const nameOf = (id: string) => personOf(id)?.name ?? id;
export const isAttendant = (id: string) => { const p = personOf(id); return p?.dept === "Housekeeping" && p.role === "staff"; };
export const canAck = (a: Person, d: Dept) => a.role === "hr" || (a.role === "supervisor" && a.dept === d);
export const canEdit = canAck;

/* ---------- Time (all Asia/Manila, UTC+8, no DST) ---------- */
export const MIN_MS = 60000;
export const DAY_MS = 86400000;
const pad = (n: number) => String(n).padStart(2, "0");
export function manila(ts: number) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(ts);
  const g = (t: string) => parts.find((x) => x.type === t)?.value ?? "00";
  return { date: `${g("year")}-${g("month")}-${g("day")}`, h: Number(g("hour")), m: Number(g("minute")) };
}
export const atManila = (date: string, hhmm: string) => Date.parse(`${date}T${hhmm}:00+08:00`);
export const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
export const dow = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay();
export const weekStart = (date: string) => addDays(date, -((dow(date) + 6) % 7));
export const dayNumber = (date: string) => Math.floor(Date.parse(`${date}T12:00:00Z`) / DAY_MS);
export const hhmm = (ts: number) => { const m = manila(ts); return `${pad(m.h)}:${pad(m.m)}`; };
export const fmt = (ts: number) =>
  new Date(ts).toLocaleString("en-PH", { timeZone: "Asia/Manila", dateStyle: "short", timeStyle: "short" });

export function currentShift(ts: number): { date: string; code: ShiftCode } {
  const { date, h } = manila(ts);
  if (h >= 6 && h < 14) return { date, code: "AM" };
  if (h >= 14 && h < 22) return { date, code: "PM" };
  return { date: h < 6 ? addDays(date, -1) : date, code: "GY" };
}
export const shiftStart = (date: string, code: ShiftCode) => atManila(date, SHIFT[code].start);
export const shiftEnd = (date: string, code: ShiftCode) =>
  shiftStart(date, code) + ((Number(SHIFT[code].end.slice(0, 2)) - Number(SHIFT[code].start.slice(0, 2)) + 24) % 24) * 3600000;
export const shiftIndex = (date: string, code: ShiftCode) => dayNumber(date) * 3 + SHIFT_CODES.indexOf(code);
export const prevShift = (date: string, code: ShiftCode) =>
  code === "PM" ? { date, code: "AM" as ShiftCode } : code === "GY" ? { date, code: "PM" as ShiftCode } : { date: addDays(date, -1), code: "GY" as ShiftCode };
export const nextShift = (date: string, code: ShiftCode) =>
  code === "AM" ? { date, code: "PM" as ShiftCode } : code === "PM" ? { date, code: "GY" as ShiftCode } : { date: addDays(date, 1), code: "AM" as ShiftCode };
export const wakeTs = (w: Wake) => atManila(w.date, w.time);

/* ---------- Handover sign-off slots ---------- */
export const ACK_WINDOW = 30 * MIN_MS;
export type SlotResult = "on_time" | "late" | "missing" | "pending";
export interface Slot {
  date: string; code: ShiftCode; dept: Dept; out: { date: string; code: ShiftCode };
  start: number; deadline: number; ack?: Ack; result: SlotResult;
}
export function slots(acks: Ack[], ts: number): Slot[] {
  const cur = currentShift(ts);
  let at: { date: string; code: ShiftCode } = { date: addDays(cur.date, -1), code: "AM" };
  const list: Slot[] = [];
  while (shiftStart(at.date, at.code) <= ts) {
    const out = prevShift(at.date, at.code);
    const start = shiftStart(at.date, at.code);
    for (const dept of DEPTS) {
      const ack = acks.find((a) => a.date === out.date && a.shift === out.code && a.dept === dept);
      const deadline = start + ACK_WINDOW;
      const result: SlotResult = ack ? (ack.at <= deadline ? "on_time" : "late") : ts > deadline ? "missing" : "pending";
      list.push({ date: at.date, code: at.code, dept, out, start, deadline, ack, result });
    }
    at = nextShift(at.date, at.code);
  }
  return list;
}

/* ---------- Roster helpers ---------- */
export const isWork = (s: { code: RosterCode }) => s.code === "AM" || s.code === "PM" || s.code === "GY";
export const counted = (s: Shift) => isWork(s) && s.status !== "absent" && s.status !== "leave";
export function span(s: Shift) {
  const start = atManila(s.date, s.start);
  let end = atManila(s.date, s.end);
  if (end <= start) end += DAY_MS;
  return { start, end };
}
export const hours = (s: Shift) => { const x = span(s); return (x.end - x.start) / 3600000; };
export function shiftStatus(s: Shift, ts: number): string {
  if (!isWork(s) || s.status === "absent" || s.status === "leave") return s.status;
  const x = span(s);
  return ts < x.start ? "scheduled" : ts < x.end ? "on_duty" : "completed";
}
export function overlapError(cand: Shift, all: Shift[]): string {
  if (!isWork(cand)) return "";
  const a = span(cand);
  const clash = all.find((o) => {
    if (o.userId !== cand.userId || o.id === cand.id || !isWork(o)) return false;
    const b = span(o);
    return a.start < b.end && b.start < a.end;
  });
  return clash ? `${nameOf(cand.userId)} already has a ${clash.code} shift on ${clash.date} (${clash.start}–${clash.end}) that overlaps this one.` : "";
}

/* ---------- Simulated availability-calendar forecast ---------- */
export const ROOMS = 120;
export const PER_ATTENDANT = 15;
const BASE = [80, 70, 66, 73, 82, 90, 94]; // Sun..Sat
/** Live mode: arrivals, departures and occupancy from reservations (the roster API overlay). One reservation counts as one room. */
export interface LiveDay { date: string; arrivals: number; departures: number; occupancyPct: number | null }
let liveDays: Record<string, LiveDay> = {};
let liveRooms = 0;
export const setLiveForecast = (days: LiveDay[], totalRooms: number) => { liveDays = Object.fromEntries(days.map((d) => [d.date, d])); liveRooms = totalRooms; };
export function forecast(date: string) {
  const live = liveDays[date];
  if (live && live.occupancyPct !== null && liveRooms > 0) {
    const occupied = Math.round((live.occupancyPct * liveRooms) / 100);
    return { date, occ: live.occupancyPct, occupied, arrivals: live.arrivals, departures: live.departures, stayovers: Math.max(0, occupied - live.departures), par: Math.ceil(occupied / PER_ATTENDANT) };
  }
  const d = dow(date);
  const occ = Math.min(98, BASE[d] + ((dayNumber(date) % 5) - 2));
  const occupied = Math.round((occ * ROOMS) / 100);
  const departures = Math.round(occupied * 0.24);
  const arrivals = Math.max(8, Math.round(departures + (occ - BASE[(d + 6) % 7]) * ROOMS * 0.005));
  return { date, occ, occupied, arrivals, departures, stayovers: occupied - departures, par: Math.ceil(occupied / PER_ATTENDANT) };
}
const MIN_STAFF: Record<Dept, Record<ShiftCode, number>> = {
  "Front Desk": { AM: 2, PM: 2, GY: 1 }, Housekeeping: { AM: 0, PM: 1, GY: 0 }, Concierge: { AM: 1, PM: 1, GY: 0 },
  Engineering: { AM: 1, PM: 1, GY: 0 }, Security: { AM: 1, PM: 1, GY: 1 },
};
export const required = (dept: Dept, code: ShiftCode, date: string) =>
  dept === "Housekeeping" && code === "AM" ? forecast(date).par : MIN_STAFF[dept][code];
export const headcount = (shifts: Shift[], date: string, dept: Dept, code?: ShiftCode) =>
  shifts.filter((s) => s.date === date && s.dept === dept && counted(s) && (!code || s.code === code) && (dept !== "Housekeeping" || code !== "AM" || isAttendant(s.userId))).length;
export const hkAttendantsAM = (shifts: Shift[], date: string) =>
  shifts.filter((s) => s.date === date && s.dept === "Housekeeping" && s.code === "AM" && counted(s) && isAttendant(s.userId)).length;
export const understaffed = (shifts: Shift[], date: string) => {
  const f = forecast(date);
  return f.occ > 85 && hkAttendantsAM(shifts, date) < f.par;
};

/* ---------- Seed ---------- */
function genWeek(start: string, published: boolean, id: { n: number }): Shift[] {
  const out: Shift[] = [];
  const last: Record<string, RosterCode> = {};
  const push = (userId: string, dept: Dept, date: string, code: RosterCode, zone = "") => {
    const t = code === "AM" || code === "PM" || code === "GY" ? SHIFT[code] : { start: "", end: "" };
    out.push({ id: id.n++, userId, dept, date, code, start: t.start, end: t.end, zone, status: code === "LEAVE" ? "leave" : "scheduled", published });
    last[userId] = code;
  };
  for (const dept of DEPTS) {
    const sup = PEOPLE.find((p) => p.dept === dept && p.role === "supervisor");
    const staff = PEOPLE.filter((p) => p.dept === dept && p.role === "staff");
    for (let d = 0; d < 7; d++) {
      const date = addDays(start, d);
      const f = forecast(date);
      const supWorks = !!sup && d < 5;
      if (sup) push(sup.id, dept, date, supWorks ? "AM" : "OFF");
      const taken = new Set<string>();
      const prev = { ...last };
      (["GY", "AM", "PM"] as ShiftCode[]).forEach((code, ci) => {
        let need = required(dept, code, date);
        if (dept === "Housekeeping" && code === "AM" && f.occ > 85) need -= 2;
        if (dept !== "Housekeeping" && code === "AM" && supWorks) need -= 1;
        for (let k = 0; k < staff.length && need > 0; k++) {
          const p = staff[(k + d * 2 + ci) % staff.length];
          if (taken.has(p.id) || (code === "AM" && prev[p.id] === "GY")) continue;
          taken.add(p.id);
          need--;
          const idx = staff.indexOf(p);
          push(p.id, dept, date, code, dept === "Housekeeping" ? ["Floors 2–3", "Floors 4–5", "Floors 6–7", "Floors 8–9"][idx % 4] : "");
        }
      });
      for (const p of staff) if (!taken.has(p.id)) push(p.id, dept, date, d === 2 && p.id === "fd2" ? "LEAVE" : "OFF");
    }
  }
  return out;
}

export function seed(ts: number): Store {
  const cur = currentShift(ts);
  const today = manila(ts).date;
  const back = (n: number) => { let s = cur; for (let i = 0; i < n; i++) s = prevShift(s.date, s.code); return s; };
  const rsv = (id: string, room: string, guest: string, a: number, b: number, status: Reservation["status"]): Reservation =>
    ({ id, room, guest, checkIn: addDays(today, a), checkOut: addDays(today, b), status });
  const reservations = [
    rsv("RSV-1001", "204", "Maria Santos", -2, 2, "checked_in"), rsv("RSV-1002", "310", "John Cruz", -1, 1, "checked_in"),
    rsv("RSV-1003", "512", "Elena Park (VIP)", -3, 4, "checked_in"), rsv("RSV-1004", "118", "Carlos Dela Cruz", 0, 3, "checked_in"),
    rsv("RSV-1005", "421", "Aiko Tanaka", 0, 1, "checked_in"), rsv("RSV-1006", "227", "Hiro Yamada", 1, 4, "confirmed"),
    rsv("RSV-1007", "305", "Priya Nair", 2, 5, "confirmed"), rsv("RSV-1008", "150", "Walter Gomez", -5, -1, "checked_out"),
  ];
  let nid = 1;
  const note = (n: number, dept: Dept, by: string, priority: Priority, category: Category, room: string, message: string, followup: boolean, status: NoteStatus): Note => {
    const s = back(n);
    const res = reservations.find((r) => r.room === room);
    return {
      id: nid++, date: s.date, shift: s.code, dept, priority, category, room, reservationId: res?.id, message, followup, status,
      createdBy: by, createdAt: shiftStart(s.date, s.code) + 40 * MIN_MS,
      ...(status === "resolved" ? { resolvedBy: "Carla Mendoza", resolvedAt: shiftStart(s.date, s.code) + 3 * 3600000 } : {}),
    };
  };
  const notes: Note[] = [
    note(1, "Front Desk", "Carla Mendoza", "pinned", "vip_alert", "512", "VIP Elena Park: allergic to feathers. Hypoallergenic pillows every night, GM wants a welcome call.", true, "open"),
    note(2, "Housekeeping", "Grace Villanueva", "high", "room_issue", "310", "AC is dripping. Engineering to check. Guest wants a room change if not fixed by tonight.", true, "in_progress"),
    note(3, "Front Desk", "Ana Reyes", "normal", "guest_request", "204", "Guest asked for late check-out. Waiting for manager decision.", true, "open"),
    note(1, "Front Desk", "Ben Torres", "normal", "cash_note", "", "Petty cash ₱500 used for taxi. Receipt is inside the drawer.", false, "open"),
    note(0, "Concierge", "Dante Uy", "normal", "general", "118", "Airport transfer for room 118 is confirmed. Driver will wait at the lobby.", false, "open"),
    note(1, "Security", "Ramon Cabrera", "normal", "general", "", "Side gate sensor was replaced. Please watch for false alarms.", false, "resolved"),
    note(4, "Front Desk", "Iris Navarro", "normal", "guest_request", "118", "Extra bed requested and delivered.", true, "resolved"),
  ];
  const acks: Ack[] = [];
  let lateDone = false, missDone = false, ai = 1;
  let at = { date: addDays(cur.date, -1), code: "AM" as ShiftCode };
  while (shiftStart(at.date, at.code) <= ts) {
    const isCur = at.date === cur.date && at.code === cur.code;
    const out = prevShift(at.date, at.code);
    DEPTS.forEach((dept, i) => {
      if (isCur && (dept === "Front Desk" || dept === "Security")) return;
      if (dept === "Security" && !missDone) { missDone = true; return; }
      const late = dept === "Housekeeping" && !lateDone;
      if (late) lateDone = true;
      const sup = PEOPLE.find((p) => p.dept === dept && p.role === "supervisor");
      acks.push({ id: ai++, date: out.date, shift: out.code, dept, by: sup?.name ?? "Supervisor", at: shiftStart(at.date, at.code) + (late ? 47 : 6 + i * 3) * MIN_MS, notes: "" });
    });
    at = nextShift(at.date, at.code);
  }
  const w = (min: number, rid: string, status: Wake["status"], attempts: number, by = "Ana Reyes"): Wake => {
    const r = reservations.find((x) => x.id === rid) as Reservation;
    const m = manila(ts + min * MIN_MS);
    return {
      id: 0, reservationId: rid, room: r.room, guest: r.guest, date: m.date, time: `${pad(m.h)}:${pad(m.m)}`, status, attempts, createdBy: by,
      ...(status === "completed" ? { completedBy: by, completedAt: ts + (min + 2) * MIN_MS } : {}),
    };
  };
  const wakes: Wake[] = [
    w(8, "RSV-1003", "scheduled", 0), w(-25, "RSV-1002", "scheduled", 1), w(-40, "RSV-1005", "no_answer", 2),
    w(-120, "RSV-1001", "completed", 1), { ...w(0, "RSV-1004", "scheduled", 0), date: addDays(today, 1), time: "05:30" },
    w(-200, "RSV-1006", "cancelled", 0),
  ].map((x, i) => ({ ...x, id: i + 1 }));
  const idc = { n: 1 };
  const ws = weekStart(today);
  const shifts = [-1, 0, 1, 2].flatMap((k) => genWeek(addDays(ws, k * 7), k <= 0, idc));
  const ot = shifts.find((s) => s.dept === "Housekeeping" && s.code === "AM" && s.date === addDays(ws, 3) && isAttendant(s.userId));
  if (ot) ot.end = "16:00";
  const absent = shifts.find((s) => s.dept === "Front Desk" && s.code === "PM" && s.date === addDays(ws, -3));
  if (absent) absent.status = "absent";
  return {
    actor: "fd0", reservations, notes, acks, wakes, shifts,
    audit: [
      { at: ts - 90 * MIN_MS, by: "System", action: "seed", detail: "Simulated sample data loaded (no back end yet)." },
    ],
  };
}
