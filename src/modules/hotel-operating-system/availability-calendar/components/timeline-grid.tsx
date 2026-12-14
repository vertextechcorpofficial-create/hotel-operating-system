"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { format, addDays } from "date-fns";
import { ArrowLeftRight, Lock, Plus, Wrench } from "lucide-react";
import { CalendarData } from "../index";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

interface TimelineGridProps {
    data: CalendarData;
    startDate: Date;
    numDays: number;
    scrollResetTick?: number;
}

export function TimelineGrid({ data, startDate, numDays, scrollResetTick = 0 }: TimelineGridProps) {
    const scrollContainerRef = useRef<HTMLDivElement | null>(null);
    const dragStateRef = useRef<{ isDragging: boolean; startX: number; scrollLeft: number }>({
        isDragging: false,
        startX: 0,
        scrollLeft: 0,
    });
    const [isDraggingDates, setIsDraggingDates] = useState(false);

    useEffect(() => {
        if (scrollResetTick > 0 && scrollContainerRef.current) {
            scrollContainerRef.current.scrollTo({ left: 0, behavior: "smooth" });
        }
    }, [scrollResetTick]);

    const handleHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
        if (e.button !== 0 || !scrollContainerRef.current) return;
        dragStateRef.current = {
            isDragging: true,
            startX: e.clientX,
            scrollLeft: scrollContainerRef.current.scrollLeft,
        };
        setIsDraggingDates(true);
        e.currentTarget.setPointerCapture(e.pointerId);
    };

    const handleHeaderPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
        if (!dragStateRef.current.isDragging || !scrollContainerRef.current) return;
        const dx = e.clientX - dragStateRef.current.startX;
        scrollContainerRef.current.scrollLeft = dragStateRef.current.scrollLeft - dx;
    };

    const handleHeaderPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
        if (!dragStateRef.current.isDragging) return;
        dragStateRef.current.isDragging = false;
        setIsDraggingDates(false);
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
        }
    };

    const handleHeaderWheel = (e: React.WheelEvent<HTMLDivElement>) => {
        if (!scrollContainerRef.current) return;
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
            scrollContainerRef.current.scrollLeft += e.deltaY;
        }
    };
    const dateCols = useMemo(() => {
        return Array.from({ length: numDays }).map((_, i) => addDays(startDate, i));
    }, [startDate, numDays]);

    const todayStr = format(new Date(), "yyyy-MM-dd");
    const tomorrowStr = format(addDays(new Date(), 1), "yyyy-MM-dd");
    const windowStart = format(startDate, "yyyy-MM-dd");
    const windowEnd = format(addDays(startDate, numDays), "yyyy-MM-dd");

    const getManilaISOString = (d: Date = new Date()) => {
        const manilaDate = new Date(d.getTime() + 8 * 60 * 60 * 1000);
        return manilaDate.toISOString().replace("Z", "");
    };

    const getBarStyles = (status: string, isOverdue: boolean) => {
        if (isOverdue) {
            return {
                bar: "bg-indigo-600 text-white border-indigo-700 dark:bg-indigo-700 dark:border-indigo-500",
                pill: "bg-indigo-500/80 text-white border border-indigo-300/40",
                label: "Overdue Stayover",
            };
        }
        switch (status) {
            case "Pending":
                return {
                    bar: "bg-amber-300/90 text-amber-950 border-amber-400 dark:bg-amber-900/60 dark:text-amber-100 dark:border-amber-700",
                    pill: "bg-amber-100/90 text-amber-950 border border-amber-500/30 dark:bg-amber-950/60 dark:text-amber-200",
                    label: "Pending",
                };
            case "Checked-In":
                return {
                    bar: "bg-blue-600 text-white border-blue-700 dark:bg-blue-700 dark:border-blue-500",
                    pill: "bg-blue-500/90 text-white border border-blue-300/40",
                    label: "Checked-In",
                };
            case "Checked-Out":
                return {
                    bar: "bg-slate-200 text-slate-800 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700",
                    pill: "bg-white/90 text-slate-700 border border-slate-300 dark:bg-slate-900/80 dark:text-slate-300 dark:border-slate-700",
                    label: "Checked-Out",
                };
            default:
                return {
                    bar: "bg-muted text-foreground border-border",
                    pill: "bg-background/80 text-foreground border border-border",
                    label: status || "Reserved",
                };
        }
    };

    const renderRow = (
        key: string,
        label: string,
        rawStatusName: string | null,
        roomId: number | null,
        typeId: number,
        isUnassigned: boolean,
        isRoomOoo?: boolean
    ) => {
        const roomReservations = (data.reservations || [])
            .filter((r) => {
                return isUnassigned
                    ? r.room_id === null && r.room_type_id === typeId
                    : Number(r.room_id) === Number(roomId);
            })
            .map((r) => {
                const checkIn = r.check_in_date || "";
                const rawCheckOut = r.check_out_date || "";
                const isOverdue =
                    r.status === "Checked-In" && Boolean(rawCheckOut) && rawCheckOut <= todayStr;
                const visualCheckOut = isOverdue ? tomorrowStr : rawCheckOut;
                return { ...r, checkIn, rawCheckOut, visualCheckOut, isOverdue };
            });

        const roomBlockingTasks = !isUnassigned && data.blockingTasks
            ? data.blockingTasks.filter((t) => {
                  const tRoomId = typeof t.room_id === "object" && t.room_id !== null ? t.room_id.id : t.room_id;
                  return Number(tRoomId) === Number(roomId);
              })
            : [];

        const getTaskRange = (t: NonNullable<CalendarData["blockingTasks"]>[number]) => {
            const start = t.start_time || t.created_at || getManilaISOString();
            let end = t.target_completion_time || t.actual_completion_time;
            if (!end) {
                const endDateObj = new Date(start);
                endDateObj.setDate(endDateObj.getDate() + 1);
                end = getManilaISOString(endDateObj);
            }
            return {
                blockStart: format(new Date(start), "yyyy-MM-dd"),
                blockEnd: format(new Date(end), "yyyy-MM-dd"),
            };
        };

        const hasActiveCheckedInToday = roomReservations.some(
            (r) => r.status === "Checked-In" && r.checkIn <= todayStr && r.visualCheckOut > todayStr
        );
        const hasBlockedToday =
            Boolean(isRoomOoo) ||
            roomBlockingTasks.some((t) => {
                const { blockStart, blockEnd } = getTaskRange(t);
                return todayStr >= blockStart && todayStr <= blockEnd;
            });

        const displayStatus = hasBlockedToday
            ? "Blocked"
            : hasActiveCheckedInToday
            ? "Occupied"
            : rawStatusName || "Vacant";

        const statusLower = displayStatus.toLowerCase();
        const statusColorClass =
            statusLower === "vacant"
                ? "text-emerald-600 dark:text-emerald-400"
                : statusLower === "blocked" || statusLower === "out of order"
                ? "text-rose-500 dark:text-rose-400"
                : "text-slate-500 dark:text-slate-400";

        return (
            <div key={key} className="flex border-b border-border/60 group/row hover:bg-muted/20 transition-colors">
                {/* Y-Axis Label (Sticky Left) */}
                <div className="w-[140px] sm:w-[210px] shrink-0 border-r border-border px-4 py-3 sticky left-0 z-20 bg-card group-hover/row:bg-muted/30 transition-colors flex flex-col justify-center">
                    <span className="font-bold text-xs sm:text-sm text-foreground truncate">{label}</span>
                    <span className={`text-[11px] font-semibold truncate ${statusColorClass}`}>
                        {displayStatus}
                    </span>
                </div>

                {/* X-Axis Grid Cells + Spanning Reservation Overlay */}
                <div
                    className="relative flex-1 grid"
                    style={{ gridTemplateColumns: `repeat(${numDays}, minmax(108px, 1fr))` }}
                >
                    {dateCols.map((d) => {
                        const dateStr = format(d, "yyyy-MM-dd");
                        const isWeekend = d.getDay() === 0 || d.getDay() === 6;
                        const isTodayCell = dateStr === todayStr;

                        const coveringRes = roomReservations.find(
                            (r) => r.checkIn && r.visualCheckOut && dateStr >= r.checkIn && dateStr < r.visualCheckOut
                        );

                        const blockedTask =
                            !coveringRes &&
                            roomBlockingTasks.find((t) => {
                                const { blockStart, blockEnd } = getTaskRange(t);
                                return dateStr >= blockStart && dateStr <= blockEnd;
                            });

                        if (blockedTask) {
                            return (
                                <div
                                    key={dateStr}
                                    className="h-16 border-r border-border/40 last:border-r-0 relative p-1 flex items-center justify-center"
                                >
                                    <TooltipProvider delayDuration={200}>
                                        <Tooltip>
                                            <TooltipTrigger asChild>
                                                <div className="w-full h-11 rounded-xl bg-rose-500/90 text-white border border-rose-600 flex items-center justify-center gap-1 text-[10px] font-bold shadow-xs cursor-help px-1.5">
                                                    <Wrench className="w-3 h-3 shrink-0" />
                                                    <span className="truncate">Blocked</span>
                                                </div>
                                            </TooltipTrigger>
                                            <TooltipContent className="max-w-xs p-3 rounded-xl shadow-xl">
                                                <div className="font-bold text-rose-500 text-xs mb-1">
                                                    {blockedTask.task_type || "Maintenance Block"}
                                                </div>
                                                <p className="text-xs text-muted-foreground">
                                                    {blockedTask.task_description || "Room is blocked for maintenance."}
                                                </p>
                                            </TooltipContent>
                                        </Tooltip>
                                    </TooltipProvider>
                                </div>
                            );
                        }

                        if (!coveringRes && isTodayCell && statusLower === "occupied") {
                            return (
                                <div
                                    key={dateStr}
                                    className="h-16 border-r border-border/40 last:border-r-0 relative p-1 flex items-center justify-center bg-blue-50/35 dark:bg-blue-950/20"
                                >
                                    <TooltipProvider delayDuration={200}>
                                        <Tooltip>
                                            <TooltipTrigger asChild>
                                                <div className="w-full h-11 rounded-xl bg-slate-200/90 text-slate-800 border border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-600 flex items-center justify-center gap-1 text-[10px] font-bold shadow-xs cursor-help px-1.5">
                                                    <Lock className="w-3 h-3 shrink-0 text-slate-500 dark:text-slate-400" />
                                                    <span className="truncate">Occupied</span>
                                                </div>
                                            </TooltipTrigger>
                                            <TooltipContent className="max-w-xs p-3 rounded-xl shadow-xl">
                                                <div className="font-bold text-xs mb-1">Occupied (Room Operations)</div>
                                                <p className="text-xs text-muted-foreground">
                                                    This room is marked Occupied in Room Operations, with no dated reservation record linked for {todayStr}.
                                                </p>
                                            </TooltipContent>
                                        </Tooltip>
                                    </TooltipProvider>
                                </div>
                            );
                        }

                        if (!coveringRes) {
                            const nextCheckOut = format(addDays(d, 2), "yyyy-MM-dd");
                            const bookingUrl = `/hos/room-booking?mode=${isTodayCell ? "walk-in" : "advance"}&roomTypeId=${typeId}${roomId ? `&roomId=${roomId}` : ""}&checkIn=${dateStr}&checkOut=${nextCheckOut}`;
                            const showAlwaysPlus = statusLower === "vacant" && dateStr === windowStart;
                            return (
                                <Link
                                    key={dateStr}
                                    href={bookingUrl}
                                    title={`Click to book ${label} starting ${dateStr}`}
                                    className={`group/cell h-16 border-r border-border/40 last:border-r-0 p-1 flex items-center justify-center cursor-pointer transition-colors hover:bg-blue-50/70 dark:hover:bg-blue-950/30 ${
                                        isTodayCell
                                            ? "bg-blue-50/35 dark:bg-blue-950/20"
                                            : isWeekend
                                            ? "bg-amber-50/35 dark:bg-amber-950/15"
                                            : ""
                                    }`}
                                >
                                    <span
                                        className={`w-7 h-7 rounded-lg bg-background border border-border text-muted-foreground group-hover/cell:bg-blue-600 group-hover/cell:text-white group-hover/cell:border-blue-600 shadow-xs flex items-center justify-center transition-all ${
                                            showAlwaysPlus
                                                ? "opacity-100"
                                                : "opacity-0 scale-90 group-hover/cell:opacity-100 group-hover/cell:scale-100"
                                        }`}
                                    >
                                        <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                                    </span>
                                </Link>
                            );
                        }

                        return (
                            <div
                                key={dateStr}
                                className={`h-16 border-r border-border/40 last:border-r-0 ${
                                    isTodayCell
                                        ? "bg-blue-50/35 dark:bg-blue-950/20"
                                        : isWeekend
                                        ? "bg-amber-50/35 dark:bg-amber-950/15"
                                        : ""
                                }`}
                            />
                        );
                    })}

                    {/* Spanning Reservation Bars */}
                    {roomReservations.map((resInfo) => {
                        if (!resInfo.checkIn || !resInfo.visualCheckOut) return null;
                        if (resInfo.visualCheckOut <= windowStart || resInfo.checkIn >= windowEnd) return null;

                        const effectiveStart = resInfo.checkIn < windowStart ? windowStart : resInfo.checkIn;
                        const effectiveEnd = resInfo.visualCheckOut > windowEnd ? windowEnd : resInfo.visualCheckOut;

                        const startIdx = dateCols.findIndex((d) => format(d, "yyyy-MM-dd") === effectiveStart);
                        if (startIdx === -1) return null;

                        const sDate = new Date(`${effectiveStart}T00:00:00`);
                        const eDate = new Date(`${effectiveEnd}T00:00:00`);
                        const spanCols = Math.max(1, Math.round((eDate.getTime() - sDate.getTime()) / 86_400_000));

                        const origStart = new Date(`${resInfo.checkIn}T00:00:00`);
                        const origEnd = new Date(`${resInfo.rawCheckOut || resInfo.visualCheckOut}T00:00:00`);
                        const totalNights = Math.max(1, Math.round((origEnd.getTime() - origStart.getTime()) / 86_400_000));

                        const leftPct = (startIdx / numDays) * 100;
                        const widthPct = (spanCols / numDays) * 100;

                        const guestName = resInfo.guest_id
                            ? `${resInfo.guest_id.first_name} ${resInfo.guest_id.last_name}`
                            : "Unknown Guest";
                        const initials = resInfo.guest_id
                            ? `${resInfo.guest_id.first_name?.[0] || ""}${resInfo.guest_id.last_name?.[0] || ""}`.toUpperCase() || "GU"
                            : "GU";

                        const styles = getBarStyles(resInfo.status || "", resInfo.isOverdue);
                        const checkInLabel = format(new Date(`${resInfo.checkIn}T00:00:00`), "MMM d");

                        return (
                            <TooltipProvider key={`${resInfo.id}-${resInfo.room_id}`} delayDuration={200}>
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <div
                                            style={{
                                                left: `calc(${leftPct}% + 4px)`,
                                                width: `calc(${widthPct}% - 8px)`,
                                            }}
                                            className={`absolute top-2 bottom-2 rounded-xl border px-2.5 flex items-center justify-between gap-2 shadow-xs hover:brightness-95 transition cursor-pointer overflow-hidden z-10 ${styles.bar}`}
                                        >
                                            <div className="flex items-center gap-2 min-w-0">
                                                <span className="w-6 h-6 rounded-full bg-white/25 font-bold text-[10px] flex items-center justify-center shrink-0 ring-1 ring-white/40">
                                                    {initials}
                                                </span>
                                                <div className="min-w-0 leading-tight">
                                                    <div className="text-xs font-bold truncate">{guestName}</div>
                                                    <div className="text-[10px] opacity-85 truncate">
                                                        Check-in: {checkInLabel} • {totalNights}N
                                                    </div>
                                                </div>
                                            </div>
                                            {spanCols >= 2 && (
                                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${styles.pill}`}>
                                                    {styles.label}
                                                </span>
                                            )}
                                        </div>
                                    </TooltipTrigger>
                                    <TooltipContent className="space-y-1.5 p-3 rounded-xl shadow-xl">
                                        <div className="font-bold border-b pb-1 mb-1">{guestName}</div>
                                        <div className="text-xs grid grid-cols-2 gap-x-4 gap-y-1">
                                            <span className="text-muted-foreground">Status:</span>
                                            <span className="font-semibold">{styles.label}</span>
                                            <span className="text-muted-foreground">Check-In:</span>
                                            <span>{resInfo.check_in_date}</span>
                                            <span className="text-muted-foreground">Check-Out:</span>
                                            <span>{resInfo.check_out_date}</span>
                                            <span className="text-muted-foreground">Locked Rate:</span>
                                            <span>
                                                {Number.isFinite(Number(resInfo.locked_price))
                                                    ? `₱${Number(resInfo.locked_price).toLocaleString()}`
                                                    : "N/A"}
                                            </span>
                                        </div>
                                    </TooltipContent>
                                </Tooltip>
                            </TooltipProvider>
                        );
                    })}
                </div>
            </div>
        );
    };

    return (
        <div ref={scrollContainerRef} className="overflow-x-auto w-full pb-2">
            <div className="w-full min-w-max">
                {/* Header Row (Dates — Click & Drag or Wheel to Scroll Horizontally) */}
                <div className="flex border-b border-border bg-card sticky top-0 z-30">
                    <div className="w-[140px] sm:w-[210px] shrink-0 border-r border-border px-4 py-3 sticky left-0 z-40 bg-card/95 backdrop-blur-md shadow-[1px_0_5px_-2px_rgba(0,0,0,0.08)] flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase text-muted-foreground tracking-wider">Room / Date</span>
                        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-muted-foreground/80" title="Drag dates left or right to scroll">
                            <ArrowLeftRight className="w-3 h-3" />
                            <span className="hidden sm:inline">Drag</span>
                        </span>
                    </div>
                    <div
                        onPointerDown={handleHeaderPointerDown}
                        onPointerMove={handleHeaderPointerMove}
                        onPointerUp={handleHeaderPointerUp}
                        onPointerCancel={handleHeaderPointerUp}
                        onWheel={handleHeaderWheel}
                        title="Click and drag (or scroll wheel) to move dates horizontally"
                        className={`flex-1 grid select-none touch-pan-y ${
                            isDraggingDates ? "cursor-grabbing bg-muted/20" : "cursor-grab"
                        }`}
                        style={{ gridTemplateColumns: `repeat(${numDays}, minmax(108px, 1fr))` }}
                    >
                        {dateCols.map((d) => {
                            const isWeekend = d.getDay() === 0 || d.getDay() === 6;
                            const isToday = format(d, "yyyy-MM-dd") === todayStr;

                            return (
                                <div
                                    key={d.toISOString()}
                                    className={`border-r border-border/50 last:border-r-0 py-2 px-1 flex flex-col items-center justify-center ${
                                        isToday
                                            ? "bg-blue-50/70 dark:bg-blue-950/30 border-b-2 border-b-blue-600"
                                            : isWeekend
                                            ? "bg-amber-50/45 dark:bg-amber-950/20"
                                            : ""
                                    }`}
                                >
                                    {isToday ? (
                                        <span className="inline-block px-2 py-0.5 rounded-full bg-blue-600 text-white text-[9px] font-extrabold tracking-wider uppercase mb-0.5">
                                            TODAY
                                        </span>
                                    ) : (
                                        <div className="h-4" />
                                    )}
                                    <span
                                        className={`text-[10px] font-bold uppercase ${
                                            isToday
                                                ? "text-blue-600 dark:text-blue-400"
                                                : isWeekend
                                                ? "text-amber-700 dark:text-amber-400"
                                                : "text-muted-foreground"
                                        }`}
                                    >
                                        {format(d, "EEE")}
                                    </span>
                                    <span
                                        className={`text-sm font-extrabold ${
                                            isToday
                                                ? "text-blue-700 dark:text-blue-300"
                                                : isWeekend
                                                ? "text-amber-900 dark:text-amber-200"
                                                : "text-foreground"
                                        }`}
                                    >
                                        {format(d, "d")}
                                    </span>
                                </div>
                            );
                        })}
                    </div>
                </div>

                {/* Body Rows */}
                {data.types.map((type) => {
                    const typeRooms = data.rooms.filter((r) => r.type_id === type.id);
                    if (typeRooms.length === 0) return null;

                    const catUpper = type.name.toUpperCase();
                    const catClass = catUpper.includes("OCEAN")
                        ? "bg-teal-50/70 text-teal-800 dark:bg-teal-950/30 dark:text-teal-300"
                        : catUpper.includes("SUITE")
                        ? "bg-purple-50/70 text-purple-800 dark:bg-purple-950/30 dark:text-purple-300"
                        : catUpper.includes("VILLA")
                        ? "bg-indigo-50/70 text-indigo-800 dark:bg-indigo-950/30 dark:text-indigo-300"
                        : catUpper.includes("DELUXE")
                        ? "bg-emerald-50/70 text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300"
                        : "bg-muted/50 text-muted-foreground";

                    return (
                        <div key={type.id}>
                            {/* Room Type Group Header */}
                            <div className={`flex border-b border-border/80 ${catClass}`}>
                                <div className={`w-[140px] sm:w-[210px] shrink-0 border-r border-border/70 px-4 py-2 sticky left-0 z-30 backdrop-blur-md ${catClass}`}>
                                    <span className="font-extrabold text-[11px] uppercase tracking-wider">
                                        {type.name}
                                    </span>
                                </div>
                                <div className="flex-1" />
                            </div>

                            {/* Actual Rooms */}
                            {typeRooms.map((room) => {
                                const statusName = room.operational_status_id?.status_name || "Vacant";
                                return renderRow(
                                    `room-${room.id}`,
                                    `Room ${room.room_number}`,
                                    statusName,
                                    room.id,
                                    type.id,
                                    false,
                                    (room as { is_ooo?: boolean }).is_ooo
                                );
                            })}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
