export const CATEGORIES = ["hvac", "plumbing", "electrical", "carpentry", "appliances", "lock_access", "fire_safety"] as const;
export const PRIORITIES = ["critical", "high", "medium", "low"] as const;
export const STATUSES = ["open", "assigned", "in_progress", "awaiting_parts", "resolved", "verified", "cancelled"] as const;
export const ASSET_STATUSES = ["operational", "needs_service", "under_repair", "decommissioned"] as const;
export const AREAS = ["room", "public", "boh"] as const;
export type Priority = (typeof PRIORITIES)[number];
export type Status = (typeof STATUSES)[number];

/** Resolve-time targets in hours. Critical and High come from the spec; Medium and Low are defaults, editable in Policies. */
export const DEFAULT_SLA: Record<Priority, number> = { critical: 2, high: 4, medium: 24, low: 72 };

export const PAGES = {
  queue: "Work Order Queue", calendar: "PM Calendar", assets: "Asset & Equipment Registry",
  "ooo-register": "OOO Impact Register", reports: "Reports", policies: "Policies & Templates",
} as const;
export type PageKey = keyof typeof PAGES;

export const label = (v: string) => ({ hvac: "HVAC", lock_access: "Lock/Access", fire_safety: "Fire/Safety", boh: "Back-of-House", public: "Public Area" } as Record<string, string>)[v]
  ?? v.split("_").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");

export interface Ticket {
  id: number; ticket_code: string; room_id: number | null; location_label: string; area_type: string; asset_id: number | null;
  source_type: string; source_task_id: string | null; category: string; priority: Priority; status: Status; description: string | null;
  blocks_availability: boolean; assigned_to: number | null; reported_by: number; estimated_cost: number | string | null;
  contractor_cost: number | string | null; actual_cost: number | string | null; labor_minutes: number | null; resolution_notes: string | null;
  eta: string | null; due_date: string | null; created_at: string; responded_at: string | null; started_at: string | null;
  resolved_at: string | null; verified_at: string | null;
}
export interface Asset {
  id: number; asset_tag: string; name: string; category: string; room_id: number | null; location: string | null; serial_number: string | null;
  vendor_name: string | null; warranty_until: string | null; pm_interval_days: number | null; last_pm_at: string | null; next_pm_at: string | null; status: string;
}
export interface Room { id: number; room_number: string; floor_number: number | null; type_id: number | null; operational_status_id: number | null; is_ooo: boolean }
export interface Part { id: number; work_order_id: number; part_name: string; qty: number | string; unit_cost: number | string; total_cost: number | string; logged_by: number }
export interface AuditRow { id: number; work_order_id: number | null; room_id: number | null; action: string; detail: string | null; user_id: number; created_at: string }
export interface Policy { id: number; kind: "sla" | "part" | "category"; code: string; value: number | string }
export interface Workspace {
  today: string; tickets: Ticket[]; assets: Asset[]; rooms: Room[]; types: { id: number; name: string; price: number | string }[];
  parts: Part[]; audit: AuditRow[]; policies: Policy[]; staff: { id: number; name: string }[]; arrivals: number[];
}

/** Directus stores times in UTC without a zone. */
export const ms = (v: string | null | undefined) => (v ? Date.parse(/[zZ]|[+-]\d{2}:?\d{2}$/.test(v) ? v : `${v}Z`) : NaN);
export const manilaDay = (t: number) => new Date(t + 8 * 3600000).toISOString().slice(0, 10);
export const plusDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
export const isActive = (t: Ticket) => t.status !== "verified" && t.status !== "cancelled";
const isDone = (t: Ticket) => t.status === "resolved" || t.status === "verified";

/** Built-in categories from the spec, plus any added in Policies (value 1 = active). */
export const categories = (w: Workspace): string[] => [...CATEGORIES, ...w.policies.filter((p) => p.kind === "category" && Number(p.value) === 1).map((p) => p.code)];

export const slaHours = (w: Workspace, p: Priority) => Number(w.policies.find((x) => x.kind === "sla" && x.code === p)?.value) || DEFAULT_SLA[p];
export const elapsedHours = (t: Ticket, now: number) => ((t.resolved_at ? ms(t.resolved_at) : now) - ms(t.created_at)) / 3600000;
export const duration = (h: number) => (h >= 48 ? `${Math.floor(h / 24)}d` : `${Math.floor(h)}h ${Math.floor((h % 1) * 60)}m`);

const average = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
export const mttr = (tickets: Ticket[]) => average(tickets.filter((t) => isDone(t) && t.source_type !== "preventive").map((t) => elapsedHours(t, 0)));

/** PM compliance: completed on or before due date / PMs that are due or already completed. */
export function pmCompliance(tickets: Ticket[], today: string) {
  const due = tickets.filter((t) => t.source_type === "preventive" && t.status !== "cancelled" && t.due_date && (t.due_date <= today || t.resolved_at));
  const onTime = due.filter((t) => isDone(t) && t.resolved_at && manilaDay(ms(t.resolved_at)) <= t.due_date!);
  return due.length ? (onTime.length / due.length) * 100 : null;
}

