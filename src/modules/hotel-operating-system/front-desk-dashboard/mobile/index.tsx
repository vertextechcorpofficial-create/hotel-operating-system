"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDownToLine, ArrowUpFromLine, CalendarPlus, CheckCircle2, Plus, Receipt } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
    MobileCard,
    MobileChips,
    MobileEmpty,
    MobileError,
    MobileListSkeleton,
    MobilePageHeading,
    MobileSearch,
    MobileStat,
} from "@/modules/hotel-operating-system/hos-mobile/components/ui";
import { CheckInDialog } from "../components/check-in-dialog";
import { ExtendStayDialog } from "../components/extend-stay-dialog";
import { GuestFolioSheet } from "../components/guest-folio-sheet";

// Same shapes as the desktop module (GET /api/hos/front-desk-dashboard).
interface StatsData {
    totalRooms: number;
    availableRooms: number;
    pendingArrivals: number;
    totalArrivals: number;
    pendingDepartures: number;
    totalDepartures: number;
    completedCheckouts: number;
}
interface ArrivalItem {
    reservationId: number;
    guestName: string;
    roomTypeName: string;
    roomTypeId: number | null;
    status: string;
    roomId: number | null;
    roomNumber: string | null;
}
interface DepartureItem {
    reservationId: number;
    guestName: string;
    roomNumber: string;
    roomId: number | null;
    roomTypeName: string;
    status: string;
}

const EMPTY_STATS: StatsData = {
    totalRooms: 0,
    availableRooms: 0,
    pendingArrivals: 0,
    totalArrivals: 0,
    pendingDepartures: 0,
    totalDepartures: 0,
    completedCheckouts: 0,
};

type Tab = "arrivals" | "departures";

/** Same time rules as the desktop tables: check-in from 2 PM, checkout warning at 11 AM, overdue at 12 PM. */
function useNow(intervalMs = 15000) {
    const [now, setNow] = useState<Date | null>(null);
    useEffect(() => {
        const first = setTimeout(() => setNow(new Date()), 0);
        const id = setInterval(() => setNow(new Date()), intervalMs);
        return () => {
            clearTimeout(first);
            clearInterval(id);
        };
    }, [intervalMs]);
    return now;
}

function atHour(base: Date, h: number) {
    const d = new Date(base);
    d.setHours(h, 0, 0, 0);
    return d;
}

