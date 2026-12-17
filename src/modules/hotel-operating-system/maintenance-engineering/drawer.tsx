"use client";

/* eslint-disable @next/next/no-img-element */
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { label, ms, duration, elapsedHours, type Ticket, type Workspace } from "./shared";
import { Chip, FIELD, TONE } from "./ui";

export type Send = (url: string, method: string, body?: unknown) => Promise<boolean>;
const when = (v: string | null) => (v ? new Date(ms(v)).toLocaleString("en-PH", { timeZone: "Asia/Manila" }) : "—");

/** Shrinks the photo in the browser so the saved text stays small. */
function shrink(file: File) {
  return new Promise<string>((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      // A plain database Text column holds 65,535 bytes, so keep shrinking until the photo fits.
      const canvas = document.createElement("canvas");
      let size = 800;
      let data = "";
      do {
        const scale = Math.min(1, size / Math.max(img.width, img.height));
        canvas.width = img.width * scale; canvas.height = img.height * scale;
        canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
        data = canvas.toDataURL("image/jpeg", 0.6);
        size *= 0.8;
      } while (data.length > 60_000);
      URL.revokeObjectURL(url);
      resolve(data);
    };
    img.onerror = () => reject(new Error("Not an image"));
    img.src = url;
  });
}

export function Drawer({ ticket: t, data, now, busy, send, close }: { ticket: Ticket; data: Workspace; now: number; busy: boolean; send: Send; close: () => void }) {
  const [tech, setTech] = useState(t.assigned_to ? String(t.assigned_to) : "");
  const [notes, setNotes] = useState("");
  const [note, setNote] = useState("");
  const [contractor, setContractor] = useState("");
  const [labor, setLabor] = useState("");
  const [part, setPart] = useState({ name: "", qty: "1", cost: "" });
  const [photos, setPhotos] = useState<{ id: number; data_url: string }[]>([]);
  const url = `/api/hos/maintenance-engineering/${t.id}`;
  const closed = t.status === "verified" || t.status === "cancelled";
  const act = (action: string, extra: object = {}) => send(url, "PATCH", { action, ...extra });
  const name = (id: number | null) => (id ? data.staff.find((s) => s.id === id)?.name ?? `User ${id}` : "—");

  const loadPhotos = useCallback(async () => {
    const res = await fetch(url, { cache: "no-store" });
    if (res.ok) setPhotos((await res.json()).data);
  }, [url]);
  useEffect(() => { const id = setTimeout(loadPhotos, 0); return () => clearTimeout(id); }, [loadPhotos]);

  const parts = data.parts.filter((p) => p.work_order_id === t.id);
  const history = data.audit.filter((a) => a.work_order_id === t.id || (a.action === "ooo_end" && a.detail?.split(", ").includes(t.ticket_code)));
  const catalog = data.policies.filter((p) => p.kind === "part");
  const room = data.rooms.find((r) => r.id === t.room_id);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={close}>
      <aside className="bg-background h-full w-full max-w-xl space-y-4 overflow-y-auto p-4 text-sm shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold">{t.ticket_code}</h2>
            <p>{t.location_label} · {label(t.category)} · {label(t.source_type)}</p>
          </div>
          <Button size="sm" variant="outline" onClick={close}>Close</Button>
        </div>
        <div className="flex flex-wrap gap-2">
          <Chip tone={TONE[t.priority]}>{label(t.priority)}</Chip><Chip>{label(t.status)}</Chip><Chip>{duration(elapsedHours(t, now))}</Chip>
          {t.blocks_availability && !closed && <Chip tone="bg-rose-600 text-white">{room?.is_ooo ? "Blocks Inventory" : "Block waiting for check-out"}</Chip>}
        </div>
        <p>{t.description}</p>
        <p className="text-muted-foreground">
          Reported by {name(t.reported_by)} on {when(t.created_at)} · Technician {name(t.assigned_to)} · Started {when(t.started_at)} · Resolved {when(t.resolved_at)} · Verified {when(t.verified_at)}
        </p>
        <p>Estimated ₱{Number(t.estimated_cost ?? 0)} · Actual ₱{Number(t.actual_cost ?? 0)} · Labor {t.labor_minutes ?? 0} min{t.eta ? ` · ETA ${t.eta.replace("T", " ")}` : ""}</p>
        {t.resolution_notes && <p><b>Resolution:</b> {t.resolution_notes}</p>}

        {!closed && (
          <div className="space-y-3 rounded-lg border p-3">
            {t.room_id && (
              <label className="flex items-center gap-2 font-semibold">
                <input type="checkbox" checked={t.blocks_availability} disabled={busy || (t.status === "resolved" && t.blocks_availability)} onChange={(e) => act("block", { blocks_availability: e.target.checked })} />
                Out of Order (blocks the room)
              </label>
            )}
            {(t.status === "open" || t.status === "assigned") && (
              <div className="flex flex-wrap gap-2">
                <select className={`${FIELD} flex-1`} value={tech} onChange={(e) => setTech(e.target.value)}>
                  <option value="">Choose technician</option>
                  {data.staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
                <Button size="sm" disabled={busy || !tech} onClick={() => act("assign", { assigned_to: Number(tech) })}>{t.status === "open" ? "Assign" : "Reassign"}</Button>
              </div>
            )}
            {t.status === "in_progress" && (
              <>
                <textarea className={`${FIELD} h-20 w-full py-2`} placeholder="Resolution notes (required)" value={notes} onChange={(e) => setNotes(e.target.value)} />
                <div className="flex flex-wrap gap-2">
                  <input className={`${FIELD} w-40`} type="number" min="0" placeholder="Contractor cost" value={contractor} onChange={(e) => setContractor(e.target.value)} />
                  <input className={`${FIELD} w-40`} type="number" min="0" placeholder="Labor minutes" value={labor} onChange={(e) => setLabor(e.target.value)} />
                  <Button size="sm" disabled={busy || !notes.trim()} onClick={() => act("resolve", { text: notes, ...(contractor ? { contractor_cost: Number(contractor) } : {}), ...(labor ? { labor_minutes: Math.round(Number(labor)) } : {}) })}>Mark resolved</Button>
                </div>
              </>
            )}
            <div className="flex flex-wrap gap-2">
              {t.status === "assigned" && <Button size="sm" disabled={busy} onClick={() => act("start")}>Start work</Button>}
              {t.status === "in_progress" && <Button size="sm" variant="outline" disabled={busy} onClick={() => act("pause")}>Awaiting parts</Button>}
              {t.status === "awaiting_parts" && <Button size="sm" disabled={busy} onClick={() => act("resume")}>Resume</Button>}
              {t.status === "resolved" && <Button size="sm" disabled={busy} onClick={() => act("verify")}>Verify and close</Button>}
              {t.status === "resolved" && <Button size="sm" variant="outline" disabled={busy} onClick={() => act("reopen")}>Reopen</Button>}
              {t.status === "open" && <Button size="sm" variant="destructive" disabled={busy} onClick={() => act("cancel")}>Cancel ticket</Button>}
            </div>
          </div>
        )}

        <section className="space-y-2">
          <h3 className="font-bold">Parts and cost</h3>
          {parts.map((p) => <p key={p.id}>{p.part_name} — {Number(p.qty)} × ₱{Number(p.unit_cost)} = ₱{Number(p.total_cost)}</p>)}
          {!closed && (
            <div className="flex flex-wrap gap-2">
              <input className={`${FIELD} flex-1`} list="me-parts" placeholder="Part name" value={part.name}
                onChange={(e) => { const found = catalog.find((c) => c.code === e.target.value); setPart({ ...part, name: e.target.value, cost: found ? String(Number(found.value)) : part.cost }); }} />
              <datalist id="me-parts">{catalog.map((c) => <option key={c.id} value={c.code} />)}</datalist>
              <input className={`${FIELD} w-20`} type="number" min="0" placeholder="Qty" value={part.qty} onChange={(e) => setPart({ ...part, qty: e.target.value })} />
              <input className={`${FIELD} w-28`} type="number" min="0" placeholder="Unit cost" value={part.cost} onChange={(e) => setPart({ ...part, cost: e.target.value })} />
              <Button size="sm" disabled={busy || !part.name.trim() || !(Number(part.qty) > 0) || part.cost === ""}
                onClick={async () => { if (await act("part", { part_name: part.name, qty: Number(part.qty), unit_cost: Number(part.cost) })) setPart({ name: "", qty: "1", cost: "" }); }}>Add</Button>
            </div>
          )}
        </section>

        <section className="space-y-2">
          <h3 className="font-bold">Defect photos</h3>
          <div className="flex flex-wrap gap-2">{photos.map((p) => <a key={p.id} href={p.data_url} download={`${t.ticket_code}-${p.id}.jpg`}><img src={p.data_url} alt="Defect" className="h-24 rounded border" /></a>)}</div>
          {!closed && <input type="file" accept="image/*" disabled={busy} onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file && await act("photo", { photo: await shrink(file) })) loadPhotos();
          }} />}
        </section>

        <section className="space-y-2">
          <h3 className="font-bold">Notes and history</h3>
          {!closed && (
            <div className="flex gap-2">
              <input className={`${FIELD} flex-1`} placeholder="Technician note" value={note} onChange={(e) => setNote(e.target.value)} />
              <Button size="sm" disabled={busy || !note.trim()} onClick={async () => { if (await act("note", { text: note })) setNote(""); }}>Add note</Button>
            </div>
          )}
          {[...history].reverse().map((a) => <p key={a.id} className="border-b pb-1"><b>{label(a.action)}</b> {a.detail?.replace(/user (\d+)/, (_, id) => name(Number(id)))} <span className="text-muted-foreground">— {a.user_id ? name(a.user_id) : "Scheduled job"}, {when(a.created_at)}</span></p>)}
        </section>
      </aside>
    </div>
  );
}
