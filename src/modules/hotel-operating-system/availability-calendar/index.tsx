"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { TimelineGrid } from "./components/timeline-grid";
import { useHosAutoSync } from "./lib/use-auto-sync";
import { Button } from "@/components/ui/button";
import { CalendarRange, ChevronLeft, ChevronRight, Loader2, MousePointerClick, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { format, addDays, subDays, startOfDay } from "date-fns";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export interface CalendarData {
    types: { id: number; name: string }[];
    rooms: { id: number; type_id: number; room_number: string; floor_number?: string | number; operational_status_id?: { status_name?: string } }[];
    statuses: { id: number; status_name: string }[];
    reservations?: { id: number; check_in_date?: string; check_out_date?: string; status?: string; guest_id?: { first_name?: string; last_name?: string }; room_id?: number | null; room_type_id?: number; locked_price?: number }[];
    blockingTasks?: { room_id?: { id: number } | number; start_time?: string; created_at?: string; target_completion_time?: string; actual_completion_time?: string; task_type?: string; task_description?: string; status?: string; }[];
}

export default function AvailabilityCalendarModule() {
    const [viewMode, setViewMode] = useState<"2-week" | "1-month">("2-week");
    const [startDate, setStartDate] = useState<Date>(startOfDay(new Date()));
    const [todayResetTick, setTodayResetTick] = useState(0);
    const [data, setData] = useState<CalendarData | null>(null);
    const [loading, setLoading] = useState(true);
    const [selectedFloor, setSelectedFloor] = useState<string>("all");
    const [selectedCategory, setSelectedCategory] = useState<string>("all");
    const [occupancyFilter, setOccupancyFilter] = useState<"all" | "vacant" | "occupied">("all");
    const [searchQuery, setSearchQuery] = useState("");

    const numDays = viewMode === "2-week" ? 14 : 30;
    const endDate = useMemo(() => addDays(startDate, numDays - 1), [startDate, numDays]);

    const availableFloors = useMemo(() => {
        if (!data) return [];
        const floors = new Set(data.rooms.map(r => r.floor_number).filter(f => f !== null && f !== undefined && f !== ""));
        return Array.from(floors).sort((a, b) => Number(a) - Number(b));
    }, [data]);

    const filteredData = useMemo(() => {
        if (!data) return null;
        const todayStr = format(new Date(), "yyyy-MM-dd");
        const q = searchQuery.toLowerCase().trim();

        const rooms = data.rooms.filter((r) => {
            if (selectedFloor !== "all" && String(r.floor_number) !== selectedFloor) {
                return false;
            }
            if (selectedCategory !== "all" && String(r.type_id) !== selectedCategory) {
                return false;
            }

            const hasActiveCheckedIn = (data.reservations || []).some((res) => {
                if (Number(res.room_id) !== Number(r.id)) return false;
                if (res.status !== "Checked-In") return false;
                const checkIn = res.check_in_date || "";
                const checkOut = res.check_out_date || "";
                return Boolean(checkIn) && checkIn <= todayStr && (checkOut > todayStr || checkOut <= todayStr);
            });
            const rawStatus = (r.operational_status_id?.status_name || "Vacant").toLowerCase();
            const isOccupied = hasActiveCheckedIn || rawStatus === "occupied";

            if (occupancyFilter === "vacant" && isOccupied) return false;
            if (occupancyFilter === "occupied" && !isOccupied) return false;

            if (q) {
                const typeName = data.types.find((t) => t.id === r.type_id)?.name || "";
                const guestNames = (data.reservations || [])
                    .filter((res) => Number(res.room_id) === Number(r.id))
                    .map((res) => `${res.guest_id?.first_name || ""} ${res.guest_id?.last_name || ""}`)
                    .join(" ");
                const hay = `Room ${r.room_number} ${typeName} ${guestNames}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });

        return { ...data, rooms };
    }, [data, selectedFloor, selectedCategory, occupancyFilter, searchQuery]);

    const [fetchError, setFetchError] = useState<string | null>(null);

    const fetchCalendarData = async (start: Date, end: Date, silent = false) => {
        if (!silent) {
            setLoading(true);
            setFetchError(null);
        }
        try {
            const startStr = format(start, "yyyy-MM-dd");
            const endStr = format(end, "yyyy-MM-dd");

            const res = await fetch(`/api/hos/availability-calendar?start=${startStr}&end=${endStr}`, {
                cache: "no-store",
            });
            if (!res.ok) throw new Error("Failed to fetch calendar data");
            
            const json = await res.json();
            setData(json.data);
        } catch {
            if (!silent) {
                setFetchError("Unable to load room availability timeline.");
                toast.error("Error loading availability calendar.");
            }
        } finally {
            if (!silent) {
                setLoading(false);
            }
        }
    };

    useEffect(() => {
        fetchCalendarData(startDate, endDate);
    }, [startDate, endDate]);

    useHosAutoSync(["rooms-calendar"], () => fetchCalendarData(startDate, endDate, true));

    const minStartDate = startOfDay(new Date());
    const maxStartDate = addDays(minStartDate, 365);

    const handlePrev = () => {
        const candidate = subDays(startDate, 7);
        setStartDate(candidate < minStartDate ? minStartDate : candidate);
    };
    const handleNext = () => {
        const candidate = addDays(startDate, 7);
        setStartDate(candidate > maxStartDate ? maxStartDate : candidate);
    };
    const handleToday = () => {
        setStartDate(minStartDate);
        setTodayResetTick((prev) => prev + 1);
    };

    return (
        <div className="p-4 md:p-6 space-y-6 w-full max-w-[1800px] mx-auto animate-in fade-in slide-in-from-bottom-4 duration-500">
            {/* Header Controls */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b pb-5">
                <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                        <span className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400 flex items-center justify-center shrink-0">
                            <CalendarRange className="h-5 w-5" />
                        </span>
                        <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-foreground">Availability Calendar</h1>
                    </div>
                    <p className="text-sm text-muted-foreground leading-relaxed">
                        Visual overview of reservations, availability gaps, and room statuses across time.
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                    {/* Floor Filter */}
                    <Select value={selectedFloor} onValueChange={setSelectedFloor}>
                        <SelectTrigger className="w-[140px] rounded-xl bg-background border shadow-sm">
                            <SelectValue placeholder="All Floors" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">All Floors</SelectItem>
                            {availableFloors.map((floor) => (
                                <SelectItem key={floor} value={String(floor)}>
                                    Floor {floor}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>

                    {/* View Mode Toggle */}
                    <div className="bg-muted p-1 rounded-xl flex items-center gap-1 border shadow-sm">
                        <button
                            type="button"
                            onClick={() => setViewMode("2-week")}
                            className={`px-4 py-1.5 rounded-lg text-sm font-semibold transition-all ${
                                viewMode === "2-week" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                            }`}
                        >
                            2 Weeks
                        </button>
                        <button
                            type="button"
                            onClick={() => setViewMode("1-month")}
                            className={`px-4 py-1.5 rounded-lg text-sm font-semibold transition-all ${
                                viewMode === "1-month" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                            }`}
                        >
                            1 Month
                        </button>
                    </div>

                    {/* Navigation Controls */}
                    <div className="inline-flex items-center bg-card border border-border rounded-xl shadow-xs overflow-hidden">
                        <Button variant="ghost" size="icon" onClick={handlePrev} disabled={startDate <= minStartDate} className="rounded-none h-9 w-9 text-muted-foreground hover:text-foreground disabled:opacity-40" title="Previous Week">
                            <ChevronLeft className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" onClick={handleToday} className="rounded-none h-9 px-3 text-xs font-semibold border-x border-border">
                            Today
                        </Button>
                        <Button variant="ghost" size="icon" onClick={handleNext} disabled={startDate >= maxStartDate} className="rounded-none h-9 w-9 text-muted-foreground hover:text-foreground disabled:opacity-40" title="Next Week">
                            <ChevronRight className="h-4 w-4" />
                        </Button>
                    </div>

                    {/* + New Booking Button */}
                    <Button asChild className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold shadow-sm shadow-blue-600/20 h-9 px-4">
                        <Link href="/hos/room-booking">
                            <Plus className="h-4 w-4 mr-1.5 stroke-[2.5]" />
                            New Booking
                        </Link>
                    </Button>
                </div>
            </div>

            {/* Search & Quick Filter Bar */}
            <div className="bg-card border border-border rounded-2xl px-4 py-3 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5 flex-1">
                    <div className="relative flex-1 min-w-[200px] max-w-sm">
                        <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Search room or guest name..."
                            className="w-full pl-8 pr-3 py-1.5 text-xs bg-background border border-border rounded-xl text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-blue-500 transition"
                        />
                    </div>

                    <Select value={selectedCategory} onValueChange={setSelectedCategory}>
                        <SelectTrigger className="w-[170px] h-8 rounded-xl bg-background border text-xs font-medium">
                            <SelectValue placeholder="All Room Types" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">All Room Types</SelectItem>
                            {data?.types.map((t) => (
                                <SelectItem key={t.id} value={String(t.id)}>
                                    {t.name}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>

                    <div className="inline-flex items-center bg-muted/80 p-0.5 rounded-xl border border-border">
                        {(["all", "vacant", "occupied"] as const).map((mode) => (
                            <button
                                key={mode}
                                type="button"
                                onClick={() => setOccupancyFilter(mode)}
                                className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize transition cursor-pointer ${
                                    occupancyFilter === mode
                                        ? "bg-card text-foreground shadow-2xs"
                                        : "text-muted-foreground hover:text-foreground"
                                }`}
                            >
                                {mode === "all" ? "All Rooms" : mode === "vacant" ? "Vacant Only" : "Occupied Only"}
                            </button>
                        ))}
                    </div>

                    {(searchQuery || selectedCategory !== "all" || occupancyFilter !== "all" || selectedFloor !== "all") ? (
                        <button
                            type="button"
                            onClick={() => {
                                setSearchQuery("");
                                setSelectedCategory("all");
                                setOccupancyFilter("all");
                                setSelectedFloor("all");
                            }}
                            className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline px-2 cursor-pointer"
                        >
                            Reset
                        </button>
                    ) : null}
                </div>

                <div className="text-[11px] text-muted-foreground font-medium hidden sm:flex items-center gap-1.5 shrink-0">
                    <MousePointerClick className="w-3.5 h-3.5 text-blue-500" />
                    <span>Click any vacant <strong className="text-foreground">+</strong> cell to book, or click a bar to inspect</span>
                </div>
            </div>

            {/* Legend Bar */}
            <div className="bg-card border border-border rounded-2xl px-4 py-2.5 shadow-2xs flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-4 sm:gap-6">
                    <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Legend:</span>
                    <div className="flex items-center gap-2">
                        <span className="w-3.5 h-3.5 rounded-full bg-amber-300/80 border-2 border-amber-400 inline-block dark:bg-amber-900/50 dark:border-amber-600" />
                        <span className="text-xs font-semibold text-foreground">Pending</span>
                    </div>
                    <div className="flex items-center gap-2">
                        <span className="w-3.5 h-3.5 rounded-full bg-blue-200 border-2 border-blue-500 inline-block dark:bg-blue-900/50 dark:border-blue-500" />
                        <span className="text-xs font-semibold text-foreground">Checked-In</span>
                    </div>
                    <div className="flex items-center gap-2">
                        <span className="w-3.5 h-3.5 rounded-full bg-blue-600 ring-2 ring-amber-400 inline-block" />
                        <span className="text-xs font-semibold text-foreground">Overdue Stayover</span>
                    </div>
                    <div className="flex items-center gap-2">
                        <span className="w-3.5 h-3.5 rounded-full bg-slate-200 border-2 border-slate-400 inline-block dark:bg-slate-800 dark:border-slate-600" />
                        <span className="text-xs font-semibold text-foreground">Checked-Out</span>
                    </div>
                    <div className="flex items-center gap-2">
                        <span className="w-3.5 h-3.5 rounded-full bg-rose-200 border-2 border-rose-400 inline-block dark:bg-rose-900/50 dark:border-rose-500" />
                        <span className="text-xs font-semibold text-foreground">Maintenance / Blocked</span>
                    </div>
                </div>
            </div>

            {/* Calendar Grid Container */}
            <div className="relative bg-card border border-border rounded-2xl shadow-xs overflow-hidden min-h-[500px]">
                {loading && (
                    <div className="absolute inset-0 z-50 bg-background/50 backdrop-blur-sm flex items-center justify-center">
                        <div className="flex items-center gap-2 text-primary font-medium bg-background px-4 py-2 rounded-full shadow-lg border">
                            <Loader2 className="h-5 w-5 animate-spin" />
                            Loading Timeline...
                        </div>
                    </div>
                )}
                
                {fetchError && !loading ? (
                    <div className="p-8 text-center space-y-3">
                        <p className="text-sm text-destructive font-medium">{fetchError}</p>
                        <Button variant="outline" size="sm" onClick={() => fetchCalendarData(startDate, endDate)}>
                            Retry
                        </Button>
                    </div>
                ) : null}

                {filteredData && (
                    <TimelineGrid 
                        data={filteredData} 
                        startDate={startDate} 
                        numDays={numDays}
                        scrollResetTick={todayResetTick}
                    />
                )}
            </div>
        </div>
    );
}