/** First-time fix: never reopened, and no new ticket for the same room and category within 14 days of the repair. */
export function firstTimeFix(tickets: Ticket[], audit: AuditRow[]) {
  const reopened = new Set(audit.filter((a) => a.action === "reopen").map((a) => a.work_order_id));
  const done = tickets.filter((t) => isDone(t) && t.room_id && t.resolved_at);
  const again = done.filter((t) => reopened.has(t.id) || tickets.some((o) => o.id !== t.id && o.status !== "cancelled" && o.room_id === t.room_id && o.category === t.category
    && ms(o.created_at) >= ms(t.resolved_at) && ms(o.created_at) - ms(t.resolved_at) <= 14 * 86400000));
  return done.length ? ((done.length - again.length) / done.length) * 100 : null;
}

/** Nights each room was blocked inside [from, to], read from the OOO start/end audit entries. */
export function oooNights(w: Workspace, from: string, to: string) {
  const out = new Map<number, Set<string>>();
  const open = new Map<number, string>();
  const add = (room: number, start: string, end: string) => {
    for (let d = start < from ? from : start; d < end && d <= to; d = plusDays(d, 1)) out.set(room, (out.get(room) ?? new Set()).add(d));
  };
  for (const a of [...w.audit].sort((x, y) => x.id - y.id)) {
    if (!a.room_id) continue;
    if (a.action === "ooo_start") open.set(a.room_id, manilaDay(ms(a.created_at)));
    if (a.action === "ooo_end" && open.has(a.room_id)) { add(a.room_id, open.get(a.room_id)!, manilaDay(ms(a.created_at))); open.delete(a.room_id); }
  }
  open.forEach((start, room) => add(room, start, plusDays(w.today, 1)));
  return new Map([...out].map(([room, days]) => [room, days.size]));
}

export function alerts(w: Workspace, now: number) {
  const list: { kind: string; text: string }[] = [];
  for (const t of w.tickets) {
    if (!isActive(t)) continue;
    const h = elapsedHours(t, now);
    if (t.priority === "critical" && !t.resolved_at && ((t.status === "open" && h > 0.25) || h > 2))
      list.push({ kind: "Critical SLA breach", text: `${t.ticket_code} ${t.location_label}: ${t.status === "open" ? "not acknowledged" : "not resolved"} after ${duration(h)}` });
    else if ((t.priority === "critical" || t.priority === "high") && t.status === "open")
      list.push({ kind: "New urgent ticket", text: `${t.ticket_code} ${t.location_label} (${label(t.priority)}) needs a technician` });
    if (t.source_type === "preventive" && !t.resolved_at && t.due_date && t.due_date < w.today)
      list.push({ kind: "PM overdue", text: `${t.ticket_code} ${t.location_label}: due ${t.due_date}` });
  }
  for (const a of w.assets)
    if (a.status !== "decommissioned" && a.next_pm_at && a.next_pm_at < w.today && !w.tickets.some((t) => t.asset_id === a.id && t.source_type === "preventive" && isActive(t)))
      list.push({ kind: "PM overdue", text: `${a.asset_tag} ${a.name}: due ${a.next_pm_at}, no work order yet` });
  for (const id of w.arrivals) {
    const r = w.rooms.find((x) => x.id === id);
    if (r && (r.is_ooo || w.tickets.some((t) => t.room_id === id && t.blocks_availability && isActive(t))))
      list.push({ kind: "Arrival conflict", text: `Room ${r.room_number} has an arrival today and is blocked by maintenance` });
  }
  const seen = new Set<string>();
  const since = now - 30 * 86400000;
  for (const t of w.tickets) {
    const key = t.asset_id ? `a${t.asset_id}-${t.category}` : t.room_id ? `r${t.room_id}-${t.category}` : "";
    if (!key || seen.has(key) || t.source_type === "preventive") continue;
    seen.add(key);
    const n = w.tickets.filter((o) => o.status !== "cancelled" && o.source_type !== "preventive" && o.category === t.category && ms(o.created_at) >= since
      && (t.asset_id ? o.asset_id === t.asset_id : o.room_id === t.room_id)).length;
    if (n >= 3) list.push({ kind: "Recurring defect", text: `${t.location_label}: ${n} ${label(t.category)} tickets in 30 days` });
  }
  for (const a of w.audit)
    if (a.action === "ooo_end" && manilaDay(ms(a.created_at)) === w.today)
      list.push({ kind: "Room released", text: `Room ${w.rooms.find((r) => r.id === a.room_id)?.room_number ?? a.room_id} is back from OOO and marked Dirty (Front Desk / Housekeeping)` });
  return list;
}
