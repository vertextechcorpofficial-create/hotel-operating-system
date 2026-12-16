"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
    ArrowDownToLine,
    CheckCircle2,
    ChevronDown,
    ChevronRight,
    LogIn,
    Plus,
    RefreshCw,
} from "lucide-react";

interface ArrivalItem {
    reservationId: number;
    guestName: string;
    roomTypeName: string;
    roomTypeId: number | null;
    status: string;
    roomId: number | null;
    roomNumber: string | null;
    roomHousekeepingStatusId?: number | null;
    groupId?: string | null;
    isGroupBlock?: boolean;
}

interface ArrivalsTableProps {
    arrivals: ArrivalItem[];
    isLoading?: boolean;
    onCheckIn: (arrival: ArrivalItem) => void;
    onBatchCheckIn?: (items: ArrivalItem[], onBlockedExpand: () => void) => Promise<void> | void;
    batchCheckingIn?: boolean;
    onAddArrival?: () => void;
    onRefresh?: () => void;
}

function getGuestInitials(name: string): string {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return "GU";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function ArrivalsTable({
    arrivals,
    isLoading,
    onCheckIn,
    onBatchCheckIn,
    batchCheckingIn = false,
    onAddArrival,
    onRefresh,
}: ArrivalsTableProps) {
    const [currentTime, setCurrentTime] = useState<Date | null>(null);
    const [expandedBundles, setExpandedBundles] = useState<Record<string, boolean>>({});

    useEffect(() => {
        const initialTimer = setTimeout(() => setCurrentTime(new Date()), 0);
        const interval = setInterval(() => setCurrentTime(new Date()), 15000);
        return () => {
            clearTimeout(initialTimer);
            clearInterval(interval);
        };
    }, []);

    const getCheckInStatus = (arrival: ArrivalItem) => {
        if (!currentTime || arrival.status === "Checked-In") return null;

        const checkInStart = new Date(currentTime);
        checkInStart.setHours(14, 0, 0, 0);

        if (currentTime >= checkInStart) {
            return (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
                    Ready for Check-In
                </span>
            );
        }
        return (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium border border-border text-muted-foreground">
                Check-in 2:00 PM
            </span>
        );
    };

    const pendingCount = arrivals.filter((a) => a.status !== "Checked-In").length;

    const arrivalGroups = useMemo(() => {
        const map = new Map<string, { key: string; guestName: string; items: ArrivalItem[] }>();
        for (const item of arrivals) {
            const normKey = item.guestName.trim().toLowerCase() || `res-${item.reservationId}`;
            const existing = map.get(normKey);
            if (existing) {
                existing.items.push(item);
            } else {
                map.set(normKey, {
                    key: normKey,
                    guestName: item.guestName,
                    items: [item],
                });
            }
        }
        return Array.from(map.values());
    }, [arrivals]);

    const multiRoomBundles = arrivalGroups.filter(
        (g) => g.items.length >= 5 || g.items.some((i) => i.isGroupBlock)
    );
    const multiRoomCount = multiRoomBundles.reduce((acc, g) => acc + g.items.length, 0);

    const toggleBundle = (key: string) => {
        setExpandedBundles((prev) => ({ ...prev, [key]: !prev[key] }));
    };

    return (
        <div className="bg-card text-card-foreground rounded-2xl border border-border shadow-xs overflow-hidden border-t-4 border-t-emerald-500 flex flex-col min-h-[380px]">
            <div className="px-5 py-4 border-b border-border flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                    <span className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                        <ArrowDownToLine className="w-4 h-4" />
                    </span>
                    <h2 className="font-bold text-base text-foreground">Arrivals</h2>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/70 whitespace-nowrap">
                        {multiRoomBundles.length > 0 && arrivalGroups.length === multiRoomBundles.length
                            ? `${multiRoomBundles.length} Group Booking (${multiRoomCount} Rooms)`
                            : `${pendingCount} Scheduled Today`}
                    </span>
                </div>

                <div className="flex items-center gap-2">
                    {onAddArrival ? (
                        <Link
                            href="/hos/room-booking"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-foreground hover:bg-muted transition cursor-pointer"
                        >
                            <Plus className="w-3.5 h-3.5" /> Add Arrival
                        </Link>
                    ) : null}
                    {onRefresh ? (
                        <button
                            type="button"
                            onClick={onRefresh}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-muted-foreground hover:text-foreground hover:bg-muted transition cursor-pointer"
                        >
                            <RefreshCw className="w-3.5 h-3.5" /> Refresh
                        </button>
                    ) : null}
                </div>
            </div>

            <div className="flex-1 flex flex-col">
                {isLoading ? (
                    <div className="divide-y divide-border p-2">
                        {[1, 2, 3].map((i) => (
                            <div
                                key={i}
                                className="flex items-center justify-between gap-3 px-4 py-4 animate-pulse"
                            >
                                <div className="flex items-center gap-3">
                                    <div className="w-8 h-8 rounded-full bg-muted" />
                                    <div className="space-y-1.5">
                                        <div className="h-3.5 w-28 bg-muted rounded" />
                                        <div className="h-3 w-20 bg-muted rounded" />
                                    </div>
                                </div>
                                <div className="h-8 w-20 bg-muted rounded-lg" />
                            </div>
                        ))}
                    </div>
                ) : arrivals.length === 0 ? (
                    <div className="flex-1 flex flex-col items-center justify-center text-center p-8">
                        <svg className="w-32 h-28 mb-4" viewBox="0 0 160 130" fill="none">
                            <circle cx="80" cy="68" r="46" className="fill-muted/70" />
                            <path
                                d="M52 96h56"
                                stroke="#475569"
                                strokeWidth="3"
                                strokeLinecap="round"
                            />
                            <circle
                                cx="60"
                                cy="103"
                                r="6"
                                fill="#94a3b8"
                                stroke="#475569"
                                strokeWidth="2.5"
                            />
                            <circle
                                cx="100"
                                cy="103"
                                r="6"
                                fill="#94a3b8"
                                stroke="#475569"
                                strokeWidth="2.5"
                            />
                            <path
                                d="M56 96V48c0-13.255 10.745-24 24-24s24 10.745 24 24v48"
                                stroke="#d97706"
                                strokeWidth="3.5"
                                strokeLinecap="round"
                            />
                            <circle
                                cx="80"
                                cy="21"
                                r="4"
                                fill="#f59e0b"
                                stroke="#475569"
                                strokeWidth="2"
                            />
                            <rect
                                x="64"
                                y="64"
                                width="24"
                                height="30"
                                rx="4"
                                fill="#fb7185"
                                stroke="#475569"
                                strokeWidth="2.2"
                            />
                            <rect
                                x="76"
                                y="72"
                                width="22"
                                height="22"
                                rx="3.5"
                                fill="#60a5fa"
                                stroke="#475569"
                                strokeWidth="2.2"
                            />
                            <rect
                                x="108"
                                y="34"
                                width="24"
                                height="30"
                                rx="4"
                                fill="#d1fae5"
                                stroke="#475569"
                                strokeWidth="2"
                            />
                            <path
                                d="M114 43l3 3 6-6M114 53l3 3 6-6"
                                stroke="#059669"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                            />
                        </svg>
                        <h3 className="text-base font-bold text-foreground">
                            No Arrivals Scheduled for Today
                        </h3>
                        <p className="text-xs text-muted-foreground max-w-xs mt-1 leading-relaxed">
                            Your arrivals schedule is completely clear. Any walk-ins or late
                            bookings will appear here.
                        </p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="border-b border-border text-[11px] font-bold uppercase tracking-wider text-muted-foreground bg-muted/30">
                                    <th className="py-3 px-5">Guest</th>
                                    <th className="py-3 px-4">Room &amp; Type</th>
                                    <th className="py-3 px-5 text-right">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border text-xs sm:text-sm">
                                {arrivalGroups.flatMap((group) => {
                                    const isBundle =
                                        group.items.length >= 5 ||
                                        group.items.some((i) => i.isGroupBlock);
                                    if (!isBundle) {
                                        return group.items.map((arrival) => (
                                            <tr
                                                key={arrival.reservationId}
                                                className="hover:bg-muted/40 transition"
                                            >
                                                <td className="py-3.5 px-5">
                                                    <div className="flex items-center gap-3">
                                                        <div className="w-8 h-8 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0">
                                                            {getGuestInitials(arrival.guestName)}
                                                        </div>
                                                        <div className="min-w-0">
                                                            <div className="font-semibold text-foreground truncate flex flex-wrap items-center gap-1.5">
                                                                <span>{arrival.guestName}</span>
                                                                {getCheckInStatus(arrival)}
                                                            </div>
                                                            <div className="text-[11px] text-muted-foreground">
                                                                RES-{arrival.reservationId}
                                                            </div>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="py-3.5 px-4">
                                                    <div className="font-semibold text-foreground">
                                                        {arrival.roomNumber || "Unassigned"}
                                                    </div>
                                                    <div className="text-[11px] text-muted-foreground truncate">
                                                        {arrival.roomTypeName}
                                                    </div>
                                                </td>
                                                <td className="py-3.5 px-5 text-right">
                                                    {arrival.status === "Checked-In" ? (
                                                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800">
                                                            <CheckCircle2 className="w-3 h-3" />
                                                            Checked In
                                                        </span>
                                                    ) : (
                                                        <button
                                                            type="button"
                                                            onClick={() => onCheckIn(arrival)}
                                                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-2xs transition cursor-pointer"
                                                        >
                                                            <LogIn className="w-3.5 h-3.5" />
                                                            <span>Check In</span>
                                                        </button>
                                                    )}
                                                </td>
                                            </tr>
                                        ));
                                    }

                                    const isExpanded = Boolean(expandedBundles[group.key]);
                                    const sortedItems = [...group.items].sort(
                                        (a, b) => a.reservationId - b.reservationId
                                    );
                                    const firstId = sortedItems[0].reservationId;
                                    const lastId = sortedItems[sortedItems.length - 1].reservationId;
                                    const groupTargetId =
                                        sortedItems.find((i) => i.groupId)?.groupId ||
                                        `GRP-RES-${firstId}`;
                                    const isFormalGroupBlock = sortedItems.some(
                                        (i) => i.isGroupBlock
                                    );
                                    const checkedInCount = sortedItems.filter(
                                        (i) => i.status === "Checked-In"
                                    ).length;
                                    const pendingItems = sortedItems.filter(
                                        (i) => i.status !== "Checked-In"
                                    );
                                    const assignedItems = sortedItems.filter((i) => Boolean(i.roomNumber));
                                    const unassignedCount = sortedItems.length - assignedItems.length;
                                    const roomSummaryParts: string[] = [];
                                    if (assignedItems.length > 0) {
                                        const firstAssigned = assignedItems[0];
                                        roomSummaryParts.push(
                                            assignedItems.length === 1
                                                ? `${firstAssigned.roomNumber} ${firstAssigned.roomTypeName}`
                                                : `${assignedItems.length} Assigned`
                                        );
                                    }
                                    if (unassignedCount > 0) {
                                        roomSummaryParts.push(`${unassignedCount} Unassigned`);
                                    }

                                    return (
                                        <Fragment key={group.key}>
                                            <tr className="hover:bg-muted/40 transition">
                                                <td className="py-3.5 px-5">
                                                    <div className="flex items-center gap-2.5">
                                                        <button
                                                            type="button"
                                                            onClick={() => toggleBundle(group.key)}
                                                            aria-expanded={isExpanded}
                                                            aria-label={`Toggle rooms breakdown for ${group.guestName}`}
                                                            className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition cursor-pointer shrink-0"
                                                        >
                                                            {isExpanded ? (
                                                                <ChevronDown className="w-4 h-4" />
                                                            ) : (
                                                                <ChevronRight className="w-4 h-4" />
                                                            )}
                                                        </button>
                                                        <div className="w-8 h-8 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0">
                                                            {getGuestInitials(group.guestName)}
                                                        </div>
                                                        <div className="min-w-0">
                                                            <div className="font-semibold text-foreground flex flex-wrap items-center gap-1.5">
                                                                <span>{group.guestName}</span>
                                                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/70">
                                                                    Group Booking
                                                                </span>
                                                            </div>
                                                            <div className="text-[11px] text-muted-foreground mt-0.5">
                                                                RES-{firstId} – RES-{lastId} &bull;{" "}
                                                                {sortedItems.length} Rooms &bull; Check-in 2:00 PM
                                                            </div>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="py-3.5 px-4">
                                                    <div className="font-semibold text-foreground">
                                                        {sortedItems.length} Rooms
                                                    </div>
                                                    <div className="text-[11px] text-muted-foreground">
                                                        ({roomSummaryParts.join(" • ")})
                                                    </div>
                                                </td>
                                                <td className="py-3.5 px-5 text-right">
                                                    <div className="inline-flex flex-col items-end gap-1.5">
                                                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-muted text-muted-foreground border border-border">
                                                            {checkedInCount} Checked In &bull;{" "}
                                                            {pendingItems.length} Pending Check-In
                                                        </span>
                                                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                                                            {pendingItems.length > 0 && !isFormalGroupBlock ? (
                                                                <button
                                                                    type="button"
                                                                    disabled={batchCheckingIn}
                                                                    onClick={() => {
                                                                        if (onBatchCheckIn) {
                                                                            void onBatchCheckIn(pendingItems, () =>
                                                                                setExpandedBundles((prev) => ({
                                                                                    ...prev,
                                                                                    [group.key]: true,
                                                                                }))
                                                                            );
                                                                        } else {
                                                                            onCheckIn(pendingItems[0]);
                                                                        }
                                                                    }}
                                                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold shadow-2xs transition cursor-pointer"
                                                                >
                                                                    {batchCheckingIn ? "Checking In..." : "Check In Remaining"}
                                                                </button>
                                                            ) : null}
                                                            <Link
                                                                href={`/hos/group-bookings?group=${encodeURIComponent(groupTargetId)}`}
                                                                className="inline-flex items-center px-2.5 py-1.5 rounded-lg border border-border bg-card hover:bg-muted text-xs font-semibold text-foreground transition"
                                                            >
                                                                Manage Group
                                                            </Link>
                                                        </div>
                                                    </div>
                                                </td>
                                            </tr>

                                            {isExpanded ? (
                                                <tr>
                                                    <td colSpan={3} className="bg-muted/25 px-5 py-3">
                                                        <div className="rounded-xl border border-border bg-card overflow-hidden">
                                                            <div className="px-4 py-2.5 border-b border-border bg-muted/40 flex items-center justify-between text-xs">
                                                                <span className="font-semibold text-foreground">
                                                                    Rooms Breakdown ({sortedItems.length} Rooms)
                                                                </span>
                                                                <span className="text-muted-foreground">
                                                                    {checkedInCount} Checked In &bull;{" "}
                                                                    {pendingItems.length} Pending
                                                                </span>
                                                            </div>
                                                            <div className="divide-y divide-border">
                                                                {sortedItems.map((item) => (
                                                                    <div
                                                                        key={item.reservationId}
                                                                        className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs hover:bg-muted/30"
                                                                    >
                                                                        <div className="flex items-center gap-6 min-w-0">
                                                                            <span className="font-mono font-medium text-foreground w-16 shrink-0">
                                                                                RES-{item.reservationId}
                                                                            </span>
                                                                            <div className="min-w-0">
                                                                                <div className="font-semibold text-foreground">
                                                                                    {item.roomNumber || "Unassigned"}
                                                                                </div>
                                                                                <div className="text-[11px] text-muted-foreground">
                                                                                    {item.roomNumber
                                                                                        ? item.roomTypeName
                                                                                        : "N/A"}
                                                                                </div>
                                                                            </div>
                                                                        </div>

                                                                        <div className="flex items-center gap-4 shrink-0">
                                                                            <span className="text-[11px] text-muted-foreground hidden sm:inline">
                                                                                {item.status === "Checked-In"
                                                                                    ? ""
                                                                                    : "Check-in 2:00 PM"}
                                                                            </span>
                                                                            {item.status === "Checked-In" ? (
                                                                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800">
                                                                                    <CheckCircle2 className="w-3 h-3" />
                                                                                    Checked In
                                                                                </span>
                                                                            ) : item.isGroupBlock ? (
                                                                                <Link
                                                                                    href={`/hos/group-bookings?group=${encodeURIComponent(groupTargetId)}`}
                                                                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-2xs transition"
                                                                                >
                                                                                    <LogIn className="w-3.5 h-3.5" />
                                                                                    <span>Check In in Group</span>
                                                                                </Link>
                                                                            ) : (
                                                                                <button
                                                                                    type="button"
                                                                                    onClick={() => onCheckIn(item)}
                                                                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-2xs transition cursor-pointer"
                                                                                >
                                                                                    <LogIn className="w-3.5 h-3.5" />
                                                                                    <span>Check In</span>
                                                                                </button>
                                                                            )}
                                                                        </div>
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        </div>
                                                    </td>
                                                </tr>
                                            ) : null}
                                        </Fragment>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
}
