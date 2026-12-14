"use client";

import { useEffect, useState } from "react";
import { ArrowUpFromLine, CalendarPlus, Receipt, RefreshCw } from "lucide-react";

interface DepartureItem {
    reservationId: number;
    guestName: string;
    roomNumber: string;
    roomId: number | null;
    roomTypeName: string;
    status: string;
}

interface DeparturesTableProps {
    departures: DepartureItem[];
    isLoading?: boolean;
    onExtendStay: (departure: DepartureItem) => void;
    onOpenFolio: (departure: DepartureItem) => void;
    checkingOutId: number | null;
    onRefresh?: () => void;
}

function getGuestInitials(name: string): string {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return "GU";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function DeparturesTable({
    departures,
    isLoading,
    onExtendStay,
    onOpenFolio,
    checkingOutId,
    onRefresh,
}: DeparturesTableProps) {
    const [currentTime, setCurrentTime] = useState<Date | null>(null);

    useEffect(() => {
        const initialTimer = setTimeout(() => setCurrentTime(new Date()), 0);
        const interval = setInterval(() => setCurrentTime(new Date()), 15000);
        return () => {
            clearTimeout(initialTimer);
            clearInterval(interval);
        };
    }, []);

    const getRowStyleAndStatus = () => {
        if (!currentTime) return { rowClass: "hover:bg-muted/40", badge: null };

        const checkoutLimit = new Date(currentTime);
        checkoutLimit.setHours(12, 0, 0, 0);

        const warningLimit = new Date(currentTime);
        warningLimit.setHours(11, 0, 0, 0);

        if (currentTime >= checkoutLimit) {
            return {
                rowClass:
                    "bg-rose-50/50 hover:bg-rose-100/50 dark:bg-rose-950/20 dark:hover:bg-rose-900/30 border-l-4 border-l-rose-500",
                badge: (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-600 text-white">
                        Late Checkout / Overstay
                    </span>
                ),
            };
        }
        if (currentTime >= warningLimit) {
            return {
                rowClass:
                    "bg-amber-50/50 hover:bg-amber-100/50 dark:bg-amber-950/20 dark:hover:bg-amber-900/30 border-l-4 border-l-amber-500",
                badge: (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500 text-white">
                        Warning: Under 1 Hr
                    </span>
                ),
            };
        }

        return { rowClass: "hover:bg-muted/40", badge: null };
    };

    return (
        <div className="bg-card text-card-foreground rounded-2xl border border-border shadow-xs overflow-hidden border-t-4 border-t-orange-500 flex flex-col min-h-[380px]">
            <div className="px-5 py-4 border-b border-border flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                    <span className="w-7 h-7 rounded-lg bg-orange-50 dark:bg-orange-950/50 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
                        <ArrowUpFromLine className="w-4 h-4" />
                    </span>
                    <h2 className="font-bold text-base text-foreground">Departures</h2>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-orange-50 dark:bg-orange-950/50 text-orange-700 dark:text-orange-300 border border-orange-200/70 dark:border-orange-800/70 whitespace-nowrap">
                        {departures.length} Scheduled
                    </span>
                </div>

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
                                <div className="h-8 w-24 bg-muted rounded-lg" />
                            </div>
                        ))}
                    </div>
                ) : departures.length === 0 ? (
                    <div className="flex-1 flex flex-col items-center justify-center text-center p-8">
                        <svg className="w-32 h-28 mb-4" viewBox="0 0 160 130" fill="none">
                            <circle cx="80" cy="68" r="46" className="fill-orange-50 dark:fill-orange-950/30" />
                            <circle
                                cx="64"
                                cy="48"
                                r="14"
                                stroke="#64748b"
                                strokeWidth="2.5"
                                fill="#ffffff"
                            />
                            <path
                                d="M58 60L42 88l6 4 5-8 4 3 4-6-4-3 7-12"
                                fill="#fbbf24"
                                stroke="#475569"
                                strokeWidth="2"
                                strokeLinejoin="round"
                            />
                            <path
                                d="M72 58L64 92l7 2 3-9 5 1 2-7-5-1 4-15"
                                fill="#fed7aa"
                                stroke="#475569"
                                strokeWidth="2"
                                strokeLinejoin="round"
                            />
                            <rect
                                x="86"
                                y="72"
                                width="38"
                                height="24"
                                rx="3"
                                fill="#fdba74"
                                stroke="#475569"
                                strokeWidth="2.2"
                            />
                            <path
                                d="M82 72h46"
                                stroke="#475569"
                                strokeWidth="2.8"
                                strokeLinecap="round"
                            />
                            <rect
                                x="96"
                                y="34"
                                width="24"
                                height="22"
                                rx="3"
                                fill="#ffffff"
                                stroke="#475569"
                                strokeWidth="2"
                            />
                            <path d="M96 41h24" stroke="#f97316" strokeWidth="3" />
                        </svg>
                        <h3 className="text-base font-bold text-foreground">
                            No Departures Scheduled for Today
                        </h3>
                        <p className="text-xs text-muted-foreground max-w-xs mt-1 leading-relaxed">
                            No guests are scheduled to check out today. All current guests are
                            fully settled.
                        </p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="border-b border-border text-[11px] font-bold uppercase tracking-wider text-muted-foreground bg-muted/30">
                                    <th className="py-3 px-5">Guest</th>
                                    <th className="py-3 px-4">Room</th>
                                    <th className="py-3 px-5 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border text-xs sm:text-sm">
                                {departures.map((departure) => {
                                    const { rowClass, badge } = getRowStyleAndStatus();
                                    return (
                                        <tr
                                            key={departure.reservationId}
                                            className={`transition ${rowClass}`}
                                        >
                                            <td className="py-3.5 px-5">
                                                <div className="flex items-center gap-3">
                                                    <div className="w-8 h-8 rounded-full bg-orange-100 dark:bg-orange-950/70 text-orange-800 dark:text-orange-300 font-bold text-xs flex items-center justify-center shrink-0">
                                                        {getGuestInitials(departure.guestName)}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <div className="font-semibold text-foreground truncate flex flex-wrap items-center gap-1.5">
                                                            <span>{departure.guestName}</span>
                                                            {badge}
                                                        </div>
                                                        <div className="text-[11px] text-muted-foreground">
                                                            RES-{departure.reservationId}
                                                        </div>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="py-3.5 px-4">
                                                <div className="font-semibold text-foreground">
                                                    {departure.roomNumber}
                                                </div>
                                                {departure.roomTypeName ? (
                                                    <div className="text-[11px] text-muted-foreground truncate">
                                                        {departure.roomTypeName}
                                                    </div>
                                                ) : null}
                                            </td>
                                            <td className="py-3.5 px-5 text-right">
                                                <div className="flex justify-end items-center gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => onExtendStay(departure)}
                                                        disabled={checkingOutId === departure.reservationId}
                                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border bg-card hover:bg-amber-50 dark:hover:bg-amber-950/40 hover:text-amber-700 dark:hover:text-amber-300 text-xs font-semibold transition disabled:opacity-50 cursor-pointer"
                                                    >
                                                        <CalendarPlus className="w-3.5 h-3.5" />
                                                        <span>Extend</span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => onOpenFolio(departure)}
                                                        disabled={checkingOutId === departure.reservationId}
                                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-xs font-semibold shadow-2xs transition disabled:opacity-50 cursor-pointer"
                                                    >
                                                        <Receipt className="w-3.5 h-3.5" />
                                                        <span>Check-Out / Folio</span>
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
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
