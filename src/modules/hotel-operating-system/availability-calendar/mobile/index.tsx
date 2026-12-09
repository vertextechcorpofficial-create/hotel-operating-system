"use client";

import { useEffect, useMemo, useState } from "react";
import { addDays, format, isSameDay, startOfDay, subDays } from "date-fns";
import { ChevronLeft, ChevronRight, CalendarDays } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
    MobileCard,
    MobileChips,
    MobileEmpty,
    MobileError,
    MobileListSkeleton,
    MobileSection,
    MobileStat,
} from "@/modules/hotel-operating-system/hos-mobile/components/ui";
import type { CalendarData } from "../index";
import { daySummary, guestName, roomStateOn, unassignedOn, type RoomDayState } from "./day-status";

const DAYS = 7;

const STATE_STYLE: Record<string, string> = {
    free: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-400",
    Pending: "border-amber-300 bg-amber-100 text-amber-800 dark:border-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
    "Checked-In": "border-blue-300 bg-blue-100 text-blue-800 dark:border-blue-700 dark:bg-blue-900/40 dark:text-blue-300",
    "Checked-Out": "border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400",
    blocked: "border-red-300 bg-red-100 text-red-800 dark:border-red-700 dark:bg-red-900/40 dark:text-red-300",
};

function stateLabel(s: RoomDayState) {
    if (s.kind === "free") return { text: "Free", style: STATE_STYLE.free };
    if (s.kind === "blocked") return { text: "Blocked", style: STATE_STYLE.blocked };
    const status = s.reservation.status ?? "Reserved";
    return { text: status, style: STATE_STYLE[status] ?? STATE_STYLE.Pending };
}

