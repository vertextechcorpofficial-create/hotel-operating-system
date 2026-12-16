"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { BellRing, ClipboardCheck, History, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  ACK_WINDOW, CATEGORIES, DEPTS, DEPT_LABEL, MIN_MS, PEOPLE, PRIORITIES, ROSTERED, ROSTER_CODES, SHIFT, SHIFT_CODES,
  addDays, canAck, canEdit, counted, currentShift, fmt, forecast, headcount, hhmm, hkAttendantsAM, hours,
  isWork, label, manila, nameOf, overlapError, personOf, prevShift, required, seed, setLiveForecast, setLivePeople, shiftIndex, shiftStart, shiftStatus, slots,
  understaffed, wakeTs, weekStart,
  type Ack, type Category, type Audit, type Reservation, type Dept, type Note, type PageKey, type Person, type Priority, type RosterCode, type Shift, type ShiftCode, type Store, type Wake,
} from "./data";

const KEY = "hos-staff-ops-v1";
const now = () => Date.now();
const SELECT = "border-input bg-background h-9 rounded-md border px-3 text-sm";
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const CODE_TONE: Record<string, string> = {
  AM: "bg-amber-100 text-amber-800", PM: "bg-sky-100 text-sky-800", GY: "bg-indigo-100 text-indigo-800",
  OFF: "bg-muted text-muted-foreground", LEAVE: "bg-rose-100 text-rose-800",
};

