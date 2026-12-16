"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BellRing, ClipboardCheck, Pin, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";

/**
 * Small pieces that other HOS modules embed (spec section 4): the Front Desk widget, the on-duty strip for dispatch
 * pages and the handover status link for the Shift Ledger. They read the staff-operations API and show nothing
 * if it cannot be reached, so they never break the page they sit on.
 */
const BASE = "/api/hos/staff-operations";

function useStaffOps<T>(path: string, everyMs: number): T | null {
  const [data, setData] = useState<T | null>(null);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch(`${BASE}${path}`, { cache: "no-store" });
        const json = (await res.json()) as { source?: string; data?: T };
        if (alive) setData(res.ok && json.source === "directus" && json.data ? json.data : null);
      } catch {
        if (alive) setData(null);
      }
    };
    void load();
    const timer = setInterval(() => void load(), everyMs);
    return () => { alive = false; clearInterval(timer); };
  }, [path, everyMs]);
  return data;
}

interface WidgetData {
  pinned: { id: number; room_number: string | null; message: string; department: string }[];
  wakeUps: { id: number; room_number: string; scheduled_time: string; status: string; minutes: number }[];
  openCarryover: number;
  handover: { shift: string; date: string; previous: { date: string; shift: string }; frontDeskAcknowledged: boolean };
}

/** Front Desk Dashboard: pinned handover notes and wake-up calls in the next hour. */
export function StaffOpsWidget() {
  const d = useStaffOps<WidgetData>("/front-desk-widget", 30000);
  if (!d) return null;
  const wakeTone = (w: WidgetData["wakeUps"][number]) =>
    w.status === "no_answer" ? "bg-rose-600 text-white" : w.minutes < 0 ? "bg-rose-600 text-white" : w.minutes <= 10 ? "animate-pulse bg-orange-500 text-white" : "";
  const wakeText = (w: WidgetData["wakeUps"][number]) =>
    w.status === "no_answer" ? "send Bell / Security" : w.minutes < 0 ? `overdue ${-w.minutes} min` : `in ${w.minutes} min`;
  return (
    <Card className="py-4">
      <CardContent className="grid gap-4 px-4 md:grid-cols-3">
        <div className="space-y-2">
          <p className="flex items-center gap-2 text-xs font-semibold uppercase"><ClipboardCheck className="size-4" />Shift handover</p>
          <p className="text-sm">
            {d.handover.frontDeskAcknowledged
              ? <Badge variant="secondary">Front Desk acknowledged</Badge>
              : <Badge className="bg-amber-500 text-white">Waiting for sign-off</Badge>}
            <span className="text-muted-foreground ml-2 text-xs">{d.handover.previous.date} {d.handover.previous.shift}</span>
          </p>
          <p className="text-muted-foreground text-xs">Open follow-ups: {d.openCarryover}</p>
          <Link href="/hos/staff-operations/handover" className="text-xs underline">Open handover logbook</Link>
        </div>
        <div className="space-y-2">
          <p className="flex items-center gap-2 text-xs font-semibold uppercase"><Pin className="size-4" />Pinned handover notes</p>
          {d.pinned.length === 0 ? <p className="text-muted-foreground text-sm">None.</p> : d.pinned.map((n) => (
            <p key={n.id} className="text-sm">• {n.room_number && `Room ${n.room_number}: `}{n.message}</p>
          ))}
        </div>
        <div className="space-y-2">
          <p className="flex items-center gap-2 text-xs font-semibold uppercase"><BellRing className="size-4" />Wake-up calls, next hour</p>
          {d.wakeUps.length === 0 ? <p className="text-muted-foreground text-sm">None.</p> : d.wakeUps.map((w) => (
            <p key={w.id} className="flex flex-wrap items-center gap-2 text-sm">
              Room {w.room_number} at {w.scheduled_time} <Badge className={wakeTone(w)} variant={wakeTone(w) ? "default" : "outline"}>{wakeText(w)}</Badge>
            </p>
          ))}
          <Link href="/hos/staff-operations/wake-up" className="text-xs underline">Open wake-up queue</Link>
        </div>
      </CardContent>
    </Card>
  );
}

/** Shift Ledger: link the cashier shift to the Front Desk handover sign-off. */
export function HandoverStatusLink() {
  const d = useStaffOps<WidgetData>("/front-desk-widget", 60000);
  if (!d) return null;
  const ok = d.handover.frontDeskAcknowledged;
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border px-4 py-2.5 text-sm">
      <ClipboardCheck className="text-muted-foreground size-4" />
      <span className="font-semibold">Front Desk handover</span>
      <Badge className={ok ? "" : "bg-amber-500 text-white"} variant={ok ? "secondary" : "default"}>{ok ? "Acknowledged" : "Waiting for sign-off"}</Badge>
      <span className="text-muted-foreground text-xs">{d.handover.previous.date} {d.handover.previous.shift}</span>
      <Link href="/hos/staff-operations/handover" className="ml-auto text-xs underline">Open handover logbook</Link>
    </div>
  );
}

interface OnDutyData { staff: { emp_code: string; name: string; role_title: string; shift_code: string; zone: string; until: string }[] }

/** Dispatch pages: who is on a published shift right now in one department. Department names follow the roster (for example "Concierge / Bell"). */
export function OnDutyStrip({ department }: { department: string }) {
  const d = useStaffOps<OnDutyData>(`/on-duty?department=${encodeURIComponent(department)}`, 60000);
  if (!d) return null;
  return (
    <div className="no-print flex flex-wrap items-center gap-2 rounded-xl border px-4 py-2.5 text-sm">
      <Users className="text-muted-foreground size-4" />
      <span className="font-semibold">On duty now ({department}):</span>
      {d.staff.length === 0
        ? <span className="text-muted-foreground">Nobody on a published shift.</span>
        : d.staff.map((s) => (
          <Badge key={s.emp_code} variant="secondary" title={`${s.role_title} · ${s.shift_code} until ${s.until}`}>{s.name}{s.zone ? ` · ${s.zone}` : ""}</Badge>
        ))}
      <Link href="/hos/staff-operations/roster" className="ml-auto text-xs underline">Roster</Link>
    </div>
  );
}