export default function AvailabilityCalendarMobile() {
    const today = startOfDay(new Date());
    const [weekStart, setWeekStart] = useState<Date>(today);
    const [selected, setSelected] = useState<Date>(today);
    const [floor, setFloor] = useState("all");
    const [data, setData] = useState<CalendarData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const weekEnd = addDays(weekStart, DAYS - 1);
    const days = useMemo(() => Array.from({ length: DAYS }, (_, i) => addDays(weekStart, i)), [weekStart]);

    const load = async (start: Date) => {
        setLoading(true);
        setError(null);
        try {
            const s = format(start, "yyyy-MM-dd");
            const e = format(addDays(start, DAYS - 1), "yyyy-MM-dd");
            const res = await fetch(`/api/hos/availability-calendar?start=${s}&end=${e}`);
            if (!res.ok) throw new Error();
            const json = await res.json();
            setData(json.data);
        } catch {
            setError("Unable to load room availability.");
            toast.error("Error loading availability calendar.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        load(weekStart);
    }, [weekStart]);

    const shiftWeek = (dir: 1 | -1) => {
        const next = dir === 1 ? addDays(weekStart, DAYS) : subDays(weekStart, DAYS);
        setWeekStart(next);
        setSelected(next);
    };
    const goToday = () => {
        setWeekStart(today);
        setSelected(today);
    };

    const floors = useMemo(() => {
        if (!data) return [];
        const set = new Set(data.rooms.map((r) => r.floor_number).filter((f) => f !== null && f !== undefined && f !== ""));
        return Array.from(set).sort((a, b) => Number(a) - Number(b)).map(String);
    }, [data]);

    const view = useMemo<CalendarData | null>(() => {
        if (!data) return null;
        return floor === "all" ? data : { ...data, rooms: data.rooms.filter((r) => String(r.floor_number) === floor) };
    }, [data, floor]);

    const dayKey = format(selected, "yyyy-MM-dd");
    const summary = view ? daySummary(view, dayKey) : null;

    return (
        <div className="space-y-4 pb-4">
            {/* Week navigation */}
            <div className="flex items-center justify-between gap-2">
                <Button variant="outline" size="icon" className="h-10 w-10 rounded-xl" aria-label="Previous week" onClick={() => shiftWeek(-1)}>
                    <ChevronLeft className="h-4 w-4" />
                </Button>
                <button type="button" onClick={goToday} className="min-w-0 text-center">
                    <p className="truncate text-sm font-semibold">
                        {format(weekStart, "MMM d")} – {format(weekEnd, "MMM d, yyyy")}
                    </p>
                    <p className="text-xs text-primary">Jump to today</p>
                </button>
                <Button variant="outline" size="icon" className="h-10 w-10 rounded-xl" aria-label="Next week" onClick={() => shiftWeek(1)}>
                    <ChevronRight className="h-4 w-4" />
                </Button>
            </div>

            {/* Day strip */}
            <div role="tablist" aria-label="Day" className="grid grid-cols-7 gap-1">
                {days.map((d) => {
                    const active = isSameDay(d, selected);
                    const free = view ? daySummary(view, format(d, "yyyy-MM-dd")).free : null;
                    return (
                        <button
                            key={d.toISOString()}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => setSelected(d)}
                            className={cn(
                                "flex flex-col items-center rounded-xl border py-2 text-xs transition-colors",
                                active ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-muted",
                                isSameDay(d, today) && !active && "border-primary/50",
                            )}
                        >
                            <span className="font-medium">{format(d, "EEEEE")}</span>
                            <span className="text-base font-bold">{format(d, "d")}</span>
                            <span className={cn("text-[10px]", active ? "text-primary-foreground/80" : "text-muted-foreground")}>
                                {loading || free === null ? "·" : `${free} free`}
                            </span>
                        </button>
                    );
                })}
            </div>

            {floors.length > 0 ? (
                <MobileChips
                    label="Floor"
                    value={floor}
                    onChange={setFloor}
                    options={[{ value: "all", label: "All floors" }, ...floors.map((f) => ({ value: f, label: `Floor ${f}` }))]}
                />
            ) : null}

            {error ? <MobileError message={error} onRetry={() => load(weekStart)} /> : null}

            {summary ? (
                <div className="grid grid-cols-3 gap-2">
                    <MobileStat label="Free" tone="green" value={summary.free} />
                    <MobileStat label="Reserved" tone="blue" value={summary.reserved} />
                    <MobileStat label="Blocked" tone="red" value={summary.blocked} />
                </div>
            ) : null}

            {loading && !view ? (
                <MobileListSkeleton rows={5} />
            ) : !view || view.rooms.length === 0 ? (
                <MobileEmpty icon={<CalendarDays className="h-6 w-6" />} title="No rooms to show" />
            ) : (
                view.types.map((type) => {
                    const rooms = view.rooms.filter((r) => r.type_id === type.id);
                    const waiting = unassignedOn(view, type.id, dayKey);
                    if (rooms.length === 0 && waiting.length === 0) return null;
                    return (
                        <MobileSection key={type.id} title={type.name}>
                            <MobileCard className="divide-y p-0">
                                {waiting.map((r) => (
                                    <div key={`u-${r.id}`} className="flex items-center justify-between gap-3 px-4 py-3">
                                        <div className="min-w-0">
                                            <p className="truncate text-sm font-medium">{guestName(r)}</p>
                                            <p className="text-xs text-muted-foreground">No room assigned yet</p>
                                        </div>
                                        <Badge variant="outline" className={cn("shrink-0", STATE_STYLE[r.status ?? "Pending"] ?? STATE_STYLE.Pending)}>
                                            Unassigned
                                        </Badge>
                                    </div>
                                ))}
                                {rooms.map((room) => {
                                    const state = roomStateOn(view, room.id, dayKey);
                                    const label = stateLabel(state);
                                    return (
                                        <div key={room.id} className="flex items-center justify-between gap-3 px-4 py-3">
                                            <div className="min-w-0">
                                                <p className="text-sm font-semibold">
                                                    Room {room.room_number}
                                                    {room.floor_number !== undefined && room.floor_number !== "" ? (
                                                        <span className="ml-1 font-normal text-muted-foreground">· Floor {room.floor_number}</span>
                                                    ) : null}
                                                </p>
                                                <p className="truncate text-xs text-muted-foreground">
                                                    {state.kind === "reserved"
                                                        ? `${guestName(state.reservation)} · until ${state.reservation.check_out_date}`
                                                        : state.kind === "blocked"
                                                          ? `${state.task.task_type ?? "Maintenance"}${state.task.task_description ? ` · ${state.task.task_description}` : ""}`
                                                          : "Available"}
                                                </p>
                                            </div>
                                            <Badge variant="outline" className={cn("shrink-0", label.style)}>
                                                {label.text}
                                            </Badge>
                                        </div>
                                    );
                                })}
                            </MobileCard>
                        </MobileSection>
                    );
                })
            )}
        </div>
    );
}