function Grid({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <Card className="overflow-x-auto p-0">
      <Table>
        <TableHeader><TableRow>{head.map((h) => <TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader>
        <TableBody>
          {rows.length === 0 && <TableRow><TableCell colSpan={head.length} className="text-muted-foreground py-8 text-center">Nothing here yet.</TableCell></TableRow>}
          {rows.map((r, i) => <TableRow key={i}>{r.map((c, j) => <TableCell key={j}>{c}</TableCell>)}</TableRow>)}
        </TableBody>
      </Table>
    </Card>
  );
}

function download(name: string, head: string[], rows: string[][]) {
  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const csv = [head, ...rows].map((r) => r.map(esc).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  URL.revokeObjectURL(url);
}

function CoverageChart({ days, shifts }: { days: string[]; shifts: Shift[] }) {
  const data = days.map((d) => ({ d, f: forecast(d), staff: shifts.filter((s) => s.date === d && counted(s)).length }));
  const max = Math.max(1, ...data.flatMap((x) => [x.f.arrivals, x.f.departures, x.staff]));
  return (
    <Card className="py-4"><CardContent className="space-y-3 px-4">
      <div className="flex flex-wrap items-center gap-4 text-xs font-semibold">
        <span className="flex items-center gap-1"><i className="inline-block size-3 rounded bg-blue-500" />Arrivals</span>
        <span className="flex items-center gap-1"><i className="inline-block size-3 rounded bg-orange-500" />Departures</span>
        <span className="flex items-center gap-1"><i className="inline-block size-3 rounded bg-emerald-500/60" />Scheduled headcount (all departments)</span>
      </div>
      <div className="flex h-44 items-end gap-3 overflow-x-auto">
        {data.map(({ d, f, staff }, i) => (
          <div key={d} className="flex min-w-14 flex-1 flex-col items-center gap-1">
            <div className="relative flex h-36 w-full items-end justify-center gap-1">
              <div className="w-3 rounded-t bg-blue-500" style={{ height: `${(f.arrivals / max) * 100}%` }} title={`${f.arrivals} arrivals`} />
              <div className="w-3 rounded-t bg-orange-500" style={{ height: `${(f.departures / max) * 100}%` }} title={`${f.departures} departures`} />
              <div className="absolute inset-x-1 bottom-0 rounded-t bg-emerald-500/40" style={{ height: `${(staff / max) * 100}%` }} title={`${staff} staff scheduled`} />
            </div>
            <span className="text-xs font-semibold">{DAYS[i]}</span>
            <span className="text-muted-foreground text-[10px]">{f.occ}% · {staff} staff</span>
          </div>
        ))}
      </div>
    </CardContent></Card>
  );
}

interface ApiNote { id: number; business_date: string; shift_code: ShiftCode; department: string; priority: Priority; category: Category; room_number: string | null; reservation_id: number | null; message: string; requires_followup: boolean | number; status: Note["status"]; created_by: number; created_at: string; resolved_by: number | null; resolved_at: string | null }
interface ApiAck { id: number; business_date: string; shift_code: ShiftCode; department: string; acknowledged_by: number; acknowledged_at: string; notes: string | null }
interface ApiWake { id: number; reservation_id: number; room_number: string; scheduled_date: string; scheduled_time: string; status: Wake["status"]; attempts: number; completed_by: number | null; completed_at: string | null }
interface ApiRes { id: number; check_in: string; check_out: string; status: string; rooms?: string[] }
interface ApiShift { id: number; emp_code: string | null; department: string; shift_date: string; shift_code: RosterCode; start_time: string | null; end_time: string | null; assigned_zone_or_floor: string | null; status: Shift["status"]; published: boolean | number }
interface ApiStaff { emp_code: string; full_name: string; role_title: string; department: string }
interface ApiOverlay { date: string; arrivals: number; departures: number; occupancyPct: number | null }
interface ApiRoster { roster: ApiShift[]; staff: ApiStaff[]; overlay: ApiOverlay[]; totalRooms: number }
type Names = Record<string, string>;
const userName = (names: Names, id: number) => names[String(id)] ?? `User ${id}`;
const toWake = (w: ApiWake, names: Names): Wake => ({
  id: w.id, reservationId: String(w.reservation_id), room: w.room_number, guest: `Reservation #${w.reservation_id}`, date: w.scheduled_date, time: w.scheduled_time.slice(0, 5),
  status: w.status, attempts: w.attempts, createdBy: "", completedBy: w.completed_by ? userName(names, w.completed_by) : undefined, completedAt: w.completed_at ? utc(w.completed_at) : undefined,
});
const toRes = (r: ApiRes): Reservation => ({ id: String(r.id), room: r.rooms?.[0] ?? "", guest: `Reservation #${r.id}`, checkIn: r.check_in.slice(0, 10), checkOut: r.check_out.slice(0, 10), status: r.status === "Checked-In" ? "checked_in" : "confirmed" });
const utc = (v: string) => Date.parse(`${v}Z`);
const deptOf = (label: string) => (DEPTS.find((d) => DEPT_LABEL[d] === label) ?? "Front Desk") as Dept;
const toShift = (s: ApiShift): Shift => ({
  id: s.id, userId: s.emp_code ?? "", dept: deptOf(s.department), date: s.shift_date.slice(0, 10), code: s.shift_code, start: s.start_time?.slice(0, 5) ?? "", end: s.end_time?.slice(0, 5) ?? "",
  zone: s.assigned_zone_or_floor ?? "", status: s.status, published: !!s.published,
});
// staff_profiles_hos has no supervisor flag, so heads are recognised by their job title.
const HEAD_TITLE = /supervisor|head|manager|chief|executive|lead/i;
const toPerson = (s: ApiStaff): Person => ({ id: s.emp_code, name: s.full_name, dept: deptOf(s.department), role: HEAD_TITLE.test(s.role_title) ? "supervisor" : "staff", title: s.role_title });
const toNote = (n: ApiNote, names: Names): Note => ({
  id: n.id, date: n.business_date, shift: n.shift_code, dept: deptOf(n.department), priority: n.priority, category: n.category, room: n.room_number ?? "",
  reservationId: n.reservation_id ? String(n.reservation_id) : undefined, message: n.message, followup: !!n.requires_followup, status: n.status,
  createdBy: userName(names, n.created_by), createdAt: utc(n.created_at), resolvedBy: n.resolved_by ? userName(names, n.resolved_by) : undefined, resolvedAt: n.resolved_at ? utc(n.resolved_at) : undefined,
});
const toAck = (a: ApiAck, names: Names): Ack => ({ id: a.id, date: a.business_date, shift: a.shift_code, dept: deptOf(a.department), by: userName(names, a.acknowledged_by), at: utc(a.acknowledged_at), notes: a.notes ?? "" });
function loadLocal(): Store {
  try { const data = JSON.parse(localStorage.getItem(KEY) ?? "null") as Store | null; if (data) return data; } catch { /* use sample data */ }
  return seed(now());
}

export default function StaffOperationsModule({ page }: { page: PageKey }) {
  const [store, setStore] = useState<Store | null>(null);
  const [msg, setMsg] = useState("");
  const [deptF, setDeptF] = useState("");
  const [shiftF, setShiftF] = useState("");
  const [dateF, setDateF] = useState("");
  const [flagOnly, setFlagOnly] = useState(false);
  const [cat, setCat] = useState<Category>("general");
  const [showDone, setShowDone] = useState(false);
  const [week, setWeek] = useState("");
  const [rep, setRep] = useState("compliance");
  const [add, setAdd] = useState({ userId: "fd1", date: "", code: "AM" as ShiftCode, start: "06:00", end: "14:00", zone: "" });
  const [live, setLive] = useState(false);
  const [rosterLive, setRosterLive] = useState(false);
  const [liveStaff, setLiveStaff] = useState<Person[]>([]);
  const [liveAudit, setLiveAudit] = useState<Audit[] | null>(null);
  const [, setTick] = useState(0);
  const wasLive = useRef(false);

  // Handover notes, acknowledgments, wake-up calls and the roster come from Directus when it is reachable.
  const loadLive = useCallback(async () => {
    const today0 = manila(now()).date;
    const wk0 = week || weekStart(today0);
    // Load the shown week and the next 7 days (alerts look ahead). One day earlier so a night shift that started yesterday is included.
    const from = addDays(wk0 < today0 ? wk0 : today0, -1);
    const to = addDays(wk0, 6) > addDays(today0, 6) ? addDays(wk0, 6) : addDays(today0, 6);
    try {
      const q = new URLSearchParams();
      if (dateF) q.set("date", dateF);
      if (shiftF) q.set("shift", shiftF);
      const res = await fetch(`/api/hos/staff-operations/handover?${q}`, { cache: "no-store" });
      if (res.ok) {
        const json = (await res.json()) as { source?: string; data?: { notes: ApiNote[]; carryover: ApiNote[]; previousAcks: ApiAck[]; ackHistory?: ApiAck[]; names?: Names } };
        if (json.source === "directus" && json.data) {
          const d = json.data;
          const get = (url: string) => fetch(`/api/hos/staff-operations${url}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
          const [wk, rs, ro, au] = await Promise.all([get("/wakeup-calls"), get("/reservations"), get(`/roster?from=${from}&to=${to}`), get("/audit")]) as [{ data?: { calls: ApiWake[]; names?: Names } } | null, { data?: { reservations: ApiRes[] } } | null, { source?: string; data?: ApiRoster } | null, { data?: { audit: Audit[] } } | null];
          const names: Names = { ...(d.names ?? {}), ...(wk?.data?.names ?? {}) };
          setLiveAudit(au?.data?.audit ?? null);
          const r = ro?.source === "directus" ? ro.data : undefined;
          const staff = r ? r.staff.map(toPerson) : [];
          // These feed personOf() and forecast() in data.ts, so they are set before the new data is rendered.
          setLivePeople(staff);
          setLiveForecast(r?.overlay ?? [], r?.totalRooms ?? 0);
          setLiveStaff(staff);
          setRosterLive(!!r);
          setLive(true);
          wasLive.current = true;
          setStore((s) => ({
            ...(s ?? loadLocal()), notes: [...d.notes, ...d.carryover].map((n) => toNote(n, names)), acks: (d.ackHistory ?? d.previousAcks).map((a) => toAck(a, names)),
            wakes: (wk?.data?.calls ?? []).map((w) => toWake(w, names)), reservations: (rs?.data?.reservations ?? []).map(toRes),
            ...(r ? { shifts: r.roster.filter((x) => x.emp_code).map(toShift) } : {}),
          }));
          return;
        }
      }
    } catch { /* fall back to sample data */ }
    // A failed refresh must not swap real records for sample ones.
    if (wasLive.current) return setMsg("Could not refresh from Directus. Showing the last loaded data.");
    setLivePeople([]);
    setLiveForecast([], 0);
    setRosterLive(false);
    setLiveAudit(null);
    setLive(false);
  }, [dateF, shiftF, week]);

  useEffect(() => {
    const load = setTimeout(() => setStore((s) => s ?? loadLocal()), 0);
    const timer = setInterval(() => setTick((n) => n + 1), 15000);
    return () => { clearTimeout(load); clearInterval(timer); };
  }, []);
  useEffect(() => {
    const load = setTimeout(() => { void loadLive(); }, 0);
    // Refresh so calls and notes saved on another computer show up and can alert.
    const poll = setInterval(() => { void loadLive(); }, 30000);
    return () => { clearTimeout(load); clearInterval(poll); };
  }, [loadLive]);

  if (!store) return <p className="text-muted-foreground p-6 text-sm">Loading…</p>;
  const { notes, acks, wakes, shifts, reservations, audit } = store;
  const ts = now();
  const cur = currentShift(ts);
  const today = manila(ts).date;
  const actor = personOf(store.actor) ?? PEOPLE[0];
  const inDept = (d: Dept) => !deptF || d === deptF;
  const maxId = (list: { id: number }[]) => list.reduce((n, x) => Math.max(n, x.id), 0) + 1;

  const commit = (patch: Partial<Store>, action?: string, detail = "") => {
    const next: Store = { ...store, ...patch, audit: action ? [{ at: now(), by: actor.name, action, detail }, ...audit] : audit };
    setStore(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { setMsg("Could not save in this browser."); }
  };

  /* ---------- derived numbers ---------- */
  const slotList = slots(acks, ts);
  const judged = slotList.filter((s) => s.result !== "pending");
  const outShift = prevShift(cur.date, cur.code);
  const liveAcked = DEPTS.filter((d) => acks.some((a) => a.date === outShift.date && a.shift === outShift.code && a.dept === d)).length;
  const onTimeNow = slotList.filter((s) => s.date === cur.date && s.code === cur.code && s.result === "on_time").length;
  const signOff = live ? Math.round((onTimeNow / DEPTS.length) * 100) : judged.length ? Math.round((judged.filter((s) => s.result === "on_time").length / judged.length) * 100) : 100;
  const wakeDiff = (w: Wake) => (wakeTs(w) - ts) / MIN_MS;
  const pendingWakes = wakes.filter((w) => w.status === "scheduled" || w.status === "no_answer");
  const dueWakes = wakes.filter((w) => w.status === "scheduled" && wakeDiff(w) <= 10 && wakeDiff(w) >= -5);
  const overdueWakes = wakes.filter((w) => w.status === "scheduled" && wakeDiff(w) < -5);
  const escalate = wakes.filter((w) => w.status === "no_answer");
  const unresolved = notes.filter((n) => n.followup && n.status !== "resolved");
  const curIdx = shiftIndex(cur.date, cur.code);
  const carriedOf = (n: Note) => curIdx - shiftIndex(n.date, n.shift);
  const backlog = unresolved.filter((n) => carriedOf(n) >= 2);
  const onDuty = shifts.filter((s) => isWork(s) && shiftStatus(s, ts) === "on_duty" && (!rosterLive || s.published));
  const fToday = forecast(today);
  const hkNow = hkAttendantsAM(shifts, today);
  const cards = [
    { title: "Handover sign-off", value: `${signOff}%`, note: live ? `${DEPTS.length - liveAcked} of ${DEPTS.length} not acknowledged, ${liveAcked - onTimeNow} late. Counts sign-offs within 30 min` : `${judged.filter((s) => s.result !== "on_time").length} late or missing. Target 100% within 30 min`, pct: signOff, pill: signOff === 100 ? "On target" : "Below SLA", Icon: ClipboardCheck, tone: signOff === 100 ? "from-emerald-500/15 text-emerald-600" : "from-rose-500/15 text-rose-600" },
    { title: "Wake-up calls pending", value: pendingWakes.length, note: `${dueWakes.length} due within 10 min, ${overdueWakes.length} overdue, ${escalate.length} to escalate`, pct: pendingWakes.length ? ((overdueWakes.length + escalate.length) / pendingWakes.length) * 100 : 0, pill: overdueWakes.length + escalate.length ? "Needs action" : "On track", Icon: BellRing, tone: overdueWakes.length + escalate.length ? "from-rose-500/15 text-rose-600" : "from-orange-500/15 text-orange-600" },
    { title: "Open carryover", value: unresolved.length, note: `${backlog.length} carried over 2 or more shifts`, pct: unresolved.length ? (backlog.length / unresolved.length) * 100 : 0, pill: backlog.length ? "Backlog" : "Clear", Icon: History, tone: backlog.length ? "from-rose-500/15 text-rose-600" : "from-blue-500/15 text-blue-600" },
    { title: "On duty now", value: onDuty.length, note: `Housekeeping today: ${hkNow} attendants, par ${fToday.par}`, pct: Math.min(100, (hkNow / (fToday.par || 1)) * 100), pill: understaffed(shifts, today) ? "Understaffed" : "Staffed", Icon: Users, tone: understaffed(shifts, today) ? "from-rose-500/15 text-rose-600" : "from-emerald-500/15 text-emerald-600" },
  ];

  const pick = (value: string, set: (v: string) => void, all: string, opts: string[][]) => (
    <select className={SELECT} value={value} onChange={(e) => set(e.target.value)} aria-label={all}>
      <option value="">{all}</option>{opts.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
    </select>
  );

  /* ---------- handover ---------- */
  const selDate = dateF || cur.date;
  const selShift = (shiftF || cur.code) as ShiftCode;
  const selIdx = shiftIndex(selDate, selShift);
  const sendLive = async (path: string, method: string, body: unknown) => {
    try {
      const res = await fetch(`/api/hos/staff-operations/handover${path}`, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) { setMsg(json.error ?? "Could not save."); return false; }
    } catch { setMsg("Could not reach the server."); return false; }
    await loadLive();
    return true;
  };
  const sendApi = async (url: string, method: string, body: unknown) => {
    try {
      const res = await fetch(`/api/hos/staff-operations${url}`, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const json = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
      if (!res.ok) { setMsg(json.error ?? "Could not save."); return null; }
      await loadLive();
      return json;
    } catch { setMsg("Could not reach the server."); return null; }
  };
  const postNote = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const message = String(f.get("message") ?? "").trim();
    const tag = String(f.get("tag") ?? "").replace(/^@/, "").trim().toLowerCase();
    const priority = String(f.get("priority")) as Priority;
    const dept = String(f.get("dept")) as Dept;
    if (!message) return setMsg("Write the handover note first.");
    if (!live && priority === "pinned" && !canEdit(actor, dept)) return setMsg("Only the department head, HR or the GM can pin a note.");
    if (live) {
      const roomTag = tag.match(/^[a-z]?\d+[a-z]?/i)?.[0];
      if (tag && !roomTag) return setMsg("Tag a room number, like @204.");
      const stay = reservations.find((r) => r.room && r.room.toLowerCase() === roomTag);
      void sendLive("", "POST", { department: DEPT_LABEL[dept], priority, category: cat, room_number: roomTag?.toUpperCase(), reservation_id: stay ? Number(stay.id) : undefined, message, requires_followup: f.get("followup") === "on" })
        .then((ok) => { if (ok) { form.reset(); setCat("general"); setMsg("Note saved to Directus."); } });
      return;
    }
    let res = undefined as Store["reservations"][number] | undefined;
    if (tag) {
      res = reservations.find((r) => (r.status === "checked_in" || r.status === "confirmed") && (tag === r.room || tag === r.id.toLowerCase() || tag.startsWith(`${r.room} `) || r.guest.toLowerCase() === tag));
      if (!res) return setMsg("Room or reservation not found. Pick one from the list or clear the tag.");
    }
    const note: Note = {
      id: maxId(notes), date: cur.date, shift: cur.code, dept, priority, category: cat, room: res?.room ?? "", reservationId: res?.id,
      message, followup: f.get("followup") === "on", status: "open", createdBy: actor.name, createdAt: now(),
    };
    commit({ notes: [note, ...notes] }, "handover note posted", `#${note.id} ${dept} ${cur.date} ${cur.code}`);
    form.reset(); setCat("general"); setMsg(`Note #${note.id} posted to ${cur.date} ${cur.code}.`);
  };
  const updateNote = (n: Note, patch: Partial<Note>, action: string) => {
    setMsg("");
    if (live) { void sendLive(`/${n.id}`, "PATCH", patch.status ? { status: patch.status } : { priority: patch.priority }); return; }
    commit({ notes: notes.map((x) => (x.id === n.id ? { ...x, ...patch } : x)) }, action, `#${n.id} ${n.dept}`);
  };
  const doAck = (e: FormEvent<HTMLFormElement>, dept: Dept) => {
    e.preventDefault();
    if (!live && !canAck(actor, dept)) return setMsg(`Only the ${dept} supervisor, HR or the GM can acknowledge this handover.`);
    const out = prevShift(cur.date, cur.code);
    const text = String(new FormData(e.currentTarget).get("notes") ?? "");
    if (live) {
      void sendLive("/acknowledge", "POST", { department: DEPT_LABEL[dept], notes: text || undefined }).then((ok) => { if (ok) setMsg(`${dept} handover acknowledged.`); });
      return;
    }
    commit({ acks: [...acks, { id: maxId(acks), date: out.date, shift: out.code, dept, by: actor.name, at: now(), notes: text }] }, "handover acknowledged", `${dept}: ${out.date} ${out.code}`);
    setMsg(`${dept} handover acknowledged.`);
  };
  const noteCard = (n: Note) => {
    const carried = selIdx - shiftIndex(n.date, n.shift);
    return (
      <Card key={n.id} className={`py-3 ${n.priority === "pinned" && n.status !== "resolved" ? "border-amber-400" : ""}`}><CardContent className="space-y-2 px-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={n.priority === "normal" ? "outline" : "default"}>{n.priority}</Badge>
          <Badge variant="secondary">{label(n.category)}</Badge>
          <Badge variant="outline">{n.dept}</Badge>
          <Badge variant="outline">{n.date} {n.shift}</Badge>
          {n.room && <Badge variant="outline">Room {n.room}</Badge>}
          <Badge variant="secondary">{label(n.status)}</Badge>
          {n.followup && n.status !== "resolved" && <Badge className={carried >= 2 ? "bg-rose-600 text-white" : ""} variant={carried >= 2 ? "default" : "outline"}>follow-up{carried > 0 && `, carried ${carried} shift${carried > 1 ? "s" : ""}`}</Badge>}
        </div>
        <p className="text-sm">{n.message}</p>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-muted-foreground text-xs">
            {n.createdBy}, {fmt(n.createdAt)}{n.resolvedBy && ` · resolved by ${n.resolvedBy}, ${fmt(n.resolvedAt ?? 0)}`}
          </span>
          {n.status !== "resolved" && (
            <div className="flex gap-2">
              {n.status === "open" && <Button size="sm" variant="outline" onClick={() => updateNote(n, { status: "in_progress" }, "note in progress")}>Start</Button>}
              <Button size="sm" variant="outline" onClick={() => updateNote(n, { status: "resolved", resolvedBy: actor.name, resolvedAt: now() }, "note resolved")}>Resolve</Button>
              {n.priority === "pinned" && (live || canEdit(actor, n.dept)) && <Button size="sm" variant="ghost" onClick={() => updateNote(n, { priority: "high" }, "note unpinned")}>Unpin</Button>}
            </div>
          )}
        </div>
      </CardContent></Card>
    );
  };

  /* ---------- wake-up ---------- */
  const scheduleWake = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = Object.fromEntries(new FormData(form)) as Record<string, string>;
    const r = reservations.find((x) => x.id === f.reservation);
    if (!r) return setMsg("Choose a reservation.");
    if (r.status !== "confirmed" && r.status !== "checked_in") return setMsg(`${r.id} is ${label(r.status)}. Wake-up calls need a confirmed or checked-in reservation.`);
    if (!f.date || !f.time) return setMsg("Pick the wake-up date and time.");
    if (f.date < r.checkIn || f.date > r.checkOut) return setMsg(`The date must be between ${r.checkIn} and ${r.checkOut} (the stay of ${r.guest}).`);
    if (live) {
      const room = String(f.room ?? "").trim();
      if (!room) return setMsg("Enter the room number.");
      void sendApi("/wakeup-calls", "POST", { reservation_id: Number(r.id), room_number: room, scheduled_date: f.date, scheduled_time: f.time })
        .then((json) => { if (json) { form.reset(); setMsg(`Wake-up call for room ${room} scheduled at ${f.time}.`); } });
      return;
    }
    const w: Wake = { id: maxId(wakes), reservationId: r.id, room: r.room, guest: r.guest, date: f.date, time: f.time, status: "scheduled", attempts: 0, createdBy: actor.name };
    commit({ wakes: [...wakes, w] }, "wake-up scheduled", `Room ${r.room} ${f.date} ${f.time}`);
    form.reset(); setMsg(`Wake-up call for room ${r.room} scheduled at ${f.time}.`);
  };
  const wakeAct = (w: Wake, act: "done" | "no_answer" | "cancel") => {
    if (live) {
      const outcome = act === "done" ? "completed" : act === "cancel" ? "cancelled" : "no_answer";
      void sendApi("/wakeup-calls", "PATCH", { id: w.id, outcome }).then((json) => { if (json) setMsg(json.message ?? (outcome === "no_answer" ? `Room ${w.room}: no answer logged.` : "")); });
      return;
    }
    let patch: Partial<Wake>;
    if (act === "cancel") patch = { status: "cancelled" };
    else if (act === "done") patch = { status: "completed", attempts: w.attempts + 1, completedBy: actor.name, completedAt: now() };
    else {
      const attempts = w.attempts + 1;
      patch = { attempts, status: attempts >= 2 ? "no_answer" : "scheduled" };
      setMsg(attempts >= 2 ? `Room ${w.room}: ${attempts} calls with no answer. Send Bell or Security to knock.` : `Room ${w.room}: no answer, attempt ${attempts} logged.`);
    }
    if (act !== "no_answer") setMsg("");
    commit({ wakes: wakes.map((x) => (x.id === w.id ? { ...x, ...patch } : x)) }, `wake-up ${act === "done" ? "completed" : act === "cancel" ? "cancelled" : "no answer"}`, `Room ${w.room} attempt ${w.attempts + (act === "cancel" ? 0 : 1)}`);
  };
  const wakeBadge = (w: Wake) => {
    if (w.status === "no_answer") return <Badge className="bg-rose-600 text-white">escalate: Bell / Security knock</Badge>;
    if (w.status !== "scheduled") return <Badge variant="secondary">{label(w.status)}</Badge>;
    const d = wakeDiff(w);
    if (d < -5) return <Badge className="bg-rose-600 text-white">overdue {Math.round(-d)} min</Badge>;
    if (d <= 10) return <Badge className="animate-pulse bg-orange-500 text-white">due in {Math.max(0, Math.round(d))} min</Badge>;
    return <Badge variant="outline">scheduled</Badge>;
  };

  /* ---------- roster ---------- */
  const wk = week || weekStart(today);
  const days = Array.from({ length: 7 }, (_, i) => addDays(wk, i));
  const weekShifts = shifts.filter((s) => days.includes(s.date));
  const shiftWeek = (n: number) => setWeek(addDays(wk, n * 7));
  const weekNav = (
    <div className="flex flex-wrap items-center gap-2">
      <Button size="sm" variant="outline" onClick={() => shiftWeek(-1)}>Previous week</Button>
      <Button size="sm" variant="outline" onClick={() => setWeek("")}>This week</Button>
      <Button size="sm" variant="outline" onClick={() => shiftWeek(1)}>Next week</Button>
      <span className="text-sm font-semibold">{wk} to {addDays(wk, 6)}</span>
    </div>
  );
  const rosterPeople = rosterLive ? liveStaff : ROSTERED;
  const addUser = rosterPeople.some((p) => p.id === add.userId) ? add.userId : (rosterPeople[0]?.id ?? "");
  const noEdit = (d: Dept) => setMsg(`Only the ${d} head, HR or the GM can edit this roster.`);
  const setCell = (p: Person, date: string, code: string) => {
    const dept = p.dept as Dept;
    if (rosterLive) {
      if (code === "") return setMsg("To clear a day, choose OFF.");
      const existing = shifts.find((s) => s.userId === p.id && s.date === date);
      const done = (json: unknown) => { if (json) setMsg(`${p.name}: ${code} on ${date} saved as draft.`); };
      void (existing
        ? sendApi("/roster", "PATCH", { id: existing.id, shift_code: code }).then(done)
        : sendApi("/roster", "POST", { emp_code: p.id, department: DEPT_LABEL[dept], shift_date: date, shift_code: code }).then(done));
      return;
    }
    if (!canEdit(actor, dept)) return noEdit(dept);
    const existing = shifts.filter((s) => s.userId === p.id && s.date === date);
    const rest = shifts.filter((s) => !existing.includes(s));
    if (code === "") { setMsg(""); return commit({ shifts: rest }, "roster cleared", `${p.name} ${date}`); }
    const c = code as RosterCode;
    const t = c === "AM" || c === "PM" || c === "GY" ? SHIFT[c] : { start: "", end: "" };
    const base = existing[0];
    const cand: Shift = { id: base?.id ?? maxId(shifts), userId: p.id, dept, date, code: c, start: t.start, end: t.end, zone: base?.zone ?? "", status: c === "LEAVE" ? "leave" : "scheduled", published: false };
    const err = overlapError(cand, rest);
    if (err) return setMsg(err);
    setMsg("");
    commit({ shifts: [...rest, cand] }, "roster edited", `${p.name} ${date} ${c}`);
  };
  const addShift = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (rosterLive) {
      const lp = liveStaff.find((x) => x.id === addUser);
      if (!lp?.dept) return setMsg("Choose a staff member.");
      if (add.start === add.end) return setMsg("Start and end time cannot be the same.");
      const day = add.date || today;
      void sendApi("/roster", "POST", { emp_code: lp.id, department: DEPT_LABEL[lp.dept], shift_date: day, shift_code: add.code, start_time: add.start, end_time: add.end, assigned_zone_or_floor: add.zone || undefined })
        .then((json) => { if (json) setMsg(`${lp.name}: ${add.code} shift added on ${day} (draft).`); });
      return;
    }
    const p = personOf(add.userId);
    if (!p?.dept) return setMsg("Choose a staff member.");
    if (!canEdit(actor, p.dept)) return noEdit(p.dept);
    if (add.start === add.end) return setMsg("Start and end time cannot be the same.");
    const cand: Shift = { id: maxId(shifts), userId: p.id, dept: p.dept, date: add.date || today, code: add.code, start: add.start, end: add.end, zone: add.zone, status: "scheduled", published: false };
    const err = overlapError(cand, shifts);
    if (err) return setMsg(err);
    setMsg(`${p.name}: ${add.code} shift added on ${cand.date}.`);
    commit({ shifts: [...shifts, cand] }, "shift added", `${p.name} ${cand.date} ${add.start}-${add.end}`);
  };
  const publish = async () => {
    if (rosterLive) {
      const drafts = weekShifts.filter((s) => inDept(s.dept) && !s.published);
      if (!drafts.length) return setMsg("No draft shifts to publish this week.");
      const results = await Promise.all(drafts.map((s) => fetch("/api/hos/staff-operations/roster", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: s.id, published: true }) }).then((r) => r.ok).catch(() => false)));
      const ok = results.filter(Boolean).length;
      await loadLive();
      return setMsg(ok === drafts.length ? `${ok} shifts published. Staff can now see them.` : `${ok} of ${drafts.length} shifts published. Press Publish again for the rest.`);
    }
    const scope = weekShifts.filter((s) => inDept(s.dept) && canEdit(actor, s.dept) && !s.published);
    if (!scope.length) return setMsg("No draft shifts to publish in the departments you manage.");
    const ids = new Set(scope.map((s) => s.id));
    commit({ shifts: shifts.map((s) => (ids.has(s.id) ? { ...s, published: true } : s)) }, "roster published", `${scope.length} shifts, week of ${wk}`);
    setMsg(`${scope.length} shifts published. Staff can now see them.`);
  };
  const setAbsent = (s: Shift, name: string) => {
    const status = s.status === "absent" ? "scheduled" : "absent";
    void sendApi("/roster", "PATCH", { id: s.id, status }).then((json) => { if (json) setMsg(`${name}: ${status === "absent" ? "marked absent" : "absence removed"} on ${s.date}.`); });
  };
  const cell = (p: Person, date: string) => {
    const mine = shifts.filter((s) => s.userId === p.id && s.date === date && (rosterLive ? true : actor.role !== "staff" || s.published));
    const editable = rosterLive ? true : actor.role !== "staff" && canEdit(actor, p.dept as Dept);
    if (mine.length > 1) {
      return (
        <div className="flex flex-wrap items-center gap-1">
          {mine.map((s) => <span key={s.id} className={`rounded px-1.5 py-0.5 text-xs font-semibold ${CODE_TONE[s.code]}`} title={`${s.start}–${s.end}`}>{s.code}</span>)}
          {editable && !rosterLive && <Button size="sm" variant="ghost" className="h-6 px-1 text-xs" onClick={() => setCell(p, date, "")}>Clear</Button>}
        </div>
      );
    }
    const s = mine[0];
    if (!editable) return s ? <span className={`rounded px-1.5 py-0.5 text-xs font-semibold ${CODE_TONE[s.code]}`}>{s.code}</span> : <span className="text-muted-foreground">-</span>;
    return (
      <div className="flex items-center gap-1">
        <select className={`${SELECT} h-8 w-[5.5rem] px-1 text-xs ${s ? CODE_TONE[s.code] : ""}`} value={s?.code ?? ""} aria-label={`${p.name} ${date}`}
          title={s && isWork(s) ? `${s.start}–${s.end}${s.zone ? `, ${s.zone}` : ""}` : ""} onChange={(e) => setCell(p, date, e.target.value)}>
          <option value="" disabled={rosterLive && !!s}>-</option>{ROSTER_CODES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        {s && !s.published && <span className="text-muted-foreground text-[10px]">draft</span>}
        {rosterLive && s && s.published && isWork(s) && date <= today && (
          <button type="button" className={`text-[10px] underline ${s.status === "absent" ? "font-semibold text-rose-600" : "text-muted-foreground"}`} onClick={() => setAbsent(s, p.name)}>
            {s.status === "absent" ? "absent (undo)" : "mark absent"}
          </button>
        )}
      </div>
    );
  };

  /* ---------- coverage ---------- */
  const slotsCovered = () => {
    let total = 0, ok = 0;
    for (const d of days) for (const dept of DEPTS) for (const c of SHIFT_CODES) {
      const need = required(dept, c, d);
      if (need > 0) { total++; if (headcount(shifts, d, dept, c) >= need) ok++; }
    }
    return { total, ok, pct: total ? Math.round((ok / total) * 100) : 100 };
  };
  const shortDay = (d: string) => `${DAYS[days.indexOf(d)]} ${d.slice(5)}`;

  /* ---------- alerts / reports data ---------- */
  const missing = slotList.filter((s) => s.result === "missing");
  const upcoming = Array.from({ length: 7 }, (_, i) => addDays(today, i)).filter((d) => understaffed(shifts, d));
  const nextHour = wakes.filter((w) => w.status === "scheduled" && wakeDiff(w) <= 60 && wakeDiff(w) >= -5);
  const pinnedNow = notes.filter((n) => n.priority === "pinned" && n.status !== "resolved");
  const reports: Record<string, { title: string; head: string[]; rows: string[][]; summary: string }> = {
    compliance: {
      title: "Shift Handover Compliance Log",
      head: ["Incoming shift", "Department", "Handed-over shift", "Deadline", "Acknowledged by", "Acknowledged at", "Minutes after start", "Result"],
      rows: [...slotList].reverse().map((s) => [`${s.date} ${s.code}`, s.dept, `${s.out.date} ${s.out.code}`, hhmm(s.deadline), s.ack?.by ?? "", s.ack ? fmt(s.ack.at) : "", s.ack ? String(Math.round((s.ack.at - s.start) / MIN_MS)) : "", label(s.result)]),
      summary: `Sign-off within ${ACK_WINDOW / MIN_MS} minutes of shift start: ${signOff}% (target 100%).`,
    },
    wake: (() => {
      const done = wakes.filter((w) => w.status === "completed");
      const onTime = done.filter((w) => Math.abs((w.completedAt ?? 0) - wakeTs(w)) <= 5 * MIN_MS).length;
      return {
        title: "Wake-Up Call Execution Log",
        head: ["Room", "Guest", "Scheduled", "Status", "Attempts", "Completed by", "Completed at", "Minutes from schedule", "Within ±5 min"],
        rows: [...wakes].sort((a, b) => wakeTs(a) - wakeTs(b)).map((w) => [w.room, w.guest, `${w.date} ${w.time}`, label(w.status), String(w.attempts), w.completedBy ?? "", w.completedAt ? fmt(w.completedAt) : "",
          w.completedAt ? String(Math.round((w.completedAt - wakeTs(w)) / MIN_MS)) : "", w.completedAt ? (Math.abs(w.completedAt - wakeTs(w)) <= 5 * MIN_MS ? "Yes" : "No") : ""]),
        summary: `Completed within ±5 minutes: ${done.length ? Math.round((onTime / done.length) * 100) : 100}% of ${done.length} completed calls (target 100%).`,
      };
    })(),
    staffing: {
      title: "Weekly Staffing vs. Occupancy Forecast",
      head: ["Date", "Occupancy %", "Arrivals", "Departures", "Total staff", "HK attendants AM", "HK par", "HK vs par %", "Status"],
      rows: days.map((d) => {
        const f = forecast(d), hk = hkAttendantsAM(shifts, d), v = Math.round(((hk - f.par) / f.par) * 100);
        return [shortDay(d), String(f.occ), String(f.arrivals), String(f.departures), String(shifts.filter((s) => s.date === d && counted(s)).length), String(hk), String(f.par), `${v > 0 ? "+" : ""}${v}`,
          understaffed(shifts, d) ? "Understaffed forecast" : Math.abs(v) <= 10 ? "Within ±10%" : "Outside ±10%"];
      }),
      summary: `Week of ${wk}. ${rosterLive ? "Forecast comes from the rooms booked per night." : "Forecast is simulated until the availability-calendar link is built."}`,
    },
    attendance: (() => {
      const workedAll = weekShifts.filter((s) => isWork(s) && counted(s));
      const sch = workedAll.reduce((n, s) => n + hours(s), 0);
      const ot = workedAll.reduce((n, s) => n + Math.max(0, hours(s) - 8), 0);
      const rows = DEPTS.map((d) => {
        const mine = weekShifts.filter((s) => s.dept === d && isWork(s));
        const worked = mine.filter(counted);
        const hrs = worked.reduce((n, s) => n + hours(s), 0), over = worked.reduce((n, s) => n + Math.max(0, hours(s) - 8), 0);
        return [d,String(mine.length), String(mine.filter((s) => s.status === "absent").length), String(weekShifts.filter((s) => s.dept === d && s.code === "LEAVE").length), hrs.toFixed(0), over.toFixed(0), hrs ? `${((over / hrs) * 100).toFixed(1)}%` : "0.0%", hrs && over / hrs > 0.05 ? "Above 5%" : "OK"];
      });
      return {
        title: "Department Attendance & Overtime Summary",
        head: ["Department", "Scheduled shifts", "Absent", "Leave days", "Scheduled hours", "Overtime hours", "Overtime variance", "Target ≤5%"],
        rows,
        summary: `Overtime variance is overtime hours (beyond 8 per shift) divided by scheduled hours: ${sch ? ((ot / sch) * 100).toFixed(1) : "0.0"}% for the week. This definition is an assumption.`,
      };
    })(),
  };
  const report = reports[rep];

  return (
    <div className="h-full space-y-4 overflow-y-auto p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-muted-foreground text-xs">{live ? "" : "Simulation. "}Now: {fmt(ts)} (Asia/Manila). Current shift: {cur.code} of {cur.date}.</p>
        <label className={`flex items-center gap-2 text-sm ${live ? "hidden" : ""}`}>
          <span className="font-semibold">Acting as</span>
          <select className={SELECT} value={actor.id} onChange={(e) => commit({ actor: e.target.value })} aria-label="Acting as">
            {PEOPLE.map((p) => <option key={p.id} value={p.id}>{p.name}, {p.title}</option>)}
          </select>
          <Badge variant="outline">{actor.role === "staff" ? "Operational staff" : actor.role === "supervisor" ? "Supervisor / Dept head" : "HR / GM"}</Badge>
        </label>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(({ title, value, note, pct, pill, Icon, tone }) => (
          <Card key={title} className={`bg-gradient-to-br to-transparent py-4 ${tone}`}>
            <CardContent className="space-y-2 px-4">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground text-xs font-semibold uppercase">{title}</span>
                <span className="bg-background rounded-full p-2"><Icon className="size-4" /></span>
              </div>
              <p className="text-foreground text-3xl font-bold">{value}</p>
              <p className="text-muted-foreground text-xs">{note}</p>
              <div className="bg-muted h-1.5 rounded-full"><div className="h-full rounded-full bg-current" style={{ width: `${pct}%` }} /></div>
              <Badge variant="outline" className="text-current">{pill}</Badge>
            </CardContent>
          </Card>
        ))}
      </div>
      <p className="text-muted-foreground text-xs">{rosterLive ? "Handover notes, acknowledgments, wake-up calls and the roster are saved in Directus. Occupancy comes from the rooms booked per night. " : live ? "Handover notes, acknowledgments and wake-up calls are saved in Directus. The roster could not be loaded, so the roster and the numbers built from it are sample data." : "Sample mode: Directus is not reachable, changes stay in this browser."}</p>
      {msg && <p role="status" className="bg-muted rounded-md px-3 py-2 text-sm">{msg}</p>}
      {dueWakes.length > 0 && page !== "wake-up" && (
        <p role="alert" className="animate-pulse rounded-md bg-orange-100 px-3 py-2 text-sm font-semibold text-orange-800">
          Wake-up call due: {dueWakes.map((w) => `room ${w.room} at ${w.time}`).join(", ")}.
        </p>
      )}

      {page === "handover" && (() => {
        const out = prevShift(cur.date, cur.code);
        const start = shiftStart(cur.date, cur.code);
        const pinned = notes.filter((n) => n.priority === "pinned" && n.status !== "resolved" && inDept(n.dept) && shiftIndex(n.date, n.shift) <= selIdx);
        const used = new Set(pinned.map((n) => n.id));
        const flag = (n: Note) => !flagOnly || n.followup || n.priority === "pinned";
        const here = notes.filter((n) => !used.has(n.id) && n.date === selDate && n.shift === selShift && inDept(n.dept) && flag(n));
        here.forEach((n) => used.add(n.id));
        const carry = notes.filter((n) => !used.has(n.id) && n.followup && n.status !== "resolved" && shiftIndex(n.date, n.shift) < selIdx && inDept(n.dept))
          .sort((a, b) => shiftIndex(a.date, a.shift) - shiftIndex(b.date, b.shift));
        const options = reservations.filter((r) => r.status === "checked_in" || r.status === "confirmed");
        return (<>
          <div className="flex flex-wrap items-center gap-2">
            {pick(deptF, setDeptF, "All departments", DEPTS.map((d) => [d, DEPT_LABEL[d]]))}
            <select className={SELECT} value={selShift} onChange={(e) => setShiftF(e.target.value)} aria-label="Shift window">
              {SHIFT_CODES.map((c) => <option key={c} value={c}>{SHIFT[c].label}</option>)}
            </select>
            <Input type="date" className="w-40" value={selDate} onChange={(e) => setDateF(e.target.value)} aria-label="Business date" />
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={flagOnly} onChange={(e) => setFlagOnly(e.target.checked)} />Pinned / follow-up only</label>
            <Badge className={unresolved.length ? "bg-amber-500 text-white" : ""} variant={unresolved.length ? "default" : "outline"}>Unresolved carryover: {unresolved.length}</Badge>
            <Button size="sm" variant="ghost" onClick={() => { setDateF(""); setShiftF(""); }}>Current shift</Button>
          </div>

          <Card className="py-4"><CardContent className="space-y-3 px-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold">Incoming {cur.code} shift: acknowledge the {out.code} handover ({out.date})</h2>
              <span className="text-muted-foreground text-xs">Shift started {hhmm(start)}. Sign-off due by {hhmm(start + ACK_WINDOW)}.</span>
            </div>
            {DEPTS.filter(inDept).map((d) => {
              const a = acks.find((x) => x.date === out.date && x.shift === out.code && x.dept === d);
              const late = ts > start + ACK_WINDOW;
              return (
                <form key={d} onSubmit={(e) => doAck(e, d)} className="flex flex-wrap items-center gap-2 border-t pt-2 text-sm">
                  <span className="w-36 font-semibold">{DEPT_LABEL[d]}</span>
                  {a ? <span className="text-emerald-700">Acknowledged by {a.by} at {fmt(a.at)}{a.notes && `. ${a.notes}`}</span> : (<>
                    <Badge className={late ? "bg-rose-600 text-white" : ""} variant={late ? "default" : "outline"}>{late ? "Unacknowledged, past 30 min" : "Waiting for sign-off"}</Badge>
                    <Input name="notes" className="max-w-xs" placeholder="Sign-off notes (optional)" />
                    <Button size="sm" type="submit" disabled={!live && !canAck(actor, d)} title={live || canAck(actor, d) ? "" : `Only the ${d} supervisor, HR or GM`}>Acknowledge Previous Shift Handover</Button>
                  </>)}
                </form>
              );
            })}
          </CardContent></Card>

          <Card className="py-4"><CardContent className="px-4">
            <form key={actor.id} onSubmit={postNote} className="grid gap-3 md:grid-cols-4">
              <Input name="message" className="md:col-span-4" placeholder={`Handover note for ${cur.date} ${cur.code}…`} />
              <Input name="tag" list="room-tags" placeholder="@room or reservation (optional)" />
              <datalist id="room-tags">{options.filter((r) => r.room).map((r) => <option key={r.id} value={live ? `@${r.room} (${r.guest})` : `@${r.room} ${r.guest} (${r.id})`} />)}</datalist>
              <select name="dept" className={SELECT} defaultValue={actor.dept ?? "Front Desk"} aria-label="Department">{DEPTS.map((d) => <option key={d} value={d}>{DEPT_LABEL[d]}</option>)}</select>
              <select name="priority" className={SELECT} defaultValue="normal" aria-label="Priority">{PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}</select>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="followup" />Requires follow-up</label>
              <div className="flex flex-wrap gap-2 md:col-span-3">
                {CATEGORIES.map((c) => <Button key={c} type="button" size="sm" variant={cat === c ? "default" : "outline"} onClick={() => setCat(c)}>{label(c)}</Button>)}
              </div>
              <Button type="submit">Post note</Button>
            </form>
          </CardContent></Card>

          {pinned.length > 0 && <h2 className="font-semibold">Pinned</h2>}
          {pinned.map(noteCard)}
          <h2 className="font-semibold">This shift: {selDate} {selShift}</h2>
          {here.length === 0 && <p className="text-muted-foreground text-sm">No notes for this shift yet.</p>}
          {here.map(noteCard)}
          <h2 className="font-semibold">Carried over from earlier shifts ({carry.length})</h2>
          {carry.length === 0 && <p className="text-muted-foreground text-sm">No unresolved follow-ups.</p>}
          {carry.map(noteCard)}
          <p className="text-muted-foreground text-xs">Posted notes cannot be deleted. Author and resolver are recorded in the Audit Trail.</p>
        </>);
      })()}

      {page === "wake-up" && (<>
        {dueWakes.length > 0 && (
          <p role="alert" className="animate-pulse rounded-md bg-orange-100 px-3 py-2 text-sm font-semibold text-orange-800">
            Wake-up call due now: {dueWakes.map((w) => `room ${w.room} at ${w.time}`).join(", ")}.
          </p>
        )}
        <Card className="py-4"><CardContent className="px-4">
          <form onSubmit={scheduleWake} className="grid gap-3 sm:grid-cols-4">
            <select name="reservation" className={`${SELECT} sm:col-span-2`} aria-label="Reservation" defaultValue=""
              onChange={(e) => { const box = e.currentTarget.form?.elements.namedItem("room"); if (box instanceof HTMLInputElement) box.value = reservations.find((r) => r.id === e.target.value)?.room ?? ""; }}>
              <option value="" disabled>Reservation</option>
              {reservations.map((r) => <option key={r.id} value={r.id}>{live ? `${r.room ? `Room ${r.room}, ` : ""}Reservation #${r.id}` : `Room ${r.room}, ${r.guest}, ${r.id}`} ({label(r.status)}, {r.checkIn} to {r.checkOut})</option>)}
            </select>
            {live && <Input name="room" placeholder="Room number" aria-label="Room number" />}
            <Input name="date" type="date" defaultValue={addDays(today, 1)} aria-label="Wake-up date" />
            <Input name="time" type="time" defaultValue="05:30" aria-label="Wake-up time" />
            <Button type="submit" className="sm:col-span-4">Schedule wake-up call</Button>
          </form>
        </CardContent></Card>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} />Show completed and cancelled</label>
        <Grid head={["Room", "Guest", "Scheduled", "Status", "Attempts", "Completed", "Actions"]}
          rows={[...wakes].filter((w) => showDone || w.status === "scheduled" || w.status === "no_answer").sort((a, b) => wakeTs(a) - wakeTs(b)).map((w) => [
            w.room, w.guest, `${w.date} ${w.time}`, wakeBadge(w), w.attempts, w.completedAt ? `${w.completedBy}, ${fmt(w.completedAt)}` : "",
            w.status === "scheduled" || w.status === "no_answer" ? (
              <div key="a" className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => wakeAct(w, "done")}>{w.status === "no_answer" ? "Guest woken (after knock)" : "Completed"}</Button>
                <Button size="sm" variant="outline" onClick={() => wakeAct(w, "no_answer")}>{w.status === "no_answer" ? "Knock: no answer" : "No answer"}</Button>
                {w.status === "scheduled" && <Button size="sm" variant="ghost" onClick={() => wakeAct(w, "cancel")}>Cancel</Button>}
              </div>
            ) : "",
          ])} />
      </>)}

      {page === "roster" && (() => {
        const manager = rosterLive ? true : actor.role !== "staff";
        const people = !rosterLive && actor.role === "staff" ? ROSTERED.filter((p) => p.id === actor.id) : rosterPeople.filter((p) => inDept(p.dept as Dept));
        const draft = weekShifts.filter((s) => !s.published && inDept(s.dept)).length;
        return (<>
          <div className="flex flex-wrap items-center justify-between gap-2">
            {weekNav}
            <div className="flex flex-wrap items-center gap-2">
              {manager && pick(deptF, setDeptF, "All departments", DEPTS.map((d) => [d, DEPT_LABEL[d]]))}
              {manager && <Button size="sm" onClick={() => void publish()}>Publish roster ({draft} draft)</Button>}
            </div>
          </div>
          {!manager && <p className="text-muted-foreground text-sm">{rosterLive ? "Showing published shifts only." : "Showing your published roster only."} Supervisors, HR and the GM edit and publish rosters.</p>}
          {rosterLive && rosterPeople.length === 0 && <p className="text-muted-foreground text-sm">No active staff found in the staff list.</p>}
          <Card className="overflow-x-auto p-0">
            <Table>
              <TableHeader><TableRow><TableHead className="min-w-44">Staff</TableHead>{days.map((d, i) => <TableHead key={d} className={d === today ? "text-blue-600" : ""}>{DAYS[i]} {d.slice(5)}</TableHead>)}</TableRow></TableHeader>
              <TableBody>
                {([["Arrivals", "arrivals"], ["Departures", "departures"], ["Occupancy %", "occ"]] as const).map(([name, k]) => (
                  <TableRow key={name} className="bg-muted/40">
                    <TableCell className="text-xs font-semibold uppercase">Forecast {name}</TableCell>
                    {days.map((d) => <TableCell key={d} className={k === "occ" && forecast(d).occ > 85 ? "font-bold text-rose-600" : ""}>{forecast(d)[k]}</TableCell>)}
                  </TableRow>
                ))}
                {DEPTS.filter((d) => people.some((p) => p.dept === d)).map((d) => [
                  <TableRow key={d}><TableCell colSpan={8} className="bg-muted/60 font-semibold">{DEPT_LABEL[d]}</TableCell></TableRow>,
                  ...people.filter((p) => p.dept === d).map((p) => (
                    <TableRow key={p.id}>
                      <TableCell><div className="font-medium">{p.name}</div><div className="text-muted-foreground text-xs">{p.title}</div></TableCell>
                      {days.map((date) => <TableCell key={date}>{cell(p, date)}</TableCell>)}
                    </TableRow>
                  )),
                ])}
              </TableBody>
            </Table>
          </Card>
          {manager && (
            <Card className="py-4"><CardContent className="space-y-2 px-4">
              <h2 className="font-semibold">Add a shift with custom hours</h2>
              <form onSubmit={addShift} className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
                <select className={SELECT} value={addUser} onChange={(e) => setAdd({ ...add, userId: e.target.value })} aria-label="Staff member">{rosterPeople.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
                <Input type="date" value={add.date || today} onChange={(e) => setAdd({ ...add, date: e.target.value })} aria-label="Shift date" />
                <select className={SELECT} value={add.code} aria-label="Shift code" onChange={(e) => { const c = e.target.value as ShiftCode; setAdd({ ...add, code: c, start: SHIFT[c].start, end: SHIFT[c].end }); }}>{SHIFT_CODES.map((c) => <option key={c} value={c}>{c}</option>)}</select>
                <Input type="time" value={add.start} onChange={(e) => setAdd({ ...add, start: e.target.value })} aria-label="Start time" />
                <Input type="time" value={add.end} onChange={(e) => setAdd({ ...add, end: e.target.value })} aria-label="End time" />
                <Input placeholder="Zone / floor (optional)" value={add.zone} onChange={(e) => setAdd({ ...add, zone: e.target.value })} />
                <Button type="submit" className="sm:col-span-3 lg:col-span-6">Add shift (overlaps are rejected)</Button>
              </form>
            </CardContent></Card>
          )}
          <p className="text-muted-foreground text-xs">{rosterLive ? "Forecast rows come from the rooms booked per night." : "Forecast row is simulated until the availability-calendar link is built."} Hover a cell to see hours and zone. Edited cells become draft until published.</p>
        </>);
      })()}

      {page === "coverage" && (() => {
        const cov = slotsCovered();
        const dutyNow = (d: Dept) => onDuty.filter((s) => s.dept === d);
        return (<>
          {weekNav}
          <Card className="py-3"><CardContent className="flex flex-wrap items-center gap-3 px-4 text-sm">
            <span className="font-semibold">Shift coverage this week: {cov.pct}%</span>
            <span className="text-muted-foreground">{cov.ok} of {cov.total} department shifts meet minimum headcount (target 100%).</span>
          </CardContent></Card>
          <CoverageChart days={days} shifts={shifts} />
          <h2 className="font-semibold">Housekeeping par vs. forecast (15 rooms per attendant)</h2>
          <Grid head={["Date", "Occupancy", "Arrivals", "Departures", "Stayovers", "Par attendants", "Scheduled AM", "Difference", "Status"]}
            rows={days.map((d) => {
              const f = forecast(d), hk = hkAttendantsAM(shifts, d), v = Math.round(((hk - f.par) / f.par) * 100);
              return [shortDay(d), <span key="o" className={f.occ > 85 ? "font-bold text-rose-600" : ""}>{f.occ}%</span>, f.arrivals, f.departures, f.stayovers, f.par, hk, `${v > 0 ? "+" : ""}${v}%`,
                understaffed(shifts, d) ? <Badge key="s" className="bg-rose-600 text-white">understaffed forecast</Badge> : <Badge key="s" variant="secondary">{Math.abs(v) <= 10 ? "within ±10%" : "outside ±10%"}</Badge>];
            })} />
          <h2 className="font-semibold">Daily headcount by department</h2>
          <Grid head={["Department", ...days.map(shortDay)]}
            rows={DEPTS.map((dept) => [DEPT_LABEL[dept], ...days.map((d) => {
              const bad = SHIFT_CODES.some((c) => headcount(shifts, d, dept, c) < required(dept, c, d));
              return <span key={d} className={bad ? "font-bold text-rose-600" : ""} title={SHIFT_CODES.map((c) => `${c} ${headcount(shifts, d, dept, c)}/${required(dept, c, d)}`).join("  ")}>{shifts.filter((s) => s.date === d && s.dept === dept && counted(s)).length}</span>;
            })])} />
          <p className="text-muted-foreground text-xs">Red means at least one shift is below minimum. Hover a number to see AM / PM / GY headcount against the minimum.</p>
          <h2 className="font-semibold">Live on-duty list (what dispatch modules will read)</h2>
          <Grid head={["Department", "On duty now", "Dispatch module"]}
            rows={DEPTS.map((d) => [DEPT_LABEL[d], dutyNow(d).map((s) => `${nameOf(s.userId)}${s.zone ? ` (${s.zone})` : ""}`).join(", ") || "Nobody on duty",
              d === "Housekeeping" ? "Housekeeping Dispatch (on-duty strip)" : d === "Concierge" ? "Transport drivers and Amenity therapists" : d === "Engineering" ? "No maintenance module yet" : "-"])} />
        </>);
      })()}

      {page === "alerts" && (<>
        <h2 className="font-semibold">Wake-Up Call Due (10 minutes before)</h2>
        <Grid head={["Room", "Guest", "Scheduled", "Alert"]} rows={[...dueWakes, ...overdueWakes, ...escalate].map((w) => [w.room, w.guest, `${w.date} ${w.time}`, wakeBadge(w)])} />
        <h2 className="font-semibold">Unacknowledged Shift Handover (over 30 minutes)</h2>
        <Grid head={["Incoming shift", "Department", "Handed-over shift", "Deadline was", ""]}
          rows={missing.map((s) => [`${s.date} ${s.code}`, s.dept, `${s.out.date} ${s.out.code}`, hhmm(s.deadline),
            s.date === cur.date && s.code === cur.code ? <span key="a" className="text-xs">Acknowledge on the Daily Handover Logbook page</span> : <Badge key="b" className="bg-rose-600 text-white">missed</Badge>])} />
        <h2 className="font-semibold">Understaffed Forecast (occupancy over 85%, housekeeping below par)</h2>
        <Grid head={["Date", "Occupancy", "Par attendants", "Scheduled AM"]}
          rows={upcoming.map((d) => { const f = forecast(d); return [d, `${f.occ}%`, f.par, hkAttendantsAM(shifts, d)]; })} />
        <h2 className="font-semibold">Carryover Backlog (unresolved over 2 or more shifts)</h2>
        <Grid head={["Note", "Department", "Room", "Posted", "Shifts carried", "Status"]}
          rows={backlog.sort((a, b) => carriedOf(b) - carriedOf(a)).map((n) => [n.message, n.dept, n.room, `${n.date} ${n.shift}`, carriedOf(n), label(n.status)])} />
        <h2 className="font-semibold">Front Desk Dashboard widget (preview)</h2>
        <Card className="py-4"><CardContent className="grid gap-4 px-4 md:grid-cols-2">
          <div><p className="mb-2 text-xs font-semibold uppercase">Pinned handover notes</p>
            {pinnedNow.length === 0 ? <p className="text-muted-foreground text-sm">None.</p> : pinnedNow.map((n) => <p key={n.id} className="text-sm">• {n.room && `Room ${n.room}: `}{n.message}</p>)}</div>
          <div><p className="mb-2 text-xs font-semibold uppercase">Wake-up calls, next hour</p>
            {nextHour.length === 0 ? <p className="text-muted-foreground text-sm">None.</p> : nextHour.map((w) => <p key={w.id} className="text-sm">• Room {w.room} at {w.time} {wakeBadge(w)}</p>)}</div>
        </CardContent></Card>
      </>)}

      {page === "reports" && (<>
        <div className="flex flex-wrap items-center gap-2">
          {Object.entries(reports).map(([k, r]) => <Button key={k} size="sm" variant={rep === k ? "default" : "outline"} onClick={() => setRep(k)}>{r.title}</Button>)}
          {(rep === "staffing" || rep === "attendance") && <span className="ml-2">{weekNav}</span>}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">{report.title}</h2>
          <Button size="sm" variant="outline" onClick={() => download(`${report.title.replace(/[^A-Za-z ]/g, "").replace(/ +/g, "-")}.csv`, report.head, report.rows)}>Export CSV</Button>
        </div>
        <p className="text-muted-foreground text-sm">{report.summary}</p>
        <Grid head={report.head} rows={report.rows} />
        <h2 className="font-semibold">Open carryover aging</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          {([["0 to 1 shifts", (n: number) => n <= 1], ["2 shifts", (n: number) => n === 2], ["3 or more shifts", (n: number) => n >= 3]] as const).map(([name, test]) => {
            const c = unresolved.filter((n) => test(carriedOf(n))).length;
            return <Card key={name} className="py-4"><CardContent className="px-4"><p className="text-muted-foreground text-xs font-semibold uppercase">{name}</p><p className={`text-3xl font-bold ${name !== "0 to 1 shifts" && c ? "text-rose-600" : ""}`}>{c}</p></CardContent></Card>;
          })}
        </div>
        <h2 className="font-semibold">Weekly roster coverage vs. arrivals and departures</h2>
        <CoverageChart days={days} shifts={shifts} />
      </>)}

      {page === "audit-log" && (<>
        <p className="text-muted-foreground text-sm">{liveAudit ? "Built from the author, resolver and sign-off records saved in Directus. Entries cannot be edited or deleted here. Roster changes are not listed yet." : "Every action is recorded with who and when. Entries cannot be edited or deleted here."}</p>
        <Grid head={["Time", "By", "Action", "Detail"]} rows={(liveAudit ?? audit).map((a) => [fmt(a.at), a.by, a.action, a.detail])} />
      </>)}
    </div>
  );
}
