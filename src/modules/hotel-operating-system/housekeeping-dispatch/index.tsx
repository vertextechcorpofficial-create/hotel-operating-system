"use client";

import { useState, useEffect, useMemo } from "react";
import { TaskQueue } from "./components/task-queue";
import { NewTaskModal } from "./components/new-task-modal";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertTriangle, Clock, CheckCircle2, Loader2, Wrench, Filter } from "lucide-react";
import { toast } from "sonner";
import { OnDutyStrip } from "../staff-operations/widgets";

export default function HousekeepingDispatchModule() {
    const [tasks, setTasks] = useState<{ id: string | number; room_id?: { room_number?: string }; task_type: string; estimated_duration_minutes?: number; task_description?: string; blocks_availability?: number; status: string; priority?: string; actual_completion_time?: string; }[]>([]);
    const [stats, setStats] = useState({ dirtyRooms: 0, cleaningAndMaintenanceTasks: 0, inProgress: 0, cleanedToday: 0, clearedAllTime: 0 });
    const [loading, setLoading] = useState(true);
    const [modalOpen, setModalOpen] = useState(false);
    const [fetchError, setFetchError] = useState<string | null>(null);

    // Filters
    const [statusFilter, setStatusFilter] = useState("All");
    const [typeFilter, setTypeFilter] = useState("All");
    const [operationalFilter, setOperationalFilter] = useState("All");

    const fetchDashboardData = async (silent = false) => {
        if (!silent) setLoading(true);
        setFetchError(null);
        try {
            const res = await fetch("/api/hos/housekeeping");
            if (!res.ok) throw new Error("Failed to load data");
            const json = await res.json();
            
            setStats(json.data.stats);
            setTasks(json.data.tasks);
        } catch {
            setFetchError("Unable to load housekeeping dispatch data. Please try again.");
            toast.error("Failed to load housekeeping dashboard");
        } finally {
            if (!silent) setLoading(false);
        }
    };

    useEffect(() => {
        fetchDashboardData();
    }, []);

    // Filter tasks
    const filteredTasks = useMemo(() => {
        return tasks.filter((task) => {
            if (statusFilter !== "All" && task.status !== statusFilter) return false;
            
            if (typeFilter !== "All") {
                if (typeFilter === "Maintenance" && !task.task_type.includes("Maintenance")) return false;
                if (typeFilter === "Cleaning" && task.task_type.includes("Maintenance")) return false;
            }

            if (operationalFilter !== "All") {
                // room_id could be an object, or null
                const opStatusId = typeof task.room_id === "object" && task.room_id !== null 
                    ? (task.room_id as { operational_status_id?: number }).operational_status_id 
                    : null;
                
                if (operationalFilter === "Vacant" && opStatusId !== 1) return false;
                if (operationalFilter === "Occupied" && opStatusId !== 2) return false;
            }
            
            // By default, maybe hide "Completed" tasks from main view unless specifically asked for?
            // Actually, let's just show them if "All" is selected or specifically filtered.
            if (statusFilter === "All" && task.status === "Completed") {
                // Show completed tasks from today only, or just hide them? 
                // Let's show all for now since the API sorts by created_at.
            }

            return true;
        });
    }, [tasks, statusFilter, typeFilter, operationalFilter]);

    return (
        <div className="p-4 md:p-6 space-y-8 w-full mx-auto animate-in fade-in slide-in-from-bottom-4 duration-500">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b pb-6">
                <div className="space-y-2">
                    <h1 className="text-3xl font-extrabold tracking-tight text-foreground flex items-center gap-2">
                        <Wrench className="h-7 w-7 text-primary" />
                        Housekeeping Dispatch
                    </h1>
                    <p className="text-sm text-muted-foreground leading-relaxed">
                        Manage room turnovers, coordinate cleaning staff, and track maintenance requests.
                    </p>
                </div>

                <div className="flex items-center gap-3">
                    <Button 
                        onClick={() => setModalOpen(true)}
                        className="bg-primary text-primary-foreground hover:bg-primary/90 font-bold rounded-xl shadow-sm"
                    >
                        + New Custom Task
                    </Button>
                </div>
            </div>

            {fetchError ? (
                <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 flex items-center justify-between gap-4 text-sm text-destructive">
                    <span>{fetchError}</span>
                    <Button variant="outline" size="sm" onClick={() => fetchDashboardData()}>
                        Retry
                    </Button>
                </div>
            ) : null}

            {/* Staff Operations roster: who is on duty now */}
            <OnDutyStrip department="Housekeeping" />

            {/* Metric Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                <Card className="border-t-4 border-t-red-500 shadow-sm rounded-2xl">
                    <CardContent className="p-6">
                        <div className="flex items-center gap-2 text-red-600 mb-2">
                            <AlertTriangle className="h-5 w-5" />
                            <span className="font-semibold">Cleaning & Maintenance</span>
                        </div>
                        <div className="text-4xl font-extrabold text-foreground">
                            {loading ? <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /> : stats.cleaningAndMaintenanceTasks}
                        </div>
                    </CardContent>
                </Card>

                <Card className="border-t-4 border-t-amber-500 shadow-sm rounded-2xl">
                    <CardContent className="p-6">
                        <div className="flex items-center gap-2 text-amber-600 mb-2">
                            <Clock className="h-5 w-5" />
                            <span className="font-semibold">In Progress / Inspecting</span>
                        </div>
                        <div className="text-4xl font-extrabold text-foreground">
                            {loading ? <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /> : stats.inProgress}
                        </div>
                    </CardContent>
                </Card>

                <Card className="border-t-4 border-t-emerald-500 shadow-sm rounded-2xl">
                    <CardContent className="p-6">
                        <div className="flex items-center gap-2 text-emerald-600 mb-2">
                            <CheckCircle2 className="h-5 w-5" />
                            <span className="font-semibold">Task Cleared Today</span>
                        </div>
                        <div className="text-4xl font-extrabold text-foreground">
                            {loading ? <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /> : stats.cleanedToday}
                        </div>
                    </CardContent>
                </Card>

                <Card className="border-t-4 border-t-blue-500 shadow-sm rounded-2xl">
                    <CardContent className="p-6">
                        <div className="flex items-center gap-2 text-blue-600 mb-2">
                            <CheckCircle2 className="h-5 w-5" />
                            <span className="font-semibold">Task Cleared All Time</span>
                        </div>
                        <div className="text-4xl font-extrabold text-foreground">
                            {loading ? <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /> : stats.clearedAllTime}
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Filters & Queue */}
            <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-3 md:gap-4 bg-muted/40 p-3 rounded-xl border">
                    <div className="flex items-center gap-2">
                        <Filter className="h-4 w-4 text-muted-foreground ml-1" />
                        <span className="text-sm font-semibold text-muted-foreground">Filter Queue:</span>
                    </div>
                    
                    <Select value={statusFilter} onValueChange={setStatusFilter}>
                        <SelectTrigger className="w-full sm:w-[180px] bg-background">
                            <SelectValue placeholder="Status" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="All">All Statuses</SelectItem>
                            <SelectItem value="Pending">Pending</SelectItem>
                            <SelectItem value="In Progress">In Progress</SelectItem>
                            <SelectItem value="Inspecting">Inspecting</SelectItem>
                            <SelectItem value="Completed">Completed</SelectItem>
                        </SelectContent>
                    </Select>

                    <Select value={typeFilter} onValueChange={setTypeFilter}>
                        <SelectTrigger className="w-full sm:w-[180px] bg-background">
                            <SelectValue placeholder="Task Type" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="All">All Types</SelectItem>
                            <SelectItem value="Cleaning">Cleaning</SelectItem>
                            <SelectItem value="Maintenance">Maintenance</SelectItem>
                        </SelectContent>
                    </Select>

                    <Select value={operationalFilter} onValueChange={setOperationalFilter}>
                        <SelectTrigger className="w-full sm:w-[180px] bg-background">
                            <SelectValue placeholder="Operational Status" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="All">All Op Statuses</SelectItem>
                            <SelectItem value="Vacant">Vacant</SelectItem>
                            <SelectItem value="Occupied">Occupied</SelectItem>
                        </SelectContent>
                    </Select>
                </div>

                {loading ? (
                    <div className="py-20 flex justify-center items-center">
                        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                    </div>
                ) : (
                    <TaskQueue tasks={filteredTasks} onTaskUpdated={() => fetchDashboardData(true)} />
                )}
            </div>

            <NewTaskModal 
                open={modalOpen} 
                onOpenChange={setModalOpen} 
                onSuccess={() => fetchDashboardData(true)} 
            />
        </div>
    );
}
