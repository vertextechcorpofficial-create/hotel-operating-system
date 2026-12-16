"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  AREAS, ASSET_STATUSES, CATEGORIES, PAGES, PRIORITIES, STATUSES, alerts, categories, duration, elapsedHours, firstTimeFix, isActive, label, manilaDay, ms,
  mttr, oooNights, plusDays, pmCompliance, slaHours, type Asset, type PageKey, type Ticket, type Workspace,
} from "./shared";
import { Drawer, type Send } from "./drawer";
import { Bars, Chip, FIELD, Grid, Report, TONE } from "./ui";

const API = "/api/hos/maintenance-engineering";
const pct = (v: number | null) => (v === null ? "—" : `${v.toFixed(0)}%`);
const peso = (v: number) => `₱${v.toLocaleString("en-PH")}`;
const Select = ({ value, set, all, options }: { value: string; set: (v: string) => void; all: string; options: [string, string][] }) => (
  <select className={FIELD} value={value} onChange={(e) => set(e.target.value)}>
    <option value="">{all}</option>{options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
  </select>
);
const opts = (list: readonly string[]) => list.map((v) => [v, label(v)] as [string, string]);

export default function MaintenanceModule({ page }: { page: PageKey }) {
  const [data, setData] = useState<Workspace | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(0);

  const load = useCallback(async () => {
    try {
      const res = await fetch(API, { cache: "no-store" });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error);
      setData(body.data); setError("");
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "Could not load maintenance data.");
    }
    setNow(Date.now());
  }, []);
  useEffect(() => {
    const first = setTimeout(load, 0);
    const timer = setInterval(load, 60000);
    return () => { clearTimeout(first); clearInterval(timer); };
  }, [load]);

  const send: Send = async (url, method, body) => {
    setBusy(true);
    try {
      const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) { toast.error(out.error ?? "Request failed."); return false; }
      const ooo = out.ooo ?? out.data?.ooo;
      if (ooo === "pending") toast.warning("A guest is in this room. It goes Out of Order after check-out.");
      else toast.success(out.created !== undefined ? `${out.created} PM work order(s) created.` : "Saved.");
      await load();
      return true;
    } catch {
      toast.error("Network error."); return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="h-full space-y-4 overflow-y-auto p-4">
      <nav className="flex flex-wrap gap-2">
        {Object.entries(PAGES).map(([key, title]) => (
          <Button key={key} asChild size="sm" variant={key === page ? "default" : "outline"}><Link href={`/hos/maintenance-engineering/${key}`}>{title}</Link></Button>
        ))}
      </nav>
      {error && <p className="rounded-md border border-red-300 p-3 text-sm text-red-600">{error}</p>}
      {!data && !error && <p className="text-muted-foreground text-sm">Loading…</p>}
      {data && <Content page={page} data={data} now={now} busy={busy} send={send} />}
    </div>
  );
}

function Content({ page, data, now, busy, send }: { page: PageKey; data: Workspace; now: number; busy: boolean; send: Send }) {
  const [openId, setOpenId] = useState<number | null>(null);
  const ticket = data.tickets.find((t) => t.id === openId);
  const link = (t: Ticket) => <button className="font-semibold text-blue-600 underline" onClick={() => setOpenId(t.id)}>{t.ticket_code}</button>;
  const who = (id: number | null) => (id ? data.staff.find((s) => s.id === id)?.name ?? `User ${id}` : "Unassigned");
  const props = { data, now, busy, send, link, who, open: setOpenId };
  return (
    <>
      {page === "queue" && <Queue {...props} />}
      {page === "calendar" && <PmCalendar {...props} />}
      {page === "assets" && <Assets {...props} />}
      {page === "ooo-register" && <OooRegister {...props} />}
      {page === "reports" && <Reports {...props} />}
      {page === "policies" && <Policies {...props} />}
      {ticket && <Drawer key={ticket.id} ticket={ticket} data={data} now={now} busy={busy} send={send} close={() => setOpenId(null)} />}
    </>
  );
}

interface Props { data: Workspace; now: number; busy: boolean; send: Send; link: (t: Ticket) => ReactNode; who: (id: number | null) => string; open: (id: number) => void }

