"use client";

import { useCallback, useEffect, useState, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CalendarDays, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { broadcastHosSync, useHosAutoSync } from "./lib/use-auto-sync";

import { StatCards } from "./components/stat-cards";
import { ArrivalsTable } from "./components/arrivals-table";
import { DeparturesTable } from "./components/departures-table";
import { CheckInDialog } from "./components/check-in-dialog";
import { ExtendStayDialog } from "./components/extend-stay-dialog";
import { GuestFolioSheet } from "./components/guest-folio-sheet";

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
    roomHousekeepingStatusId?: number | null;
}

interface DepartureItem {
    reservationId: number;
    guestName: string;
    roomNumber: string;
    roomId: number | null;
    roomTypeName: string;
    status: string;
}

const defaultStats: StatsData = {
    totalRooms: 0,
    availableRooms: 0,
    pendingArrivals: 0,
    totalArrivals: 0,
    pendingDepartures: 0,
    totalDepartures: 0,
    completedCheckouts: 0,
};

export default function FrontDeskDashboardModule() {
    const router = useRouter();
    const [loading, setLoading] = useState(true);
    const [stats, setStats] = useState<StatsData>(defaultStats);
    const [arrivals, setArrivals] = useState<ArrivalItem[]>([]);
    const [departures, setDepartures] = useState<DepartureItem[]>([]);
    const [searchQuery, setSearchQuery] = useState("");
    const [fetchError, setFetchError] = useState<string | null>(null);

    // Check-in dialog state
    const [checkInDialogOpen, setCheckInDialogOpen] = useState(false);
    const [selectedArrival, setSelectedArrival] = useState<ArrivalItem | null>(null);
    const [batchCheckingIn, setBatchCheckingIn] = useState(false);

    // Extend stay dialog state
    const [extendStayDialogOpen, setExtendStayDialogOpen] = useState(false);
    const [selectedDeparture, setSelectedDeparture] = useState<DepartureItem | null>(null);

    // Folio Sheet state
    const [folioOpen, setFolioOpen] = useState(false);
    const [selectedFolioDeparture, setSelectedFolioDeparture] = useState<DepartureItem | null>(null);



    const fetchDashboard = useCallback(async (silent = false) => {
        if (!silent) {
            setLoading(true);
            setFetchError(null);
        }
        try {
            const res = await fetch("/api/hos/front-desk-dashboard", {
                cache: "no-store",
            });
            if (!res.ok) throw new Error("Failed to load dashboard");
            const result = await res.json();
            if (result.data) {
                setStats(result.data.stats || defaultStats);
                setArrivals(result.data.arrivals || []);
                setDepartures(result.data.departures || []);
            }
        } catch {
            if (!silent) {
                setFetchError("Unable to load front desk activity. Please retry.");
                toast.error("Failed to load dashboard data.");
            }
        } finally {
            if (!silent) {
                setLoading(false);
            }
        }
    }, []);

    useEffect(() => {
        void fetchDashboard();
    }, [fetchDashboard]);

    useHosAutoSync(
        ["front-desk", "rooms-calendar", "group-bookings"],
        () => fetchDashboard(true),
        { paused: checkInDialogOpen || extendStayDialogOpen || folioOpen }
    );

    const handleDashboardMutationSuccess = () => {
        broadcastHosSync("front-desk");
        broadcastHosSync("rooms-calendar");
        void fetchDashboard(true);
    };

    // --- Search filter (guest name + room number) ---
    const filteredArrivals = useMemo(() => {
        if (!searchQuery.trim()) return arrivals;
        const q = searchQuery.toLowerCase();
        return arrivals.filter(
            (a) =>
                a.guestName.toLowerCase().includes(q) ||
                (a.roomNumber && a.roomNumber.toLowerCase().includes(q)) ||
                a.roomTypeName.toLowerCase().includes(q)
        );
    }, [arrivals, searchQuery]);

    const filteredDepartures = useMemo(() => {
        if (!searchQuery.trim()) return departures;
        const q = searchQuery.toLowerCase();
        return departures.filter(
            (d) =>
                d.guestName.toLowerCase().includes(q) ||
                d.roomNumber.toLowerCase().includes(q) ||
                d.roomTypeName.toLowerCase().includes(q)
        );
    }, [departures, searchQuery]);

    // --- Handlers ---
    const handleCheckIn = (arrival: ArrivalItem) => {
        setSelectedArrival(arrival);
        setCheckInDialogOpen(true);
    };

    const handleBatchCheckIn = async (
        items: ArrivalItem[],
        onBlockedExpand: () => void
    ) => {
        const unassignedCount = items.filter((i) => !i.roomId).length;
        const dirtyCount = items.filter(
            (i) => Boolean(i.roomId) && i.roomHousekeepingStatusId !== 1
        ).length;

        if (unassignedCount > 0 || dirtyCount > 0) {
            const reasons: string[] = [];
            if (unassignedCount > 0) reasons.push(`${unassignedCount} Unassigned`);
            if (dirtyCount > 0) reasons.push(`${dirtyCount} Dirty`);
            toast.error(
                `Batch check-in blocked: ${reasons.join(" and ")} room(s). Assign Clean rooms or clear Housekeeping first.`
            );
            onBlockedExpand();
            return;
        }

        setBatchCheckingIn(true);
        let checkedCount = 0;
        try {
            for (const item of items) {
                const res = await fetch("/api/hos/front-desk-dashboard/check-in", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        reservationId: item.reservationId,
                        roomId: item.roomId,
                        depositAmount: 1000,
                        depositMethod: "Cash",
                    }),
                });
                if (!res.ok) {
                    const err = await res.json().catch(() => ({}));
                    throw new Error(
                        err.error || `Failed on RES-${item.reservationId}`
                    );
                }
                checkedCount++;
            }
            toast.success(
                `Batch checked in ${checkedCount} room(s) for ${items[0]?.guestName || "group"}.`
            );
            handleDashboardMutationSuccess();
        } catch (err) {
            toast.error(
                err instanceof Error
                    ? `${err.message} (${checkedCount}/${items.length} completed)`
                    : "Batch check-in failed."
            );
            if (checkedCount > 0) {
                handleDashboardMutationSuccess();
            }
        } finally {
            setBatchCheckingIn(false);
        }
    };

    const handleExtendStay = (departure: DepartureItem) => {
        setSelectedDeparture(departure);
        setExtendStayDialogOpen(true);
    };

    const handleOpenFolio = (departure: DepartureItem) => {
        setSelectedFolioDeparture(departure);
        setFolioOpen(true);
    };


    // --- Date display ---
    const today = new Date();
    const dateStr = today.toLocaleDateString("en-US", {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
    });

    return (
        <div className="max-w-[1600px] w-full mx-auto p-2 sm:p-4 lg:p-6 space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
            {/* Header Section */}
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <div>
                    <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-foreground">
                        Today&apos;s Activity
                    </h1>
                    <div className="flex items-center gap-2 mt-1 text-xs sm:text-sm text-muted-foreground font-medium">
                        <CalendarDays className="h-4 w-4 text-muted-foreground" />
                        <span>{dateStr}</span>
                    </div>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                    <div className="relative flex-1 sm:flex-initial">
                        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input
                            placeholder="Search guest or room..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="pl-10 pr-4 py-2 h-10 w-full sm:w-64 rounded-xl bg-card border-border shadow-2xs"
                        />
                    </div>
                    <Button
                        onClick={() => router.push("/hos/room-booking?mode=walk-in")}
                        className="h-10 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-sm shadow-blue-600/20 cursor-pointer"
                    >
                        <Plus className="h-4 w-4 mr-1.5" />
                        Register Walk-In
                    </Button>
                </div>
            </div>

            {fetchError ? (
                <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 flex items-center justify-between gap-4 text-sm text-destructive">
                    <span>{fetchError}</span>
                    <Button variant="outline" size="sm" onClick={() => void fetchDashboard(false)}>
                        Retry
                    </Button>
                </div>
            ) : null}

            {/* Stat Cards */}
            <StatCards stats={stats} isLoading={loading} />

            {/* Arrivals & Departures Side-by-Side */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <ArrivalsTable
                    arrivals={filteredArrivals}
                    isLoading={loading}
                    onCheckIn={handleCheckIn}
                    onBatchCheckIn={handleBatchCheckIn}
                    batchCheckingIn={batchCheckingIn}
                    onAddArrival={() => router.push("/hos/room-booking")}
                    onRefresh={() => void fetchDashboard(false)}
                />
                <DeparturesTable
                    departures={filteredDepartures}
                    isLoading={loading}
                    onExtendStay={handleExtendStay}
                    onOpenFolio={handleOpenFolio}
                    checkingOutId={null}
                    onRefresh={() => void fetchDashboard(false)}
                />
            </div>

            {/* Check-In Dialog */}
            <CheckInDialog
                open={checkInDialogOpen}
                onOpenChange={setCheckInDialogOpen}
                arrival={selectedArrival}
                onSuccess={handleDashboardMutationSuccess}
            />

            {/* Extend Stay Dialog */}
            <ExtendStayDialog
                open={extendStayDialogOpen}
                onOpenChange={setExtendStayDialogOpen}
                departure={selectedDeparture}
                onSuccess={handleDashboardMutationSuccess}
            />

            {/* Guest Folio Sheet */}
            <GuestFolioSheet
                open={folioOpen}
                onOpenChange={setFolioOpen}
                reservationId={selectedFolioDeparture?.reservationId || null}
                guestName={selectedFolioDeparture?.guestName || ""}
                roomNumber={selectedFolioDeparture?.roomNumber || ""}
                roomId={selectedFolioDeparture?.roomId || null}
                roomTypeName={selectedFolioDeparture?.roomTypeName || ""}
                onCheckOutSuccess={handleDashboardMutationSuccess}
            />
        </div>
    );
}
