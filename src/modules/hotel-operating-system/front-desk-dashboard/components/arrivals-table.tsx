"use client";

import { useEffect, useState } from "react";
import { ArrowDownToLine, CheckCircle2, LogIn, Plus, RefreshCw } from "lucide-react";

interface ArrivalItem {
    reservationId: number;
    guestName: string;
    roomTypeName: string;
    roomTypeId: number | null;
    status: string;
    roomId: number | null;
    roomNumber: string | null;
}

interface ArrivalsTableProps {
    arrivals: ArrivalItem[];
    isLoading?: boolean;
    onCheckIn: (arrival: ArrivalItem) => void;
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
    onAddArrival,
    onRefresh,
}: ArrivalsTableProps) {
    const [currentTime, setCurrentTime] = useState<Date | null>(null);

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

    return (
        <div className="bg-card text-card-foreground rounded-2xl border border-border shadow-xs overflow-hidden border-t-4 border-t-emerald-500 flex flex-col min-h-[380px]">
            <div className="px-5 py-4 border-b border-border flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                    <span className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                        <ArrowDownToLine className="w-4 h-4" />
                    </span>
                    <h2 className="font-bold text-base text-foreground">Arrivals</h2>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/70 whitespace-nowrap">
                        {pendingCount} Scheduled Today
                    </span>
                </div>

                <div className="flex items-center gap-2">
                    {onAddArrival ? (
                        <button
                            type="button"
                            onClick={onAddArrival}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-foreground hover:bg-muted transition cursor-pointer"
                        >
                            <Plus className="w-3.5 h-3.5" /> Add Arrival
                        </button>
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
                                {arrivals.map((arrival) => (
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
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
}
