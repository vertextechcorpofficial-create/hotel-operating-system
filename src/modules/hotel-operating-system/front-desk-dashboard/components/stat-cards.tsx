"use client";

import {
    ArrowDownToLine,
    ArrowUpFromLine,
    Building2,
    CheckCircle2,
    Clock,
    TrendingUp,
} from "lucide-react";

interface StatsData {
    totalRooms: number;
    availableRooms: number;
    pendingArrivals: number;
    totalArrivals: number;
    pendingDepartures: number;
    totalDepartures: number;
    completedCheckouts: number;
}

interface StatCardsProps {
    stats: StatsData;
    isLoading?: boolean;
}

export function StatCards({ stats, isLoading }: StatCardsProps) {
    const totalRooms = Math.max(0, stats.totalRooms || 0);
    const availableRooms = Math.max(0, stats.availableRooms || 0);
    const availPct =
        totalRooms > 0 ? Math.min(100, Math.round((availableRooms / totalRooms) * 100)) : 0;

    const circumference = 163.36;
    const ringOffset = circumference - (availPct / 100) * circumference;

    const totalArrivals = Math.max(0, stats.totalArrivals || 0);
    const pendingArrivals = Math.max(0, stats.pendingArrivals || 0);
    const arrivalsBarPct =
        totalArrivals > 0
            ? Math.min(100, Math.round((pendingArrivals / totalArrivals) * 100))
            : 100;

    const totalDepartures = Math.max(0, stats.totalDepartures || 0);
    const pendingDepartures = Math.max(0, stats.pendingDepartures || 0);
    const departuresBarPct =
        totalDepartures > 0
            ? Math.min(100, Math.round((pendingDepartures / totalDepartures) * 100))
            : 15;

    if (isLoading) {
        return (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {[0, 1, 2].map((idx) => (
                    <div
                        key={idx}
                        className="rounded-2xl border border-border bg-card p-5 shadow-xs animate-pulse space-y-4"
                    >
                        <div className="flex items-start justify-between">
                            <div className="space-y-2">
                                <div className="h-3 w-28 bg-muted rounded" />
                                <div className="h-9 w-14 bg-muted rounded" />
                                <div className="h-3 w-36 bg-muted rounded" />
                            </div>
                            <div className="w-11 h-11 rounded-full bg-muted" />
                        </div>
                        <div className="h-2 w-full bg-muted rounded-full" />
                    </div>
                ))}
            </div>
        );
    }

    return (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Card 1: Rooms Available */}
            <div className="rounded-2xl border border-blue-200/80 dark:border-blue-900/70 bg-gradient-to-br from-white via-blue-50/70 to-blue-100/80 dark:from-card dark:via-blue-950/30 dark:to-blue-900/30 p-5 shadow-xs hover:shadow-md transition-all relative overflow-hidden">
                <div className="flex items-start justify-between">
                    <div>
                        <span className="text-xs font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400">
                            Rooms Available
                        </span>
                        <div className="text-4xl font-extrabold text-foreground mt-2 tracking-tight tabular-nums">
                            {availableRooms}
                        </div>
                        <p className="text-xs text-muted-foreground font-medium mt-1">
                            {availableRooms} out of {totalRooms} rooms available
                        </p>
                    </div>

                    <div className="w-11 h-11 rounded-full bg-blue-600 text-white flex items-center justify-center shadow-md shadow-blue-600/25 shrink-0">
                        <Building2 className="w-5 h-5" />
                    </div>
                </div>

                <div className="mt-4 flex items-center justify-between gap-4">
                    <div className="flex-1 space-y-2.5 min-w-0">
                        <div className="w-full h-2 bg-blue-100 dark:bg-blue-950/60 rounded-full overflow-hidden">
                            <div
                                className="h-full bg-blue-600 dark:bg-blue-500 rounded-full transition-all duration-500"
                                style={{ width: `${availPct}%` }}
                            />
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-100/90 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300">
                                <TrendingUp className="w-3 h-3" /> {availPct}% available
                            </span>
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white/90 dark:bg-card/90 text-blue-700 dark:text-blue-300 border border-blue-200/70 dark:border-blue-800/70">
                                <Clock className="w-3 h-3" /> Available today
                            </span>
                        </div>
                    </div>

                    <div className="relative w-16 h-16 shrink-0 flex items-center justify-center">
                        <svg className="w-16 h-16 -rotate-90" viewBox="0 0 64 64">
                            <circle
                                cx="32"
                                cy="32"
                                r="26"
                                fill="none"
                                className="stroke-blue-100 dark:stroke-blue-950"
                                strokeWidth="5.5"
                            />
                            <circle
                                cx="32"
                                cy="32"
                                r="26"
                                fill="none"
                                className="stroke-blue-600 dark:stroke-blue-400 transition-all duration-500"
                                strokeWidth="5.5"
                                strokeLinecap="round"
                                strokeDasharray={circumference}
                                strokeDashoffset={ringOffset}
                            />
                        </svg>
                        <div className="absolute inset-0 flex flex-col items-center justify-center text-center leading-none">
                            <span className="text-[11px] font-extrabold text-foreground tabular-nums">
                                {availableRooms} / {totalRooms}
                            </span>
                            <span className="text-[9px] font-medium text-muted-foreground mt-0.5">
                                Rooms
                            </span>
                        </div>
                    </div>
                </div>
            </div>

            {/* Card 2: Pending Arrivals */}
            <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-900/70 bg-gradient-to-br from-white via-emerald-50/70 to-emerald-100/80 dark:from-card dark:via-emerald-950/30 dark:to-emerald-900/30 p-5 shadow-xs hover:shadow-md transition-all flex flex-col justify-between">
                <div className="flex items-start justify-between">
                    <div>
                        <span className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                            Pending Arrivals
                        </span>
                        <div className="text-4xl font-extrabold text-emerald-950 dark:text-emerald-100 mt-2 tracking-tight tabular-nums">
                            {pendingArrivals}
                        </div>
                        <p className="text-xs text-muted-foreground font-medium mt-1">
                            Out of {totalArrivals} scheduled today
                        </p>
                    </div>
                    <div className="w-11 h-11 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-md shadow-emerald-500/25 shrink-0">
                        <ArrowDownToLine className="w-5 h-5" />
                    </div>
                </div>

                <div className="mt-5 space-y-2.5">
                    <div className="w-full h-2 bg-emerald-100 dark:bg-emerald-950/60 rounded-full overflow-hidden">
                        <div
                            className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                            style={{ width: `${arrivalsBarPct}%` }}
                        />
                    </div>
                    <div>
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100/90 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300">
                            {pendingArrivals > 0 ? (
                                <>
                                    <Clock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                    <span>{pendingArrivals} scheduled • Ready for Check-In</span>
                                </>
                            ) : (
                                <>
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                    <span>0 scheduled • All Caught Up</span>
                                </>
                            )}
                        </span>
                    </div>
                </div>
            </div>

            {/* Card 3: Pending Departures */}
            <div className="rounded-2xl border border-orange-200/80 dark:border-orange-900/70 bg-gradient-to-br from-white via-orange-50/70 to-orange-100/80 dark:from-card dark:via-orange-950/30 dark:to-orange-900/30 p-5 shadow-xs hover:shadow-md transition-all flex flex-col justify-between">
                <div className="flex items-start justify-between">
                    <div>
                        <span className="text-xs font-bold uppercase tracking-wider text-orange-700 dark:text-orange-400">
                            Pending Departures
                        </span>
                        <div className="text-4xl font-extrabold text-orange-950 dark:text-orange-100 mt-2 tracking-tight tabular-nums">
                            {pendingDepartures}
                        </div>
                        <p className="text-xs text-muted-foreground font-medium mt-1">
                            {stats.completedCheckouts || 0} already checked out
                        </p>
                    </div>
                    <div className="w-11 h-11 rounded-full bg-orange-500 text-white flex items-center justify-center shadow-md shadow-orange-500/25 shrink-0">
                        <ArrowUpFromLine className="w-5 h-5" />
                    </div>
                </div>

                <div className="mt-5 space-y-2.5">
                    <div className="w-full h-2 bg-orange-100 dark:bg-orange-950/60 rounded-full overflow-hidden">
                        <div
                            className="h-full bg-orange-500 rounded-full transition-all duration-500"
                            style={{ width: `${departuresBarPct}%` }}
                        />
                    </div>
                    <div>
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-orange-100/90 dark:bg-orange-950/70 text-orange-800 dark:text-orange-300">
                            <span className="w-2 h-2 rounded-full bg-orange-500" />
                            <span>
                                {pendingDepartures > 0
                                    ? `${pendingDepartures} remaining • Action Needed`
                                    : "0 remaining • Ready"}
                            </span>
                        </span>
                    </div>
                </div>
            </div>
        </div>
    );
}