export default function FrontDeskDashboardMobile() {
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [stats, setStats] = useState<StatsData>(EMPTY_STATS);
    const [arrivals, setArrivals] = useState<ArrivalItem[]>([]);
    const [departures, setDepartures] = useState<DepartureItem[]>([]);
    const [query, setQuery] = useState("");
    const [tab, setTab] = useState<Tab>("arrivals");

    const [checkInFor, setCheckInFor] = useState<ArrivalItem | null>(null);
    const [extendFor, setExtendFor] = useState<DepartureItem | null>(null);
    const [folioFor, setFolioFor] = useState<DepartureItem | null>(null);

    const now = useNow();

    const load = async () => {
        setLoading(true);
        setError(null);
        try {
            const res = await fetch("/api/hos/front-desk-dashboard");
            if (!res.ok) throw new Error();
            const json = await res.json();
            setStats(json.data?.stats ?? EMPTY_STATS);
            setArrivals(json.data?.arrivals ?? []);
            setDepartures(json.data?.departures ?? []);
        } catch {
            setError("Unable to load front desk activity.");
            toast.error("Failed to load dashboard data.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        load();
    }, []);

    const q = query.trim().toLowerCase();
    const shownArrivals = useMemo(
        () => (q ? arrivals.filter((a) => [a.guestName, a.roomNumber ?? "", a.roomTypeName].some((v) => v.toLowerCase().includes(q))) : arrivals),
        [arrivals, q],
    );
    const shownDepartures = useMemo(
        () => (q ? departures.filter((d) => [d.guestName, d.roomNumber, d.roomTypeName].some((v) => v.toLowerCase().includes(q))) : departures),
        [departures, q],
    );

    const dateStr = new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });

    const departureTone = (): { badge: string | null; className: string } => {
        if (!now) return { badge: null, className: "" };
        if (now >= atHour(now, 12)) return { badge: "Late checkout", className: "border-l-4 border-l-rose-500" };
        if (now >= atHour(now, 11)) return { badge: "Under 1 hr", className: "border-l-4 border-l-amber-500" };
        return { badge: null, className: "" };
    };

    return (
        <div className="space-y-4 pb-4">
            <MobilePageHeading
                title="Today's Activity"
                subtitle={dateStr}
                action={
                    <Button asChild size="sm" className="rounded-xl">
                        <Link href="/hos/room-booking/mobile?mode=walk-in">
                            <Plus className="mr-1 h-4 w-4" />
                            Walk-in
                        </Link>
                    </Button>
                }
            />

            {error ? <MobileError message={error} onRetry={load} /> : null}

            <div className="grid grid-cols-3 gap-2">
                <MobileStat label="Available" tone="blue" value={loading ? "–" : stats.availableRooms} hint={`of ${stats.totalRooms} rooms`} />
                <MobileStat label="Arrivals" tone="green" value={loading ? "–" : stats.pendingArrivals} hint={`of ${stats.totalArrivals} today`} />
                <MobileStat label="Departures" tone="amber" value={loading ? "–" : stats.pendingDepartures} hint={`${stats.completedCheckouts} out`} />
            </div>

            <MobileSearch value={query} onChange={setQuery} placeholder="Search guest or room" />

            <MobileChips<Tab>
                label="Show"
                value={tab}
                onChange={setTab}
                options={[
                    { value: "arrivals", label: `Arrivals (${shownArrivals.length})` },
                    { value: "departures", label: `Departures (${shownDepartures.length})` },
                ]}
            />

            {loading ? (
                <MobileListSkeleton />
            ) : tab === "arrivals" ? (
                shownArrivals.length === 0 ? (
                    <MobileEmpty icon={<ArrowDownToLine className="h-6 w-6" />} title={q ? "No matching arrivals" : "No arrivals scheduled for today"} />
                ) : (
                    <ul className="space-y-2">
                        {shownArrivals.map((a) => {
                            const checkedIn = a.status === "Checked-In";
                            const ready = now ? now >= atHour(now, 14) : false;
                            return (
                                <li key={a.reservationId}>
                                    <MobileCard>
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="min-w-0">
                                                <p className="truncate font-semibold">{a.guestName}</p>
                                                <p className="truncate text-sm text-muted-foreground">
                                                    {a.roomTypeName}
                                                    {a.roomNumber ? ` · Room ${a.roomNumber}` : ""}
                                                </p>
                                            </div>
                                            {checkedIn ? (
                                                <Badge className="shrink-0 gap-1 border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-400">
                                                    <CheckCircle2 className="h-3 w-3" />
                                                    In
                                                </Badge>
                                            ) : (
                                                <Badge variant="outline" className={ready ? "shrink-0 border-sky-500 text-sky-600 dark:text-sky-400" : "shrink-0 text-muted-foreground"}>
                                                    {ready ? "Ready" : "From 2 PM"}
                                                </Badge>
                                            )}
                                        </div>
                                        {!checkedIn ? (
                                            <Button className="mt-3 h-11 w-full rounded-xl" onClick={() => setCheckInFor(a)}>
                                                Check-in
                                            </Button>
                                        ) : null}
                                    </MobileCard>
                                </li>
                            );
                        })}
                    </ul>
                )
            ) : shownDepartures.length === 0 ? (
                <MobileEmpty icon={<ArrowUpFromLine className="h-6 w-6" />} title={q ? "No matching departures" : "No departures scheduled for today"} />
            ) : (
                <ul className="space-y-2">
                    {shownDepartures.map((d) => {
                        const tone = departureTone();
                        return (
                            <li key={d.reservationId}>
                                <MobileCard className={tone.className}>
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <p className="truncate font-semibold">{d.guestName}</p>
                                            <p className="truncate text-sm text-muted-foreground">
                                                Room {d.roomNumber}
                                                {d.roomTypeName ? ` · ${d.roomTypeName}` : ""}
                                            </p>
                                        </div>
                                        {tone.badge ? (
                                            <Badge variant="destructive" className="shrink-0">
                                                {tone.badge}
                                            </Badge>
                                        ) : null}
                                    </div>
                                    <div className="mt-3 grid grid-cols-2 gap-2">
                                        <Button variant="outline" className="h-11 rounded-xl" onClick={() => setExtendFor(d)}>
                                            <CalendarPlus className="mr-1 h-4 w-4" />
                                            Extend
                                        </Button>
                                        <Button className="h-11 rounded-xl" onClick={() => setFolioFor(d)}>
                                            <Receipt className="mr-1 h-4 w-4" />
                                            Folio / Out
                                        </Button>
                                    </div>
                                </MobileCard>
                            </li>
                        );
                    })}
                </ul>
            )}

            {/* Reused desktop dialogs: same validation, same API calls. */}
            <CheckInDialog open={!!checkInFor} onOpenChange={(o) => !o && setCheckInFor(null)} arrival={checkInFor} onSuccess={load} />
            <ExtendStayDialog open={!!extendFor} onOpenChange={(o) => !o && setExtendFor(null)} departure={extendFor} onSuccess={load} />
            <GuestFolioSheet
                open={!!folioFor}
                onOpenChange={(o) => !o && setFolioFor(null)}
                reservationId={folioFor?.reservationId ?? null}
                guestName={folioFor?.guestName ?? ""}
                roomNumber={folioFor?.roomNumber ?? ""}
                roomId={folioFor?.roomId ?? null}
                roomTypeName={folioFor?.roomTypeName ?? ""}
                onCheckOutSuccess={load}
            />
        </div>
    );
}
