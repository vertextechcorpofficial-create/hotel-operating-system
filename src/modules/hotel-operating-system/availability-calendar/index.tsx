"use client";

import { useState, useEffect, useMemo } from "react";
import { TimelineGrid } from "./components/timeline-grid";
import { Button } from "@/components/ui/button";
import { CalendarDays, ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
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
    const [data, setData] = useState<CalendarData | null>(null);
    const [loading, setLoading] = useState(true);
    const [selectedFloor, setSelectedFloor] = useState<string>("all");

    const numDays = viewMode === "2-week" ? 14 : 30;
    const endDate = useMemo(() => addDays(startDate, numDays - 1), [startDate, numDays]);

    const availableFloors = useMemo(() => {
        if (!data) return [];
        const floors = new Set(data.rooms.map(r => r.floor_number).filter(f => f !== null && f !== undefined && f !== ""));
        return Array.from(floors).sort((a, b) => Number(a) - Number(b));
    }, [data]);

    const filteredData = useMemo(() => {
        if (!data) return null;
        if (selectedFloor === "all") return data;
        
        return {
            ...data,
            rooms: data.rooms.filter(r => String(r.floor_number) === selectedFloor)
        };
    }, [data, selectedFloor]);

    const [fetchError, setFetchError] = useState<string | null>(null);

    const fetchCalendarData = async (start: Date, end: Date) => {
        setLoading(true);
        setFetchError(null);
        try {
            const startStr = format(start, "yyyy-MM-dd");
            const endStr = format(end, "yyyy-MM-dd");

            const res = await fetch(`/api/hos/availability-calendar?start=${startStr}&end=${endStr}`);
            if (!res.ok) throw new Error("Failed to fetch calendar data");
            
            const json = await res.json();
            setData(json.data);
        } catch {
            setFetchError("Unable to load room availability timeline.");
            toast.error("Error loading availability calendar.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchCalendarData(startDate, endDate);
    }, [startDate, endDate]);

    const handlePrev = () => setStartDate(subDays(startDate, numDays));
    const handleNext = () => setStartDate(addDays(startDate, numDays));
    const handleToday = () => setStartDate(startOfDay(new Date()));

    return (
        <div className="p-4 md:p-6 space-y-6 w-full max-w-[1800px] mx-auto animate-in fade-in slide-in-from-bottom-4 duration-500">
            {/* Header Controls */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b pb-5">
                <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                        <span className="p-1.5 bg-primary/10 text-primary rounded-lg shrink-0">
                            <CalendarDays className="h-5 w-5" />
                        </span>
                        <h1 className="text-3xl font-extrabold tracking-tight text-foreground">Availability Calendar</h1>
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
                    <div className="flex items-center gap-2">
                        <Button variant="outline" size="icon" onClick={handlePrev} className="rounded-xl">
                            <ChevronLeft className="h-4 w-4" />
                        </Button>
                        <Button variant="outline" onClick={handleToday} className="rounded-xl font-semibold">
                            Today
                        </Button>
                        <Button variant="outline" size="icon" onClick={handleNext} className="rounded-xl">
                            <ChevronRight className="h-4 w-4" />
                        </Button>
                    </div>
                </div>
            </div>

            {/* Calendar Grid Container */}
            <div className="relative bg-card border rounded-2xl shadow-sm overflow-hidden min-h-[500px]">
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
                    />
                )}
            </div>

            {/* Legend Map */}
            <div className="flex flex-wrap items-center gap-6 px-4 py-2 border rounded-xl bg-card shadow-sm text-sm">
                <span className="font-bold text-muted-foreground">Legend:</span>
                <div className="flex items-center gap-2">
                    <div className="w-4 h-4 rounded bg-amber-100 border border-amber-300 dark:bg-amber-900/40 dark:border-amber-700"></div>
                    <span className="font-medium text-foreground">Pending</span>
                </div>
                <div className="flex items-center gap-2">
                    <div className="w-4 h-4 rounded bg-blue-100 border border-blue-300 dark:bg-blue-900/40 dark:border-blue-700"></div>
                    <span className="font-medium text-foreground">Checked-In</span>
                </div>
                <div className="flex items-center gap-2">
                    <div className="w-4 h-4 rounded bg-slate-100 border border-slate-300 dark:bg-slate-800 dark:border-slate-700"></div>
                    <span className="font-medium text-foreground">Checked-Out</span>
                </div>
                <div className="flex items-center gap-2">
                    <div className="w-4 h-4 rounded bg-red-100 border border-red-300 dark:bg-red-900/40 dark:border-red-700"></div>
                    <span className="font-medium text-foreground">Maintenance / Blocked</span>
                </div>
            </div>
        </div>
    );
}
