"use client";

import { useMemo } from "react";
import Link from "next/link";
import { format, addDays } from "date-fns";
import { ArrowUpDown, Plus } from "lucide-react";
import { CalendarData } from "../index";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

interface TimelineGridProps {
    data: CalendarData;
    startDate: Date;
    numDays: number;
}

export function TimelineGrid({ data, startDate, numDays }: TimelineGridProps) {
    const dateCols = useMemo(() => {
        return Array.from({ length: numDays }).map((_, i) => addDays(startDate, i));
    }, [startDate, numDays]);

    const getManilaISOString = (d: Date = new Date()) => {
        const manilaDate = new Date(d.getTime() + 8 * 60 * 60 * 1000);
        return manilaDate.toISOString().replace('Z', '');
    };

    const getStatusColors = (status: string) => {
        switch (status) {
            case "Pending":
                return "bg-amber-100 border-amber-300 text-amber-800 dark:bg-amber-900/40 dark:border-amber-700 dark:text-amber-300";
            case "Checked-In":
                return "bg-blue-100 border-blue-300 text-blue-800 dark:bg-blue-900/40 dark:border-blue-700 dark:text-blue-300";
            case "Checked-Out":
                return "bg-slate-100 border-slate-300 text-slate-600 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-400";
            default:
                return "bg-muted border-muted-foreground/30 text-muted-foreground";
        }
    };

    const renderRow = (
        key: string,
        label: string,
        subLabel: string | null,
        roomId: number | null,
        typeId: number,
        isUnassigned: boolean
    ) => {
        return (
            <div key={key} className="flex border-b border-muted/50 group/row hover:bg-muted/10 transition-colors">
                {/* Y-Axis Label (Sticky Left) */}
                <div className="w-[130px] sm:w-[200px] shrink-0 border-r border-muted/50 p-3 sticky left-0 z-20 bg-card group-hover/row:bg-muted/30 transition-colors flex flex-col justify-center">
                    <span className="font-semibold text-sm truncate">{label}</span>
                    {subLabel && <span className="text-xs text-muted-foreground truncate">{subLabel}</span>}
                </div>

                {/* X-Axis Grid Cells */}
                {dateCols.map((d) => {
                    const dateStr = format(d, "yyyy-MM-dd");

                    // Find if this date falls within a reservation for this room
                    const res = data.reservations?.find((r) => {
                        const matchesRoom = isUnassigned
                            ? r.room_id === null && r.room_type_id === typeId
                            : r.room_id === roomId;
                            
                        if (!matchesRoom || !r.check_in_date || !r.check_out_date) return false;
                        
                        return dateStr >= r.check_in_date && dateStr < r.check_out_date;
                    });

                    // Check for blocking tasks
                    let blockedTask = null;
                    if (!res && !isUnassigned && data.blockingTasks) {
                        blockedTask = data.blockingTasks.find((t) => {
                            const tRoomId = typeof t.room_id === 'object' && t.room_id !== null ? t.room_id.id : t.room_id;
                            if (Number(tRoomId) !== Number(roomId)) return false;
                            
                            const start = t.start_time || t.created_at || getManilaISOString();
                            let end = t.target_completion_time || t.actual_completion_time;
                            if (!end) {
                                const endDateObj = new Date(start);
                                endDateObj.setDate(endDateObj.getDate() + 1); // Assume 1 day block if no target time
                                end = getManilaISOString(endDateObj);
                            }
                            
                            const blockStart = format(new Date(start), "yyyy-MM-dd");
                            const blockEnd = format(new Date(end), "yyyy-MM-dd");
                            
                            return dateStr >= blockStart && dateStr <= blockEnd;
                        });
                    }

                    if (!res && !blockedTask) {
                        const isWeekend = d.getDay() === 0 || d.getDay() === 6;
                        const isTodayCell = dateStr === format(new Date(), "yyyy-MM-dd");
                        const nextCheckOut = format(addDays(d, 2), "yyyy-MM-dd");
                        const bookingUrl = `/hos/room-booking?mode=${isTodayCell ? "walk-in" : "advance"}&roomTypeId=${typeId}${roomId ? `&roomId=${roomId}` : ""}&checkIn=${dateStr}&checkOut=${nextCheckOut}`;
                        const showAlwaysPlus = (subLabel || "").toLowerCase() === "vacant" && dateStr === format(startDate, "yyyy-MM-dd");
                        return (
                            <Link
                                key={dateStr}
                                href={bookingUrl}
                                title={`Click to book ${label} starting ${dateStr}`}
                                className={`group/cell flex-1 min-w-[70px] md:min-w-[90px] border-r border-border/40 p-1 flex items-center justify-center cursor-pointer transition-colors hover:bg-blue-50/70 dark:hover:bg-blue-950/30 ${
                                    isTodayCell ? "bg-blue-50/35 dark:bg-blue-950/20" : isWeekend ? "bg-amber-50/35 dark:bg-amber-950/15" : ""
                                }`}
                            >
                                <span
                                    className={`w-7 h-7 rounded-lg bg-background border border-border text-muted-foreground group-hover/cell:bg-blue-600 group-hover/cell:text-white group-hover/cell:border-blue-600 shadow-xs flex items-center justify-center transition-all ${
                                        showAlwaysPlus ? "opacity-100" : "opacity-0 scale-90 group-hover/cell:opacity-100 group-hover/cell:scale-100"
                                    }`}
                                >
                                    <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                                </span>
                            </Link>
                        );
                    }

                    // Render Blocked Room Item
                    if (blockedTask) {
                        const start = blockedTask.start_time || blockedTask.created_at || getManilaISOString();
                        const blockStart = format(new Date(start), "yyyy-MM-dd");
                        
                        let end = blockedTask.target_completion_time || blockedTask.actual_completion_time;
                        if (!end) {
                            const endDateObj = new Date(start);
                            endDateObj.setDate(endDateObj.getDate() + 1);
                            end = getManilaISOString(endDateObj);
                        }
                        const blockEnd = format(new Date(end), "yyyy-MM-dd");

                        const isStart = dateStr === blockStart;
                        const isEnd = dateStr === blockEnd;
                        const colorClasses = "bg-red-100 border-red-300 text-red-800 dark:bg-red-900/40 dark:border-red-700 dark:text-red-300";
                        
                        return (
                            <div key={dateStr} className="flex-1 min-w-[70px] md:min-w-[90px] border-r border-muted/20 relative py-1.5 px-0.5">
                                <TooltipProvider delayDuration={200}>
                                    <Tooltip>
                                        <TooltipTrigger asChild>
                                            <div
                                                className={`absolute inset-y-1.5 inset-x-0 border-y ${colorClasses} shadow-sm z-10 flex items-center overflow-hidden cursor-pointer
                                                    ${isStart ? "rounded-l-lg border-l ml-1" : "border-l-0"}
                                                    ${isEnd ? "rounded-r-lg border-r mr-1" : "border-r-0"}
                                                `}
                                            >
                                                {(isStart || dateStr === format(startDate, "yyyy-MM-dd")) && (
                                                    <span className="text-[10px] md:text-xs font-semibold px-2 truncate whitespace-nowrap z-20 sticky left-0">
                                                        Maintenance
                                                    </span>
                                                )}
                                            </div>
                                        </TooltipTrigger>
                                        <TooltipContent className="space-y-1.5 p-3 rounded-xl shadow-xl border-red-200">
                                            <div className="font-bold border-b pb-1 mb-1 text-red-600">Room Blocked</div>
                                            <div className="text-xs">
                                                <span className="font-semibold block">{blockedTask.task_type}</span>
                                                <span className="text-muted-foreground block mt-1">{blockedTask.task_description || 'No description provided'}</span>
                                                <span className="text-muted-foreground block mt-2 text-[10px]">Status: {blockedTask.status}</span>
                                            </div>
                                        </TooltipContent>
                                    </Tooltip>
                                </TooltipProvider>
                            </div>
                        );
                    }

                    // Render Reservation Block
                    if (!res) return null; // Should never happen
                    const resInfo = res;
                    const isStart = resInfo?.check_in_date === dateStr;
                    
                    // The night before checkout is the last 'night_date'
                    // So if next day is checkout date, this is the end block.
                    const nextDayStr = format(addDays(d, 1), "yyyy-MM-dd");
                    const isEnd = resInfo?.check_out_date === nextDayStr;

                    const colorClasses = getStatusColors(resInfo?.status || "");
                    const guestName = resInfo?.guest_id 
                        ? `${resInfo.guest_id.first_name} ${resInfo.guest_id.last_name}` 
                        : "Unknown Guest";
                    const initials = resInfo?.guest_id
                        ? `${resInfo.guest_id.first_name?.[0] || ""}${resInfo.guest_id.last_name?.[0] || ""}`.toUpperCase() || "GU"
                        : "GU";

                    return (
                        <div key={dateStr} className="flex-1 min-w-[70px] md:min-w-[90px] border-r border-border/30 relative py-1.5 px-0.5">
                            <TooltipProvider delayDuration={200}>
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <div
                                            className={`absolute inset-y-1.5 inset-x-0 border-y ${colorClasses} shadow-xs z-10 flex items-center gap-1.5 overflow-hidden cursor-pointer hover:brightness-95 transition
                                                ${isStart ? "rounded-l-xl border-l ml-1 pl-1.5" : "border-l-0"}
                                                ${isEnd ? "rounded-r-xl border-r mr-1 pr-1.5" : "border-r-0"}
                                            `}
                                        >
                                            {/* Only show avatar & text on the start block, or if it's the first day visible in the current view */}
                                            {(isStart || dateStr === format(startDate, "yyyy-MM-dd")) && (
                                                <div className="flex items-center gap-1.5 min-w-0 z-20 sticky left-0 px-1">
                                                    <span className="w-5 h-5 rounded-full bg-current/15 border border-current/25 font-bold text-[9px] flex items-center justify-center shrink-0">
                                                        {initials}
                                                    </span>
                                                    <span className="text-[10px] md:text-xs font-bold truncate whitespace-nowrap">
                                                        {guestName}
                                                    </span>
                                                </div>
                                            )}
                                        </div>
                                    </TooltipTrigger>
                                    <TooltipContent className="space-y-1.5 p-3 rounded-xl shadow-xl">
                                        <div className="font-bold border-b pb-1 mb-1">{guestName}</div>
                                        <div className="text-xs grid grid-cols-2 gap-x-4 gap-y-1">
                                            <span className="text-muted-foreground">Status:</span>
                                            <span className="font-semibold">{resInfo?.status}</span>
                                            <span className="text-muted-foreground">Check-In:</span>
                                            <span>{resInfo?.check_in_date}</span>
                                            <span className="text-muted-foreground">Check-Out:</span>
                                            <span>{resInfo?.check_out_date}</span>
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
                        </div>
                    );
                })}
            </div>
        );
    };

    return (
        <div className="overflow-x-auto w-full pb-4 hide-scrollbar">
            <div className="w-full min-w-max">
                {/* Header Row (Dates) */}
                <div className="flex border-b border-border bg-card sticky top-0 z-30">
                    <div className="w-[130px] sm:w-[200px] shrink-0 border-r border-border px-4 py-3 sticky left-0 z-40 bg-card/95 backdrop-blur-md shadow-[1px_0_5px_-2px_rgba(0,0,0,0.08)] flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase text-muted-foreground tracking-wider">Room / Date</span>
                        <ArrowUpDown className="w-3.5 h-3.5 text-muted-foreground/70" />
                    </div>
                    {dateCols.map((d) => {
                        const isWeekend = d.getDay() === 0 || d.getDay() === 6;
                        const isToday = format(d, "yyyy-MM-dd") === format(new Date(), "yyyy-MM-dd");
                        
                        return (
                            <div 
                                key={d.toISOString()} 
                                className={`flex-1 min-w-[70px] md:min-w-[90px] border-r border-border/50 py-2 px-1 flex flex-col items-center justify-center
                                    ${isToday ? "bg-blue-50/70 dark:bg-blue-950/30 border-b-2 border-b-blue-600" : isWeekend ? "bg-amber-50/45 dark:bg-amber-950/20" : ""}
                                `}
                            >
                                {isToday ? (
                                    <span className="inline-block px-2 py-0.5 rounded-full bg-blue-600 text-white text-[9px] font-extrabold tracking-wider uppercase mb-0.5">
                                        TODAY
                                    </span>
                                ) : (
                                    <div className="h-4" />
                                )}
                                <span className={`text-[10px] font-bold uppercase ${isToday ? "text-blue-600 dark:text-blue-400" : isWeekend ? "text-amber-700 dark:text-amber-400" : "text-muted-foreground"}`}>
                                    {format(d, "EEE")}
                                </span>
                                <span className={`text-sm font-extrabold ${isToday ? "text-blue-700 dark:text-blue-300" : isWeekend ? "text-amber-900 dark:text-amber-200" : "text-foreground"}`}>
                                    {format(d, "d")}
                                </span>
                            </div>
                        );
                    })}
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
                                <div className={`w-[130px] sm:w-[200px] shrink-0 border-r border-border/70 px-4 py-2 sticky left-0 z-30 backdrop-blur-md ${catClass}`}>
                                    <span className="font-extrabold text-[11px] uppercase tracking-wider">
                                        {type.name}
                                    </span>
                                </div>
                                <div className="flex-1" />
                            </div>

                            {/* Actual Rooms */}
                            {typeRooms.map((room) => {
                                const statusName = room.operational_status_id?.status_name || "Unknown";
                                return renderRow(
                                    `room-${room.id}`,
                                    `Room ${room.room_number}`,
                                    statusName,
                                    room.id,
                                    type.id,
                                    false
                                );
                            })}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
