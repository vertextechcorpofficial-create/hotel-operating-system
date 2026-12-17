"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { format, addDays } from "date-fns";
import {
    ArrowLeftRight,
    CalendarClock,
    ChevronDown,
    ChevronRight,
    ExternalLink,
    Lock,
    Plus,
    Wrench,
    X,
} from "lucide-react";
import { CalendarData } from "../index";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

interface TimelineGridProps {
    data: CalendarData;
    startDate: Date;
    numDays: number;
    scrollResetTick?: number;
}

interface InspectedReservation {
    id: number;
    roomId: number | null;
    roomLabel: string;
    guestName: string;
    status: string;
    isOverdue: boolean;
    checkIn: string;
    checkOut: string;
    totalNights: number;
    lockedPrice: number | null;
}

export function TimelineGrid({ data, startDate, numDays, scrollResetTick = 0 }: TimelineGridProps) {
    const router = useRouter();
    const scrollContainerRef = useRef<HTMLDivElement | null>(null);
    const dragStateRef = useRef<{ isDragging: boolean; startX: number; scrollLeft: number }>({
        isDragging: false,
        startX: 0,
        scrollLeft: 0,
    });
    const [isDraggingDates, setIsDraggingDates] = useState(false);
    const [collapsedTypes, setCollapsedTypes] = useState<Record<number, boolean>>({});
    const [inspectedRes, setInspectedRes] = useState<InspectedReservation | null>(null);

    useEffect(() => {
        if (scrollResetTick > 0 && scrollContainerRef.current) {
            scrollContainerRef.current.scrollTo({ left: 0, behavior: "smooth" });
        }
    }, [scrollResetTick]);

    useEffect(() => {
        if (!inspectedRes) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") setInspectedRes(null);
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [inspectedRes]);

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
                bar: "bg-blue-600 text-white border-amber-400 ring-2 ring-amber-400/80 dark:bg-blue-700 dark:border-amber-400",
                pill: "bg-amber-400 text-amber-950 border border-amber-300",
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

    const getRoomLiveStatus = (
        roomId: number,
        rawStatusName: string | null,
        isRoomOoo?: boolean
    ) => {
        const hasCheckedInToday = (data.reservations || []).some((r) => {
            if (Number(r.room_id) !== Number(roomId) || r.status !== "Checked-In") return false;
            const checkIn = r.check_in_date || "";
            const rawOut = r.check_out_date || "";
            const visualOut = rawOut && rawOut <= todayStr ? tomorrowStr : rawOut;
            return Boolean(checkIn) && checkIn <= todayStr && visualOut > todayStr;
        });

        const hasBlockedToday =
            Boolean(isRoomOoo) ||
            (data.blockingTasks || []).some((t) => {
                const tRoomId = typeof t.room_id === "object" && t.room_id !== null ? t.room_id.id : t.room_id;
                if (Number(tRoomId) !== Number(roomId)) return false;
                const start = t.start_time || t.created_at || getManilaISOString();
                let end = t.target_completion_time || t.actual_completion_time;
                if (!end) {
                    const endDateObj = new Date(start);
                    endDateObj.setDate(endDateObj.getDate() + 1);
                    end = getManilaISOString(endDateObj);
                }
                const blockStart = format(new Date(start), "yyyy-MM-dd");
                const blockEnd = format(new Date(end), "yyyy-MM-dd");
                return todayStr >= blockStart && todayStr <= blockEnd;
            });

        if (hasBlockedToday) return "Blocked";
        if (hasCheckedInToday) return "Occupied";
        return rawStatusName || "Vacant";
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

        const displayStatus =
            roomId !== null
                ? getRoomLiveStatus(roomId, rawStatusName, isRoomOoo)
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
                        const shortFirstName = resInfo.guest_id?.first_name || guestName.split(" ")[0];
                        const initials = resInfo.guest_id
                            ? `${resInfo.guest_id.first_name?.[0] || ""}${resInfo.guest_id.last_name?.[0] || ""}`.toUpperCase() || "GU"
                            : "GU";

                        const styles = getBarStyles(resInfo.status || "", resInfo.isOverdue);
                        const checkInLabel = format(new Date(`${resInfo.checkIn}T00:00:00`), "MMM d, yyyy");
                        const isCompact = spanCols === 1;

                        return (
                            <TooltipProvider key={`${resInfo.id}-${resInfo.room_id}`} delayDuration={200}>
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setInspectedRes({
                                                    id: resInfo.id,
                                                    roomId,
                                                    roomLabel: label,
                                                    guestName,
                                                    status: resInfo.status || "Reserved",
                                                    isOverdue: resInfo.isOverdue,
                                                    checkIn: resInfo.check_in_date || resInfo.checkIn,
                                                    checkOut: resInfo.check_out_date || resInfo.visualCheckOut,
                                                    totalNights,
                                                    lockedPrice: Number.isFinite(Number(resInfo.locked_price))
                                                        ? Number(resInfo.locked_price)
                                                        : null,
                                                })
                                            }
                                            style={{
                                                left: `calc(${leftPct}% + 4px)`,
                                                width: `calc(${widthPct}% - 8px)`,
                                            }}
                                            className={`absolute top-2 bottom-2 rounded-xl border text-left flex items-center justify-between gap-2 shadow-xs hover:brightness-95 transition cursor-pointer overflow-hidden z-10 ${
                                                isCompact ? "px-2" : "px-3"
                                            } ${styles.bar}`}
                                        >
                                            {isCompact ? (
                                                <div className="flex items-center gap-1.5 min-w-0 w-full">
                                                    <span className="w-5 h-5 rounded-full bg-white/25 font-bold text-[9px] flex items-center justify-center shrink-0">
                                                        {initials}
                                                    </span>
                                                    <span className="text-[11px] font-bold truncate flex-1">
                                                        {shortFirstName}
                                                    </span>
                                                    {resInfo.isOverdue ? (
                                                        <span className="w-2 h-2 rounded-full bg-amber-300 shrink-0" title="Overdue Stayover" />
                                                    ) : null}
                                                </div>
                                            ) : (
                                                <>
                                                    <div className="flex items-center gap-2 min-w-0 sticky left-[148px] sm:left-[218px]">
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
                                                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${styles.pill}`}>
                                                        {styles.label}
                                                    </span>
                                                </>
                                            )}
                                        </button>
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
                                        <div className="text-[10px] text-muted-foreground pt-1 border-t">
                                            Click bar to inspect details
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

    const visibleTypesCount = data.types.filter((t) => data.rooms.some((r) => r.type_id === t.id)).length;

    return (
        <>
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
                    {visibleTypesCount === 0 ? (
                        <div className="py-12 text-center text-xs text-muted-foreground">
                            No rooms match your current search or occupancy filter.
                        </div>
                    ) : (
                        data.types.map((type) => {
                            const typeRooms = data.rooms.filter((r) => r.type_id === type.id);
                            if (typeRooms.length === 0) return null;

                            const isCollapsed = Boolean(collapsedTypes[type.id]);
                            const vacantCount = typeRooms.filter(
                                (r) =>
                                    getRoomLiveStatus(
                                        r.id,
                                        r.operational_status_id?.status_name || "Vacant",
                                        (r as { is_ooo?: boolean }).is_ooo
                                    ).toLowerCase() === "vacant"
                            ).length;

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
                                    {/* Collapsible Room Type Group Header */}
                                    <div className={`flex border-b border-border/80 ${catClass}`}>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setCollapsedTypes((prev) => ({
                                                    ...prev,
                                                    [type.id]: !prev[type.id],
                                                }))
                                            }
                                            className={`w-[140px] sm:w-[210px] shrink-0 border-r border-border/70 px-3 sm:px-4 py-2 sticky left-0 z-30 backdrop-blur-md flex items-center justify-between gap-2 text-left cursor-pointer hover:brightness-95 transition ${catClass}`}
                                        >
                                            <span className="flex items-center gap-1.5 min-w-0">
                                                {isCollapsed ? (
                                                    <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                                                ) : (
                                                    <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                                                )}
                                                <span className="font-extrabold text-[11px] uppercase tracking-wider truncate">
                                                    {type.name}
                                                </span>
                                            </span>
                                            <span className="px-1.5 py-0.5 rounded-md bg-background/70 text-[10px] font-bold shrink-0">
                                                {vacantCount}/{typeRooms.length}
                                            </span>
                                        </button>
                                        <div className="flex-1 flex items-center px-3 text-[11px] font-medium opacity-80">
                                            {vacantCount} vacant • {typeRooms.length} total
                                        </div>
                                    </div>

                                    {/* Actual Rooms */}
                                    {!isCollapsed &&
                                        typeRooms.map((room) => {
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
                        })
                    )}
                </div>
            </div>

            {/* Reservation Quick-Inspect Modal */}
            {inspectedRes ? (
                <div
                    onClick={(e) => {
                        if (e.target === e.currentTarget) setInspectedRes(null);
                    }}
                    className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200"
                >
                    <div
                        role="dialog"
                        aria-modal="true"
                        aria-label={`Reservation details for ${inspectedRes.guestName}`}
                        className="bg-card text-card-foreground border border-border rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-200 ease-out"
                    >
                        <div className="flex items-start justify-between gap-3 pb-3 border-b border-border">
                            <div>
                                <div className="text-[11px] font-bold text-blue-600 dark:text-blue-400">
                                    {inspectedRes.roomLabel} • RES #{inspectedRes.id}
                                </div>
                                <h3 className="text-base font-extrabold text-foreground mt-0.5">
                                    {inspectedRes.guestName}
                                </h3>
                            </div>
                            <button
                                type="button"
                                onClick={() => setInspectedRes(null)}
                                aria-label="Close reservation modal"
                                className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition cursor-pointer"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="rounded-xl bg-muted/40 border border-border p-3.5 space-y-2 text-xs">
                            <div className="flex justify-between">
                                <span className="text-muted-foreground">Status</span>
                                <span className="font-bold text-foreground">
                                    {inspectedRes.isOverdue ? "Overdue Stayover (Checked-In)" : inspectedRes.status}
                                </span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-muted-foreground">Check-In</span>
                                <span className="font-semibold text-foreground">{inspectedRes.checkIn}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-muted-foreground">Check-Out</span>
                                <span className="font-semibold text-foreground">{inspectedRes.checkOut}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-muted-foreground">Duration</span>
                                <span className="font-semibold text-foreground flex items-center gap-1">
                                    <CalendarClock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                                    {inspectedRes.totalNights} {inspectedRes.totalNights === 1 ? "Night" : "Nights"}
                                </span>
                            </div>
                            <div className="flex justify-between pt-2 border-t border-border">
                                <span className="text-muted-foreground font-semibold">Locked Nightly Rate</span>
                                <span className="font-extrabold text-blue-600 dark:text-blue-400">
                                    {inspectedRes.lockedPrice !== null
                                        ? `₱${inspectedRes.lockedPrice.toLocaleString()}`
                                        : "N/A"}
                                </span>
                            </div>
                        </div>

                        <div className="flex items-center justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setInspectedRes(null)}
                                className="px-3.5 py-2 rounded-xl border border-border text-xs font-semibold text-foreground hover:bg-muted transition cursor-pointer"
                            >
                                Close
                            </button>
                            {inspectedRes.roomId ? (
                                <button
                                    type="button"
                                    onClick={() => {
                                        const targetRoomId = inspectedRes.roomId;
                                        setInspectedRes(null);
                                        if (targetRoomId) {
                                            router.push(`/hos/room-management?room=${targetRoomId}`);
                                        }
                                    }}
                                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs transition cursor-pointer"
                                >
                                    <span>Open in Room Management</span>
                                    <ExternalLink className="w-3.5 h-3.5" />
                                </button>
                            ) : null}
                        </div>
                    </div>
                </div>
            ) : null}
        </>
    );
}