function Queue({ data, now, busy, send, link, who, open }: Props) {
  const [f, setF] = useState({ priority: "", category: "", place: "", status: "", room: "", ooo: false });
  const [view, setView] = useState<"kanban" | "table" | "calendar">("kanban");
  const [adding, setAdding] = useState(false);
  const set = (key: keyof typeof f) => (value: string | boolean) => setF({ ...f, [key]: value });
  const floors = [...new Set(data.rooms.map((r) => r.floor_number).filter((n) => n !== null))].sort((a, b) => a! - b!);
  const rows = data.tickets.filter((t) => {
    const room = data.rooms.find((r) => r.id === t.room_id);
    return (!f.priority || t.priority === f.priority) && (!f.category || t.category === f.category) && (!f.status || t.status === f.status)
      && (!f.place || (f.place.startsWith("floor:") ? String(room?.floor_number) === f.place.slice(6) : t.area_type === f.place))
      && (!f.room || room?.room_number.includes(f.room)) && (!f.ooo || (t.blocks_availability && isActive(t)));
  });
  const notices = alerts(data, now);
  const month = manilaDay(now).slice(0, 7);
  const rooms = data.rooms.length || 1;
  const lost = [...oooNights(data, `${month}-01`, data.today).values()].reduce((a, b) => a + b, 0);
  const urgent = data.tickets.filter((t) => (t.priority === "critical" || t.priority === "high") && t.responded_at);
  const metrics: [string, string, string][] = [
    ["MTTR (Critical)", ((v) => (v === null ? "—" : duration(v)))(mttr(data.tickets.filter((t) => t.priority === "critical"))), "Target ≤2h"],
    ["MTTR (High)", ((v) => (v === null ? "—" : duration(v)))(mttr(data.tickets.filter((t) => t.priority === "high"))), "Target ≤4h"],
    ["Urgent response ≤30 min", pct(urgent.length ? (urgent.filter((t) => ms(t.responded_at) - ms(t.created_at) <= 1800000).length / urgent.length) * 100 : null), "Critical and High"],
    ["PM compliance", pct(pmCompliance(data.tickets, data.today)), "Target ≥95%"],
    ["OOO room-nights", `${lost} (${((lost / (rooms * Number(data.today.slice(8)))) * 100).toFixed(1)}%)`, "This month, target ≤1.5%"],
    ["First-time fix", pct(firstTimeFix(data.tickets, data.audit)), "Target ≥90%"],
  ];

  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {metrics.map(([name, value, target]) => <Card key={name} className="gap-1 p-3"><span className="text-muted-foreground text-xs">{name}</span><b className="text-xl">{value}</b><span className="text-muted-foreground text-xs">{target}</span></Card>)}
      </div>
      {notices.length > 0 && (
        <Card className="max-h-40 gap-1 overflow-y-auto p-3 text-sm">
          {notices.map((a, i) => <p key={i}><Chip tone="bg-amber-100 text-amber-900">{a.kind}</Chip> {a.text}</p>)}
        </Card>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Select value={f.priority} set={set("priority")} all="All priorities" options={opts(PRIORITIES)} />
        <Select value={f.category} set={set("category")} all="All categories" options={opts(categories(data))} />
        <Select value={f.place} set={set("place")} all="All locations" options={[...floors.map((n) => [`floor:${n}`, `Floor ${n}`] as [string, string]), ["public", "Public Area"], ["boh", "Back-of-House"]]} />
        <input className={`${FIELD} w-28`} placeholder="Room no." value={f.room} onChange={(e) => set("room")(e.target.value)} />
        <Select value={f.status} set={set("status")} all="All statuses" options={opts(STATUSES)} />
        <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={f.ooo} onChange={(e) => set("ooo")(e.target.checked)} />OOO Blocking Only</label>
        <span className="ml-auto flex gap-1">
          {(["kanban", "table", "calendar"] as const).map((v) => <Button key={v} size="sm" variant={view === v ? "default" : "outline"} onClick={() => setView(v)}>{v === "calendar" ? "PM Calendar" : label(v)}</Button>)}
          <Button size="sm" onClick={() => setAdding(!adding)}>+ New ticket</Button>
        </span>
      </div>
      {adding && <NewTicket data={data} busy={busy} send={send} done={() => setAdding(false)} />}
      {view === "kanban" && (
        <div className="flex gap-3 overflow-x-auto pb-2">
          {STATUSES.filter((s) => (f.status ? s === f.status : s !== "cancelled")).map((status) => (
            <div key={status} className="bg-muted/40 w-64 shrink-0 space-y-2 rounded-lg p-2">
              <h3 className="text-sm font-bold">{label(status)} ({rows.filter((t) => t.status === status).length})</h3>
              {rows.filter((t) => t.status === status).map((t) => (
                <button key={t.id} className="bg-card w-full space-y-1 rounded-md border p-2 text-left text-xs shadow-sm" onClick={() => open(t.id)}>
                  <span className="flex justify-between gap-1"><b>{t.ticket_code}</b><Chip tone={TONE[t.priority]}>{label(t.priority)}</Chip></span>
                  <span className="block"><Chip>{t.location_label}</Chip> {label(t.category)}</span>
                  <span className={`block ${isActive(t) && elapsedHours(t, now) > slaHours(data, t.priority) ? "font-bold text-red-600" : "text-muted-foreground"}`}>SLA {duration(elapsedHours(t, now))} / {slaHours(data, t.priority)}h</span>
                  <span className="block">{who(t.assigned_to)}</span>
                  {t.blocks_availability && isActive(t) && <Chip tone="bg-rose-600 text-white">{data.rooms.find((r) => r.id === t.room_id)?.is_ooo ? "Blocks Inventory" : "Block waiting for check-out"}</Chip>}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
      {view === "table" && (
        <Report title="Work order register" name="work-order-register" head={["Code", "Location", "Category", "Priority", "Status", "Technician", "Elapsed", "Blocks", "Cost"]}
          rows={rows.map((t) => [t.ticket_code, t.location_label, label(t.category), label(t.priority), label(t.status), who(t.assigned_to), duration(elapsedHours(t, now)), t.blocks_availability ? "Yes" : "No", String(Number(t.actual_cost ?? 0))])} />
      )}
      {view === "table" && <div className="flex flex-wrap gap-3 text-sm">Open a ticket: {rows.map((t) => <span key={t.id}>{link(t)}</span>)}</div>}
      {view === "calendar" && <Month data={data} tickets={rows} open={open} />}
    </>
  );
}

function NewTicket({ data, busy, send, done }: { data: Workspace; busy: boolean; send: Send; done: () => void }) {
  const blank = { area_type: "room", room_id: "", location_label: "", asset_id: "", category: "", priority: "medium", description: "", source_type: "corrective", blocks: false, estimated_cost: "", eta: "" };
  const [n, setN] = useState(blank);
  const set = (key: keyof typeof n) => (value: string | boolean) => setN((old) => ({ ...old, [key]: value }));
  const room = n.area_type === "room";
  return (
    <Card className="flex-row flex-wrap items-center gap-2 p-3">
      <Select value={n.area_type} set={(v) => set("area_type")(v || "room")} all="Area" options={opts(AREAS)} />
      {room ? <Select value={n.room_id} set={set("room_id")} all="Choose room" options={data.rooms.map((r) => [String(r.id), `Room ${r.room_number}`])} />
        : <input className={FIELD} placeholder="Location (e.g. Lobby Chiller)" value={n.location_label} onChange={(e) => set("location_label")(e.target.value)} />}
      <Select value={n.asset_id} set={set("asset_id")} all="No asset" options={data.assets.map((a) => [String(a.id), `${a.asset_tag} ${a.name}`])} />
      <Select value={n.category} set={set("category")} all="Category" options={opts(categories(data))} />
      <Select value={n.priority} set={(v) => set("priority")(v || "medium")} all="Priority" options={opts(PRIORITIES)} />
      <Select value={n.source_type} set={(v) => set("source_type")(v || "corrective")} all="Source" options={opts(["corrective", "security_damage"])} />
      <input className={`${FIELD} flex-1 basis-64`} placeholder="What is wrong?" value={n.description} onChange={(e) => set("description")(e.target.value)} />
      <input className={`${FIELD} w-32`} type="number" min="0" placeholder="Est. cost" value={n.estimated_cost} onChange={(e) => set("estimated_cost")(e.target.value)} />
      <label className="flex items-center gap-1 text-sm">ETA<input className={FIELD} type="datetime-local" value={n.eta} onChange={(e) => set("eta")(e.target.value)} /></label>
      {room && <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={n.blocks} onChange={(e) => set("blocks")(e.target.checked)} />Out of Order</label>}
      <Button size="sm" disabled={busy || !n.category || !n.description.trim() || (room ? !n.room_id : !n.location_label.trim())} onClick={async () => {
        const ok = await send(API, "POST", {
          area_type: n.area_type, room_id: room ? Number(n.room_id) : null, location_label: room ? undefined : n.location_label,
          asset_id: n.asset_id ? Number(n.asset_id) : null, category: n.category, priority: n.priority, source_type: n.source_type, description: n.description,
          blocks_availability: room && n.blocks, estimated_cost: n.estimated_cost ? Number(n.estimated_cost) : null, eta: n.eta || null,
        });
        if (ok) done();
      }}>Create</Button>
    </Card>
  );
}

function Month({ data, tickets, open }: { data: Workspace; tickets: Ticket[]; open: (id: number) => void }) {
  const [month, setMonth] = useState(data.today.slice(0, 7));
  const first = `${month}-01`;
  const start = plusDays(first, -new Date(`${first}T00:00:00Z`).getUTCDay());
  const shift = (n: number) => { const d = new Date(`${first}T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + n); setMonth(d.toISOString().slice(0, 7)); };
  return (
    <Card className="gap-2 overflow-x-auto p-3">
      <div className="flex items-center gap-2"><Button size="sm" variant="outline" onClick={() => shift(-1)}>‹</Button><b>{month}</b><Button size="sm" variant="outline" onClick={() => shift(1)}>›</Button></div>
      <div className="grid min-w-[700px] grid-cols-7 gap-1 text-xs">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <b key={d}>{d}</b>)}
        {Array.from({ length: 42 }, (_, i) => plusDays(start, i)).map((day) => (
          <div key={day} className={`min-h-20 rounded border p-1 ${day.startsWith(month) ? "" : "opacity-40"} ${day === data.today ? "border-blue-500" : ""}`}>
            <span>{Number(day.slice(8))}</span>
            {tickets.filter((t) => t.source_type === "preventive" && t.due_date === day && t.status !== "cancelled").map((t) => (
              <button key={t.id} className="bg-muted mt-1 block w-full rounded px-1 text-left" onClick={() => open(t.id)}>{t.ticket_code} · {label(t.status)}</button>
            ))}
            {data.assets.filter((a) => a.next_pm_at === day && a.status !== "decommissioned" && !data.tickets.some((t) => t.asset_id === a.id && t.due_date === day)).map((a) => (
              <span key={a.id} className="mt-1 block rounded border border-dashed px-1">Due: {a.name}</span>
            ))}
          </div>
        ))}
      </div>
    </Card>
  );
}

function PmCalendar({ data, busy, send, open }: Props) {
  return (
    <>
      <Button size="sm" disabled={busy} onClick={() => send(`${API}/pm-generate`, "POST")}>Generate due PM work orders</Button>
      <Month data={data} tickets={data.tickets} open={open} />
    </>
  );
}

const ASSET_FIELDS: [keyof Asset, string, string][] = [
  ["asset_tag", "Asset tag", "text"], ["name", "Name", "text"], ["location", "Location", "text"], ["serial_number", "Serial no.", "text"], ["vendor_name", "Vendor", "text"],
  ["warranty_until", "Warranty until", "date"], ["pm_interval_days", "PM every (days)", "number"], ["last_pm_at", "Last PM", "date"], ["next_pm_at", "Next PM", "date"],
];
const warranty = (a: Asset, today: string) => (!a.warranty_until ? "None" : a.warranty_until >= today ? "In warranty" : "Expired");

function Assets({ data, busy, send, link }: Props) {
  const [f, setF] = useState({ category: "", warranty: "", location: "" });
  const [edit, setEdit] = useState<Record<string, string> | null>(null);
  const [view, setView] = useState<number | null>(null);
  const where = (a: Asset) => data.rooms.find((r) => r.id === a.room_id)?.room_number ? `Room ${data.rooms.find((r) => r.id === a.room_id)!.room_number}` : a.location ?? "—";
  const history = (a: Asset) => data.tickets.filter((t) => t.asset_id === a.id);
  const cost = (a: Asset) => history(a).reduce((s, t) => s + Number(t.actual_cost ?? 0), 0);
  const list = data.assets.filter((a) => (!f.category || a.category === f.category) && (!f.warranty || warranty(a, data.today) === f.warranty) && where(a).toLowerCase().includes(f.location.toLowerCase()));
  const form = (a?: Asset) => setEdit(a ? Object.fromEntries(Object.entries(a).map(([k, v]) => [k, v === null ? "" : String(v).slice(0, k.endsWith("_at") || k === "warranty_until" ? 10 : 200)])) : { status: "operational" });
  const viewed = data.assets.find((a) => a.id === view);
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Select value={f.category} set={(v) => setF({ ...f, category: v })} all="All categories" options={opts(categories(data))} />
        <Select value={f.warranty} set={(v) => setF({ ...f, warranty: v })} all="Any warranty" options={["In warranty", "Expired", "None"].map((v) => [v, v])} />
        <input className={FIELD} placeholder="Location" value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })} />
        <Button size="sm" onClick={() => form()}>+ New asset</Button>
      </div>
      {edit && (
        <Card className="flex-row flex-wrap items-end gap-2 p-3">
          {ASSET_FIELDS.map(([key, text, type]) => <label key={key} className="grid text-xs">{text}<input className={FIELD} type={type} value={edit[key] ?? ""} onChange={(e) => setEdit({ ...edit, [key]: e.target.value })} /></label>)}
          <Select value={edit.category ?? ""} set={(v) => setEdit({ ...edit, category: v })} all="Category" options={opts(categories(data))} />
          <Select value={edit.room_id ?? ""} set={(v) => setEdit({ ...edit, room_id: v })} all="Not in a room" options={data.rooms.map((r) => [String(r.id), `Room ${r.room_number}`])} />
          <Select value={edit.status ?? ""} set={(v) => setEdit({ ...edit, status: v || "operational" })} all="Status" options={opts(ASSET_STATUSES)} />
          <Button size="sm" disabled={busy || !edit.asset_tag?.trim() || !edit.name?.trim() || !edit.category} onClick={async () => {
            const num = (v?: string) => (v ? Number(v) : null);
            const body = {
              ...Object.fromEntries(ASSET_FIELDS.map(([k]) => [k, edit[k] || null])), asset_tag: edit.asset_tag, name: edit.name, category: edit.category,
              pm_interval_days: num(edit.pm_interval_days), room_id: num(edit.room_id), status: edit.status, ...(edit.id ? { id: Number(edit.id) } : {}),
            };
            if (await send(`${API}/assets`, "POST", body)) setEdit(null);
          }}>Save</Button>
          <Button size="sm" variant="outline" onClick={() => setEdit(null)}>Cancel</Button>
        </Card>
      )}
      <Grid head={["Tag", "Name", "Category", "Location", "Warranty", "Next PM", "Status", "Cost", ""]} rows={list.map((a) => [
        a.asset_tag, a.name, label(a.category), where(a), warranty(a, data.today), a.next_pm_at ?? "—", label(a.status), peso(cost(a)),
        <span key="x" className="flex gap-1"><Button size="sm" variant="outline" onClick={() => form(a)}>Edit</Button><Button size="sm" variant="outline" onClick={() => setView(a.id)}>History</Button></span>,
      ])} />
      {viewed && (
        <Card className="gap-2 p-3 text-sm">
          <b>{viewed.asset_tag} {viewed.name}</b>
          <p>Serial {viewed.serial_number ?? "—"} · Vendor {viewed.vendor_name ?? "—"} · Warranty {viewed.warranty_until?.slice(0, 10) ?? "—"} · PM every {viewed.pm_interval_days ?? "—"} days · Total cost {peso(cost(viewed))}</p>
          {history(viewed).map((t) => <p key={t.id}>{link(t)} {manilaDay(ms(t.created_at))} · {label(t.status)} · {t.description} · {peso(Number(t.actual_cost ?? 0))}</p>)}
          {!history(viewed).length && <p className="text-muted-foreground">No service history yet.</p>}
        </Card>
      )}
    </>
  );
}

/** Nights lost times the room type's list price. */
function oooRows(data: Workspace, from: string, to: string) {
  return [...oooNights(data, from, to)].map(([id, nights]) => {
    const room = data.rooms.find((r) => r.id === id);
    const price = Number(data.types.find((t) => t.id === room?.type_id)?.price ?? 0);
    return [room?.room_number ?? String(id), String(room?.floor_number ?? "—"), String(nights), String(nights * price)];
  });
}

function Range({ from, to, set }: { from: string; to: string; set: (from: string, to: string) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      From<input type="date" className={FIELD} value={from} onChange={(e) => e.target.value && set(e.target.value, to)} />
      to<input type="date" className={FIELD} value={to} onChange={(e) => e.target.value && set(from, e.target.value)} />
    </div>
  );
}

function OooRegister({ data, link }: Props) {
  const [r, setR] = useState({ from: `${data.today.slice(0, 7)}-01`, to: data.today });
  const active = data.tickets.filter((t) => t.blocks_availability && isActive(t));
  return (
    <>
      <h3 className="font-bold">Active blocks</h3>
      <Grid head={["Room", "Ticket", "Priority", "Status", "State", "ETA"]} rows={active.map((t) => [
        t.location_label, link(t), label(t.priority), label(t.status), data.rooms.find((x) => x.id === t.room_id)?.is_ooo ? "Out of Order" : "Waiting for check-out", t.eta?.replace("T", " ") ?? "—",
      ])} />
      <Range from={r.from} to={r.to} set={(from, to) => setR({ from, to })} />
      <Report title="OOO impact" name="ooo-impact" head={["Room", "Floor", "Nights lost", "Lost revenue (list price)"]} rows={oooRows(data, r.from, r.to)} />
    </>
  );
}

function Reports({ data, link, who }: Props) {
  const [f, setF] = useState({ from: `${data.today.slice(0, 4)}-01-01`, to: data.today, floor: "", type: "", category: "" });
  const [roomId, setRoomId] = useState<number | null>(null);
  const inRange = data.tickets.filter((t) => {
    const day = manilaDay(ms(t.created_at));
    const room = data.rooms.find((r) => r.id === t.room_id);
    return day >= f.from && day <= f.to && t.status !== "cancelled" && (!f.category || t.category === f.category)
      && (!f.floor || String(room?.floor_number) === f.floor) && (!f.type || String(room?.type_id) === f.type);
  });
  const count = (key: (t: Ticket) => string | null) => {
    const out = new Map<string, number>();
    inRange.forEach((t) => { const k = key(t); if (k) out.set(k, (out.get(k) ?? 0) + 1); });
    return [...out].sort((a, b) => b[1] - a[1]);
  };
  const floors = [...new Set(data.rooms.map((r) => r.floor_number).filter((n) => n !== null))].map((n) => [String(n), `Floor ${n}`] as [string, string]);
  const hours = (v: number | null) => (v === null ? "—" : duration(v));
  const months = [...new Set(inRange.map((t) => manilaDay(ms(t.created_at)).slice(0, 7)))].sort();
  const heat = (floor: string, category: string) => inRange.filter((t) => t.category === category && String(data.rooms.find((r) => r.id === t.room_id)?.floor_number) === floor).length;
  const peak = Math.max(1, ...floors.flatMap(([n]) => categories(data).map((c) => heat(n, c))));
  const roomRows = count((t) => (t.room_id ? String(t.room_id) : null));
  const roomNo = (id: number) => data.rooms.find((r) => r.id === id)?.room_number ?? String(id);
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Range from={f.from} to={f.to} set={(from, to) => setF({ ...f, from, to })} />
        <Select value={f.floor} set={(v) => setF({ ...f, floor: v })} all="All floors" options={floors} />
        <Select value={f.type} set={(v) => setF({ ...f, type: v })} all="All room types" options={data.types.map((t) => [String(t.id), t.name])} />
        <Select value={f.category} set={(v) => setF({ ...f, category: v })} all="All categories" options={opts(categories(data))} />
      </div>
      <Report title="MTTR and SLA compliance" name="mttr-sla" head={["Priority", "Tickets", "Resolved", "MTTR", "Target (h)", "Within SLA"]} rows={PRIORITIES.map((p) => {
        const all = inRange.filter((t) => t.priority === p && t.source_type !== "preventive");
        const done = all.filter((t) => t.resolved_at);
        const ok = done.filter((t) => elapsedHours(t, 0) <= slaHours(data, p));
        return [label(p), String(all.length), String(done.length), hours(mttr(all)), String(slaHours(data, p)), pct(done.length ? (ok.length / done.length) * 100 : null)];
      })} />
      <Report title="OOO room-nights and lost revenue" name="ooo-room-nights" head={["Room", "Floor", "Nights lost", "Lost revenue (list price)"]} rows={oooRows(data, f.from, f.to)} />
      <Report title="Asset warranty and maintenance cost ledger" name="asset-ledger" head={["Tag", "Name", "Category", "Serial", "Vendor", "Warranty until", "PM days", "Tickets", "Cost"]} rows={data.assets.filter((a) => !f.category || a.category === f.category).map((a) => {
        const h = data.tickets.filter((t) => t.asset_id === a.id);
        return [a.asset_tag, a.name, label(a.category), a.serial_number ?? "", a.vendor_name ?? "", a.warranty_until?.slice(0, 10) ?? "", String(a.pm_interval_days ?? ""), String(h.length), String(h.reduce((s, t) => s + Number(t.actual_cost ?? 0), 0))];
      })} />
      <Report title="PM completion schedule" name="pm-compliance" head={["Ticket", "Location", "Due", "Status", "Completed", "On time", "Technician"]} rows={data.tickets.filter((t) => t.source_type === "preventive" && t.due_date && t.due_date >= f.from && t.due_date <= f.to).map((t) => {
        const done = t.resolved_at ? manilaDay(ms(t.resolved_at)) : "";
        return [t.ticket_code, t.location_label, t.due_date!, label(t.status), done, done ? (done <= t.due_date! ? "Yes" : "No") : t.due_date! < data.today ? "Overdue" : "—", who(t.assigned_to)];
      })} />
      <h3 className="font-bold">Room repair history</h3>
      <Grid head={["Room", "Work orders", "Recurring issues", "Parts cost", ""]} rows={roomRows.map(([id, n]) => {
        const mine = inRange.filter((t) => t.room_id === Number(id));
        const recurring = new Set(mine.filter((t) => mine.filter((o) => o.category === t.category).length > 1).map((t) => t.category)).size;
        const parts = data.parts.filter((p) => mine.some((t) => t.id === p.work_order_id)).reduce((s, p) => s + Number(p.total_cost), 0);
        return [roomNo(Number(id)), n, recurring, peso(parts), <Button key="v" size="sm" variant="outline" onClick={() => setRoomId(Number(id))}>View</Button>];
      })} />
      {roomId !== null && (
        <Card className="gap-1 p-3 text-sm">
          <b>Room {roomNo(roomId)}</b>
          {inRange.filter((t) => t.room_id === roomId).map((t) => <p key={t.id}>{link(t)} {manilaDay(ms(t.created_at))} · {label(t.category)} · {label(t.status)} · {t.description}</p>)}
        </Card>
      )}
      <div className="grid gap-3 lg:grid-cols-3">
        <Bars title="Category Pareto" data={count((t) => label(t.category))} />
        <Bars title="Defects by floor" data={count((t) => { const r = data.rooms.find((x) => x.id === t.room_id); return r ? `Floor ${r.floor_number}` : null; })} />
        <Bars title="Technician workload" data={count((t) => (t.assigned_to ? who(t.assigned_to) : null))} />
      </div>
      <Bars title="MTTR trend (hours, by month reported)" data={months.flatMap((m) => {
        const v = mttr(inRange.filter((t) => manilaDay(ms(t.created_at)).startsWith(m)));
        return v === null ? [] : [[m, Math.round(v * 10) / 10] as [string, number]];
      })} />
      <h3 className="font-bold">Floor defect heatmap</h3>
      <Grid head={["Floor", ...categories(data).map(label)]} rows={floors.map(([n, name]) => [name, ...categories(data).map((c) => {
        const count = heat(n, c);
        return <span key={c} className="block rounded px-2 py-1 text-center" style={{ backgroundColor: count ? `rgba(239,68,68,${0.15 + (count / peak) * 0.55})` : undefined }}>{count}</span>;
      })])} />
      <Grid head={["Technician", "Resolved", "MTTR"]} rows={[...new Set(inRange.map((t) => t.assigned_to).filter((id) => id))].map((id) => {
        const mine = inRange.filter((t) => t.assigned_to === id);
        return [who(id), mine.filter((t) => t.resolved_at).length, hours(mttr(mine))];
      })} />
    </>
  );
}

function Policies({ data, busy, send }: Props) {
  const [sla, setSla] = useState<Record<string, string>>({});
  const [part, setPart] = useState({ code: "", value: "" });
  const [category, setCategory] = useState("");
  const custom = data.policies.filter((p) => p.kind === "category" && Number(p.value) === 1);
  const save = (kind: string, code: string, value: number) => send(`${API}/policies`, "POST", { kind, code, value });
  return (
    <>
      <h3 className="font-bold">Priority SLAs (hours to resolve)</h3>
      <Grid head={["Priority", "Hours", "New value"]} rows={PRIORITIES.map((p) => [label(p), slaHours(data, p),
        <span key="x" className="flex gap-2"><input className={`${FIELD} w-24`} type="number" min="0" value={sla[p] ?? ""} onChange={(e) => setSla({ ...sla, [p]: e.target.value })} />
          <Button size="sm" disabled={busy || !(Number(sla[p]) > 0)} onClick={() => save("sla", p, Number(sla[p]))}>Save</Button></span>,
      ])} />
      <h3 className="font-bold">Parts catalog</h3>
      <div className="flex flex-wrap gap-2">
        <input className={FIELD} placeholder="Part name" value={part.code} onChange={(e) => setPart({ ...part, code: e.target.value })} />
        <input className={`${FIELD} w-32`} type="number" min="0" placeholder="Unit cost" value={part.value} onChange={(e) => setPart({ ...part, value: e.target.value })} />
        <Button size="sm" disabled={busy || !part.code.trim() || part.value === ""} onClick={async () => { if (await save("part", part.code, Number(part.value))) setPart({ code: "", value: "" }); }}>Save part</Button>
      </div>
      <Grid head={["Part", "Unit cost"]} rows={data.policies.filter((p) => p.kind === "part").map((p) => [p.code, peso(Number(p.value))])} />
      <h3 className="font-bold">Asset categories</h3>
      <p className="text-muted-foreground text-sm">Built in: {CATEGORIES.map(label).join(", ")}.</p>
      <div className="flex flex-wrap gap-2">
        <input className={FIELD} placeholder="New category" value={category} onChange={(e) => setCategory(e.target.value)} />
        <Button size="sm" disabled={busy || !category.trim()} onClick={async () => { if (await save("category", category, 1)) setCategory(""); }}>Add category</Button>
      </div>
      <Grid head={["Added category", ""]} rows={custom.map((p) => [label(p.code), <Button key="x" size="sm" variant="outline" disabled={busy} onClick={() => save("category", p.code, 0)}>Remove</Button>])} />
      <p className="text-muted-foreground text-sm">PM schedules are set per asset in the Asset Registry.</p>
    </>
  );
}
