"use client";

import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { BellRing, Car, PlugZap, Receipt } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { fee, label, PAGES, seed, type PageKey, type Rate, type Store, type Ticket, type Zone } from "./data";

const KEY = "hos-valet-v2";
const now = () => Date.now();
const SELECT = "border-input bg-background h-9 rounded-md border px-3 text-sm";
const peso = (n: number) => `₱${n.toLocaleString("en-PH")}`;
const time = (n: number) => new Date(n).toLocaleString("en-PH", { dateStyle: "short", timeStyle: "short" });
const mins = (a: number, b = Date.now()) => Math.floor((b - a) / 60000);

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

export default function ValetParkingModule({ page }: { page: PageKey }) {
  const [store, setStore] = useState<Store | null>(null);
  const [query, setQuery] = useState("");
  const [zoneF, setZoneF] = useState("");
  const [statusF, setStatusF] = useState("");
  const [rateF, setRateF] = useState("");
  const [msg, setMsg] = useState("");
  const [photo, setPhoto] = useState("");
  const [staff, setStaff] = useState("");
  const [navSearch, setNavSearch] = useState("");
  const [apiError, setApiError] = useState("");
  const [live, setLive] = useState(false);
  const [, setTick] = useState(0);

  const loadWorkspace = useCallback(async () => {
    setApiError("");
    try {
      const res = await fetch("/api/hos/valet-parking", { cache: "no-store" });
      if (res.ok) {
        const json = (await res.json()) as { source?: string; reason?: string; data?: Store };
        if (json.data && json.source === "directus") { setLive(true); setStore(json.data); return; }
        setApiError(`Sample mode: ${json.reason ?? "Directus is not available"}. Changes stay in this browser only.`);
      } else if (res.status !== 401) {
        setApiError("Could not reach valet server; showing local data.");
      }
    } catch {
      setApiError("Could not reach valet server; showing local data.");
    }
    setLive(false);
    let data: Store | null = null;
    try { data = JSON.parse(localStorage.getItem(KEY) ?? "null"); } catch { /* use sample data */ }
    setStore(data ?? seed());
  }, []);

  useEffect(() => {
    const load = setTimeout(() => { void loadWorkspace(); }, 0);
    const timer = setInterval(() => setTick((n) => n + 1), 15000);
    return () => { clearTimeout(load); clearInterval(timer); };
  }, [loadWorkspace]);

  if (!store) return <p className="text-muted-foreground p-6 text-sm">Loading…</p>;
  const { zones, tickets, logs, stays } = store;
  const open = tickets.filter((t) => t.status !== "checked_out");
  const zoneOf = (id: number) => zones.find((z) => z.id === id) as Zone;

  // Sample mode keeps data in this browser. Live mode never uploads the whole store.
  const save = (next: Store) => {
    setStore(next);
    if (live) return;
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { setMsg("Could not save in this browser."); }
  };
  // Live mode: ask the server to do the change, then reload what Directus really holds.
  const send = async (path: string, method: string, body?: unknown) => {
    try {
      const res = await fetch(`/api/hos/valet-parking${path}`, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) { setMsg(json.error ?? "Could not save."); return false; }
    } catch { setMsg("Could not reach the server."); return false; }
    await loadWorkspace();
    return true;
  };
  const patchZone = (body: Record<string, unknown>) => {
    if (!live) return;
    void fetch("/api/hos/valet-parking/zones", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      .then(async (res) => { if (!res.ok) { const j = (await res.json().catch(() => ({}))) as { error?: string }; setMsg(j.error ?? "Could not save the zone."); await loadWorkspace(); } })
      .catch(() => setMsg("Could not reach the server."));
  };
  const update = (t: Ticket, patch: Partial<Ticket>, action: string, by = staff || "Valet") =>
    save({ stays, zones, tickets: tickets.map((x) => (x.id === t.id ? { ...x, ...patch } : x)), logs: [{ at: now(), ticket: t.id, action, by }, ...logs] });

  const move = (t: Ticket, status: Ticket["status"]) => {
    if (status === "checked_out" && t.rate !== "complimentary" && !t.settled) return setMsg(`${t.id}: settle or waive the fee in Billing first.`);
    setMsg("");
    if (live) { void send(`/tickets/${t.dbId}/status`, "PATCH", { status }); return; }
    update(t, { status, ...(status === "retrieval_requested" && { requestedAt: now(), lobbyAt: undefined }), ...(status === "at_lobby" && { lobbyAt: now() }) }, label(status));
  };
  const actions = (t: Ticket) => {
    const next: [string, Ticket["status"]][] =
      t.status === "parked" ? [["Request car", "retrieval_requested"], ["Check out", "checked_out"]]
        : t.status === "retrieval_requested" ? [["Car at lobby", "at_lobby"]]
          : t.status === "at_lobby" ? [["Guest drove out", "out_temporary"], ["Check out", "checked_out"]]
            : t.status === "out_temporary" ? [["Re-park", "parked"], ["Check out", "checked_out"]] : [];
    return <div className="flex gap-2">{next.map(([text, s]) => <Button key={s} size="sm" variant="outline" onClick={() => move(t, s)}>{text}</Button>)}</div>;
  };

  const checkIn = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = Object.fromEntries(new FormData(form)) as Record<string, string>;
    const plate = f.plate.trim().toUpperCase(), hook = f.hook.trim().toUpperCase();
    const zone = zoneOf(Number(f.zone)), slot = Number(f.slot), rate = f.rate as Rate;
    if (open.some((t) => t.plate === plate)) return setMsg("That plate already has an open ticket.");
    if (open.some((t) => t.hook === hook)) return setMsg("That key hook is in use.");
    if (slot > zone.total) return setMsg(`${zone.name} has only ${zone.total} slots.`);
    if (open.some((t) => t.zone === zone.id && t.slot === slot)) return setMsg("That slot is taken.");
    if (rate === "overnight_folio" && !f.room.trim()) return setMsg("Overnight folio needs a room number.");
    if (rate === "complimentary" && !f.approver.trim()) return setMsg("Complimentary parking needs an approver.");
    const stay = stays.find((s) => s.room === f.room.trim() && s.status === "Checked In");
    if (zone.active === false) return setMsg(`${zone.name} is closed.`);
    if (rate === "overnight_folio" && !stay) return setMsg("Overnight folio needs a checked-in room.");
    if (rate === "complimentary" && stay?.tier !== "Gold" && !/supervisor|manager/i.test(f.approver)) return setMsg("Complimentary needs a Supervisor or Manager as approver, or a Gold guest.");
    if (live) {
      void send("/tickets", "POST", { plate_number: plate, vehicle_desc: f.car, guest_name: f.guest, room_number: f.room.trim(), zone_id: zone.id, slot_code: slot, key_hook_no: hook, rate_type: rate, damage_notes: f.damage })
        .then((ok) => { if (ok) { form.reset(); setPhoto(""); setMsg("Vehicle checked in."); } });
      return;
    }
    const id = `VLT-${String(tickets.length + 1).padStart(4, "0")}`;
    const t: Ticket = { id, plate, hook, slot, rate, zone: zone.id, car: f.car, guest: f.guest, room: f.room.trim(), damage: f.damage, approver: f.approver, photo, status: "parked", parkedAt: now() };
    save({ stays, zones, tickets: [...tickets, t], logs: [{ at: now(), ticket: id, action: "checked in", by: staff || "Valet" }, ...logs] });
    form.reset(); setPhoto(""); setMsg(`${id} checked in.`);
  };

  const settle = (e: FormEvent<HTMLFormElement>, t: Ticket) => {
    e.preventDefault();
    const waive = (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "waived";
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    if (waive && (!f.reason.trim() || !f.approver.trim())) return setMsg("A waiver needs a reason and an approver.");
    setMsg("");
    if (live) { void (waive ? send(`/tickets/${t.dbId}/waive`, "POST", { reason: f.reason, approver: f.approver }) : send(`/tickets/${t.dbId}/post-charge`, "POST")); return; }
    update(t, { settled: waive ? "waived" : "paid", amount: fee(t, zoneOf(t.zone)), settledAt: now(), reason: f.reason, approver: f.approver }, waive ? "fee waived" : "fee posted", waive ? f.approver : "Front Desk");
  };

  const setZone = (id: number, key: keyof Zone, v: number) => {
    const safeVal = Math.max(0, v);
    save({ stays, tickets, logs, zones: zones.map((z) => (z.id === id ? { ...z, [key]: safeVal } : z)) });
    patchZone({ id, [key]: safeVal });
  };

  const used = (z: Zone) => open.filter((t) => t.zone === z.id).length;
  const total = zones.reduce((n, z) => n + z.total, 0), ev = zones.reduce((n, z) => n + z.ev, 0);
  const evUsed = open.filter((t) => t.slot <= zoneOf(t.zone).ev).length;
  const queue = open.filter((t) => t.status === "retrieval_requested").sort((a, b) => a.requestedAt! - b.requestedAt!);
  const late = queue.filter((t) => mins(t.requestedAt!) >= 7).length;
  const unbilled = open.filter((t) => t.rate === "overnight_folio" && !t.settled).length;
  const cards = [
    { title: "Available bays", value: total - open.length, note: `${open.length} of ${total} occupied`, pct: ((total - open.length) / (total || 1)) * 100, pill: "Open", Icon: Car, tone: "from-blue-500/15 text-blue-600" },
    { title: "EV bays free", value: ev - evUsed, note: `${evUsed} of ${ev} in use`, pct: ((ev - evUsed) / (ev || 1)) * 100, pill: "Charging", Icon: PlugZap, tone: "from-emerald-500/15 text-emerald-600" },
    { title: "Cars requested", value: queue.length, note: `${late} waiting 7 minutes or more`, pct: queue.length ? (late / queue.length) * 100 : 0, pill: late ? "SLA breach" : "On time", Icon: BellRing, tone: late ? "from-rose-500/15 text-rose-600" : "from-orange-500/15 text-orange-600" },
    { title: "Unbilled overnight", value: unbilled, note: "Cars not yet charged or waived", pct: (unbilled / (open.length || 1)) * 100, pill: "Billing", Icon: Receipt, tone: "from-rose-500/15 text-rose-600" },
  ];

  const q = query.toLowerCase();
  const shown = open.filter((t) =>
    `${t.plate} ${t.id} ${t.hook} ${t.room} ${t.guest}`.toLowerCase().includes(q) &&
    (!zoneF || t.zone === Number(zoneF)) && (!statusF || t.status === statusF) && (!rateF || t.rate === rateF));
  const pick = (value: string, set: (v: string) => void, all: string, opts: string[][]) => (
    <select className={SELECT} value={value} onChange={(e) => set(e.target.value)} aria-label={all}>
      <option value="">{all}</option>{opts.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
    </select>
  );
  const place = (t: Ticket) => `${zoneOf(t.zone).name}, slot ${t.slot}`;
  const overnight = tickets.filter((t) => t.rate === "overnight_folio");
  const capture = Math.round((overnight.filter((t) => t.settled).length / (overnight.length || 1)) * 100);
  const days = [...new Set(tickets.filter((t) => t.settled === "paid").map((t) => new Date(t.settledAt!).toLocaleDateString("en-PH")))];
  const done = tickets.filter((t) => t.lobbyAt && t.requestedAt);

  const pageLinks = (Object.entries(PAGES) as [PageKey, string][]).filter(([k, title]) => {
    const term = navSearch.trim().toLowerCase();
    return !term || title.toLowerCase().includes(term) || k.toLowerCase().includes(term);
  });

  return (
    <div className="h-full space-y-4 overflow-y-auto p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
        <div className="flex flex-wrap gap-1.5">
          {pageLinks.map(([key, title]) => (
            <Button key={key} asChild size="sm" variant={page === key ? "default" : "outline"}>
              <Link href={`/hos/valet-parking/${key}`}>{title}</Link>
            </Button>
          ))}
        </div>
        <Input
          className="h-8 max-w-[220px] text-xs"
          placeholder="Search valet views..."
          value={navSearch}
          onChange={(e) => setNavSearch(e.target.value)}
          aria-label="Search valet views"
        />
      </div>
      {apiError && (
        <div className="bg-muted flex items-center justify-between gap-2 rounded-md px-3 py-2 text-xs">
          <span>{apiError}</span>
          <Button size="sm" variant="outline" onClick={() => void loadWorkspace()}>Retry</Button>
        </div>
      )}
      {live && zones.length === 0 && <p className="bg-muted rounded-md px-3 py-2 text-xs">Connected to Directus, but there are no parking zones yet. Add them in the parking_zones_hos table.</p>}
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
      <Input className="max-w-xs" placeholder="Staff on duty (your name)" value={staff} onChange={(e) => setStaff(e.target.value)} />
      {msg && <p role="status" className="bg-muted rounded-md px-3 py-2 text-sm">{msg}</p>}

      {page === "lot-map" && zones.map((z) => {
        const pct = Math.round((used(z) / (z.total || 1)) * 100);
        return (
          <Card key={z.id} className="py-4"><CardContent className="space-y-3 px-4">
            <div className="flex justify-between text-sm font-semibold"><span>{z.name}</span><span className={pct >= 90 ? "text-rose-600" : ""}>{pct}% full{pct >= 90 && ", near capacity"}</span></div>
            <div className="bg-muted h-2 rounded-full"><div className={`h-full rounded-full ${pct >= 90 ? "bg-rose-500" : "bg-blue-500"}`} style={{ width: `${pct}%` }} /></div>
            <p className="text-muted-foreground text-xs">EV chargers in use: {open.filter((t) => t.zone === z.id && t.slot <= z.ev).length} of {z.ev}</p>
            <div className="flex flex-wrap gap-2">
              {Array.from({ length: z.total }, (_, i) => {
                const t = open.find((x) => x.zone === z.id && x.slot === i + 1);
                return <Button key={i} size="sm" variant={t ? "default" : "outline"} onClick={() => setMsg(t ? `Slot ${i + 1}: ${t.plate}, ${t.guest}, hook ${t.hook}, ${label(t.status)}` : `Slot ${i + 1} is free.`)}>{i + 1}{i < z.ev && " ⚡"}</Button>;
              })}
            </div>
          </CardContent></Card>
        );
      })}

      {page === "check-in" && (
        <Card><CardContent>
          <form onSubmit={checkIn} className="grid gap-3 sm:grid-cols-2">
            <Input name="plate" placeholder="Plate number" required />
            <Input name="car" placeholder="Make, model, color" required />
            <Input name="guest" placeholder="Guest name" required />
            <Input name="room" placeholder="Room number" />
            <select name="zone" className={SELECT} aria-label="Zone">{zones.filter((z) => z.active !== false).map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}</select>
            <Input name="slot" type="number" min={1} placeholder="Slot number" required />
            <Input name="hook" placeholder="Key hook number" required />
            <select name="rate" className={SELECT} aria-label="Rate type">{["overnight_folio", "complimentary", "hourly_visitor", "event_pass"].map((r) => <option key={r} value={r}>{label(r)}</option>)}</select>
            <Input name="damage" placeholder="Existing scratches or damage" />
            <Input name="approver" placeholder="Approver with role, e.g. Ana, Concierge Supervisor" />
            <Input type="file" accept="image/*" aria-label="Damage photo" onChange={(e) => { const file = e.target.files?.[0]; if (!file) return setPhoto(""); if (file.size > 500_000) return setMsg("Use a photo under 500 KB."); const reader = new FileReader(); reader.onload = () => setPhoto(String(reader.result)); reader.readAsDataURL(file); }} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {photo && <img src={photo} alt="Damage preview" className="h-24 rounded-md" />}
            <Button type="submit" className="sm:col-span-2">Check in vehicle</Button>
          </form>
        </CardContent></Card>
      )}

      {page === "tickets" && (<>
        <div className="flex flex-wrap gap-2">
          <Input className="max-w-xs" placeholder="Plate, ticket, key hook, room or guest" value={query} onChange={(e) => setQuery(e.target.value)} />
          {pick(zoneF, setZoneF, "All zones", zones.map((z) => [String(z.id), z.name]))}
          {pick(statusF, setStatusF, "All statuses", ["parked", "retrieval_requested", "at_lobby", "out_temporary"].map((s) => [s, label(s)]))}
          {pick(rateF, setRateF, "All rates", ["overnight_folio", "complimentary", "hourly_visitor", "event_pass"].map((s) => [s, label(s)]))}
        </div>
        <Grid head={["Ticket", "Plate and car", "Guest", "Location", "Key", "Status", "Actions"]} rows={shown.map((t) => [t.id, <div key="c">{t.plate}<p className="text-muted-foreground text-xs">{t.car}{t.damage && `. ${t.damage}`}</p>{t.photo && <a className="text-xs underline" href={t.photo} download={`${t.id}-damage`}>Damage photo</a>}</div>, `${t.guest} ${t.room}`, place(t), t.hook, <Badge key="s" variant="secondary">{label(t.status)}</Badge>, actions(t)])} />
      </>)}

      {page === "retrieval" && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span>Guest request (simulated):</span>
          {open.filter((t) => t.status === "parked" && t.room).map((t) => <Button key={t.id} size="sm" variant="outline" onClick={() => move(t, "retrieval_requested")}>Room {t.room}: request my car</Button>)}
        </div>
      )}
      {page === "retrieval" && <Grid head={["Ticket", "Plate", "Guest", "Location", "Key", "Waiting", "Actions"]} rows={queue.map((t) => [t.id, t.plate, t.guest, place(t), t.hook, <span key="w" className={mins(t.requestedAt!) >= 7 ? "font-bold text-rose-600" : ""}>{mins(t.requestedAt!)} min</span>, actions(t)])} />}

      {page === "billing" && <Grid head={["Ticket", "Plate", "Room", "Rate", "Amount", "Settlement"]} rows={open.filter((t) => t.rate !== "complimentary").map((t) => [t.id, t.plate, t.room || "Walk-in", label(t.rate), peso(t.amount ?? fee(t, zoneOf(t.zone))),
        t.settled ? <Badge key="b" variant="secondary">{t.settled}</Badge> : (
          <form key="f" onSubmit={(e) => settle(e, t)} className="flex gap-2">
            <Button size="sm" type="submit" value="paid">{t.room ? "Post to folio" : "Collect payment"}</Button>
            <Input name="reason" placeholder="Waiver reason" /><Input name="approver" placeholder="Approver" />
            <Button size="sm" variant="outline" type="submit" value="waived">Waive</Button>
          </form>)])} />}

      {page === "zones" && <Grid head={["Zone", "Total slots", "EV slots", "Hourly rate", "Overnight rate", "Status"]} rows={zones.map((z) => [z.name, ...(["total", "ev", "hourly", "overnight"] as const).map((k) => <Input key={k} type="number" min={0} className="w-28" aria-label={`${z.name} ${k}`} value={z[k]} onChange={(e) => setZone(z.id, k, Number(e.target.value))} />), <Button key="a" size="sm" variant="outline" onClick={() => {
        if (used(z)) return setMsg("Move the parked cars before closing this zone.");
        const nextActive = z.active === false;
        save({ stays, tickets, logs, zones: zones.map((x) => (x.id === z.id ? { ...x, active: nextActive } : x)) });
        patchZone({ id: z.id, active: nextActive });
      }}>{z.active === false ? "Closed" : "Open"}</Button>])} />}

      {page === "reports" && (<>
        <p className="text-sm font-semibold">Overnight capture rate: {capture}% (target 100%)</p>
        <h2 className="font-semibold">Daily revenue</h2>
        <Grid head={["Date", "Charges", "Revenue"]} rows={days.map((day) => { const paid = tickets.filter((t) => t.settled === "paid" && new Date(t.settledAt!).toLocaleDateString("en-PH") === day); return [day, paid.length, peso(paid.reduce((n, t) => n + (t.amount ?? 0), 0))]; })} />
        <h2 className="font-semibold">Peak arrival and retrieval hours</h2>
        {([["Arrivals", "checked in"], ["Retrievals", "retrieval requested"]] as const).map(([name, action]) => (
          <div key={action} className="space-y-1">
            <p className="text-xs">{name}</p>
            <div className="grid grid-cols-12 gap-1">
              {Array.from({ length: 24 }, (_, hour) => {
                const n = logs.filter((l) => l.action === action && new Date(l.at).getHours() === hour).length;
                return <div key={hour} title={`${hour}:00, ${n}`} className={`rounded p-1 text-center text-xs ${n > 2 ? "bg-blue-600 text-white" : n ? "bg-blue-500/30" : "bg-muted"}`}>{hour}h<br />{n}</div>;
              })}
            </div>
          </div>
        ))}
        <h2 className="font-semibold">Occupancy and revenue by zone</h2>
        <Grid head={["Zone", "Occupied", "Revenue"]} rows={zones.map((z) => [z.name, `${used(z)} of ${z.total}`, peso(tickets.filter((t) => t.zone === z.id && t.settled === "paid").reduce((n, t) => n + (t.amount ?? 0), 0))])} />
        <h2 className="font-semibold">Retrieval time</h2>
        <Grid head={["Ticket", "Plate", "Minutes", "Within 7 minutes"]} rows={done.map((t) => [t.id, t.plate, mins(t.requestedAt!, t.lobbyAt), mins(t.requestedAt!, t.lobbyAt) <= 7 ? "Yes" : "No"])} />
        <h2 className="font-semibold">Waivers and complimentary</h2>
        <Grid head={["Ticket", "Reason", "Approver"]} rows={tickets.filter((t) => t.settled === "waived" || t.rate === "complimentary").map((t) => [t.id, t.reason || "Complimentary", t.approver])} />
        <h2 className="font-semibold">Unclaimed vehicles (over 24 hours)</h2>
        <Grid head={["Ticket", "Plate", "Parked"]} rows={open.filter((t) => mins(t.parkedAt) > 1440).map((t) => [t.id, t.plate, time(t.parkedAt)])} />
      </>)}

      {page === "alerts" && (<>
        <h2 className="font-semibold">Active alerts</h2>
        <Grid head={["Alert", "Detail"]} rows={[
          ...queue.filter((t) => mins(t.requestedAt!) >= 7).map((t) => ["Retrieval SLA breach", `${t.plate}, waiting ${mins(t.requestedAt!)} min`]),
          ...zones.filter((z) => used(z) / (z.total || 1) >= 0.9).map((z) => ["Zone near capacity", `${z.name}, ${used(z)} of ${z.total}`]),
          ...open.filter((t) => stays.some((s) => s.room === t.room && s.status === "Checked Out")).map((t) => ["Checked-out guest still parked", `${t.plate}, room ${t.room}`]),
        ]} />
        <h2 className="font-semibold">Front Desk departure check (simulated)</h2>
        <Grid head={["Room", "Guest", "Status", "Action"]} rows={stays.map((s) => {
          const car = open.find((t) => t.room === s.room);
          return [s.room, s.guest, s.status, s.status === "Checked In" ? <Button key="b" size="sm" variant="outline" onClick={() => {
            save({ zones, tickets, logs, stays: stays.map((x) => (x.room === s.room ? { ...x, status: "Checked Out" } : x)) });
            setMsg(car ? `Warning: room ${s.room} still has ${car.plate} parked (${car.id}).` : `Room ${s.room} checked out. No parked car.`);
          }}>Check out guest</Button> : ""];
        })} />
      </>)}

      {page === "custody-log" && <Grid head={["Time", "Ticket", "Action", "By"]} rows={logs.map((l) => [time(l.at), l.ticket, l.action, l.by])} />}
    </div>
  );
}
