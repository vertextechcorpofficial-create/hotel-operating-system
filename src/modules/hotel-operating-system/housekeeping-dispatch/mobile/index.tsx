"use client";

import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Clock, Loader2, Plus, ShieldAlert, Wrench } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
    MobileCard,
    MobileChips,
    MobileEmpty,
    MobileError,
    MobileListSkeleton,
    MobilePageHeading,
    MobileStat,
} from "@/modules/hotel-operating-system/hos-mobile/components/ui";
import { NewTaskModal } from "../components/new-task-modal";

// Same shape as the desktop module (GET /api/hos/housekeeping).
interface Task {
    id: string | number;
    room_id?: { room_number?: string; operational_status_id?: number } | null;
    task_type: string;
    estimated_duration_minutes?: number;
    task_description?: string;
    blocks_availability?: number;
    status: string;
    priority?: string;
    actual_completion_time?: string;
}
interface Stats {
    dirtyRooms: number;
    cleaningAndMaintenanceTasks: number;
    inProgress: number;
    cleanedToday: number;
    clearedAllTime: number;
}

type StatusFilter = "Open" | "Pending" | "In Progress" | "Inspecting" | "Completed" | "All";
type TypeFilter = "All" | "Cleaning" | "Maintenance";

/** Status transitions copied from the desktop TaskQueue. */
const NEXT_STEP: Record<string, { to: string; label: string } | undefined> = {
    Pending: { to: "In Progress", label: "Start task" },
    "In Progress": { to: "Completed", label: "Mark complete" },
    Inspecting: { to: "Completed", label: "Complete inspection" },
};

const manilaIso = () => new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString().replace("Z", "");

function priorityClass(p?: string) {
    if (p === "Urgent" || p === "High") return "border-red-200 bg-red-100 text-red-800 dark:border-red-800/60 dark:bg-red-950/60 dark:text-red-300";
    if (p === "Low") return "border-slate-200 bg-slate-100 text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200";
    return "border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-800/60 dark:bg-blue-950/60 dark:text-blue-300";
}

function StatusLabel({ status }: { status: string }) {
    switch (status) {
        case "In Progress":
            return <span className="flex items-center gap-1 text-xs font-semibold text-amber-600 dark:text-amber-400"><Loader2 className="h-3.5 w-3.5 animate-spin" />In progress</span>;
        case "Inspecting":
            return <span className="flex items-center gap-1 text-xs font-semibold text-purple-600 dark:text-purple-400"><ShieldAlert className="h-3.5 w-3.5" />Inspecting</span>;
        case "Completed":
            return <span className="flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400"><CheckCircle2 className="h-3.5 w-3.5" />Completed</span>;
        default:
            return <span className="flex items-center gap-1 text-xs font-medium text-muted-foreground"><Clock className="h-3.5 w-3.5" />{status}</span>;
    }
}

export default function HousekeepingDispatchMobile() {
    const [tasks, setTasks] = useState<Task[]>([]);
    const [stats, setStats] = useState<Stats | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [statusFilter, setStatusFilter] = useState<StatusFilter>("Open");
    const [typeFilter, setTypeFilter] = useState<TypeFilter>("All");
    const [updatingId, setUpdatingId] = useState<string | null>(null);
    const [newOpen, setNewOpen] = useState(false);

    const load = async (silent = false) => {
        if (!silent) setLoading(true);
        setError(null);
        try {
            const res = await fetch("/api/hos/housekeeping");
            if (!res.ok) throw new Error();
            const json = await res.json();
            setStats(json.data?.stats ?? null);
            setTasks(json.data?.tasks ?? []);
        } catch {
            setError("Unable to load housekeeping tasks.");
            toast.error("Failed to load housekeeping dashboard");
        } finally {
            if (!silent) setLoading(false);
        }
    };

    useEffect(() => {
        load();
    }, []);

    const advance = async (task: Task) => {
        const step = NEXT_STEP[task.status];
        if (!step) return;
        setUpdatingId(String(task.id));
        try {
            const payload: Record<string, unknown> = { status: step.to };
            if (step.to === "In Progress") payload.start_time = manilaIso();
            const res = await fetch(`/api/hos/housekeeping/${task.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });
            if (!res.ok) throw new Error();
            toast.success(`Task marked as ${step.to}`);
            await load(true);
        } catch {
            toast.error("Failed to update task status.");
        } finally {
            setUpdatingId(null);
        }
    };

    const filtered = useMemo(
        () =>
            tasks.filter((t) => {
                if (statusFilter === "Open" && t.status === "Completed") return false;
                if (statusFilter !== "Open" && statusFilter !== "All" && t.status !== statusFilter) return false;
                const isMaint = t.task_type.includes("Maintenance");
                if (typeFilter === "Maintenance" && !isMaint) return false;
                if (typeFilter === "Cleaning" && isMaint) return false;
                return true;
            }),
        [tasks, statusFilter, typeFilter],
    );

    return (
        <div className="space-y-4 pb-4">
            <MobilePageHeading
                title="Housekeeping"
                subtitle="Turnovers and maintenance"
                action={
                    <Button size="sm" className="rounded-xl" onClick={() => setNewOpen(true)}>
                        <Plus className="mr-1 h-4 w-4" />
                        Task
                    </Button>
                }
            />

            {error ? <MobileError message={error} onRetry={() => load()} /> : null}

            <div className="grid grid-cols-3 gap-2">
                <MobileStat label="To do" tone="red" value={loading || !stats ? "–" : stats.cleaningAndMaintenanceTasks} />
                <MobileStat label="In progress" tone="amber" value={loading || !stats ? "–" : stats.inProgress} />
                <MobileStat label="Done today" tone="green" value={loading || !stats ? "–" : stats.cleanedToday} />
            </div>

            <MobileChips<StatusFilter>
                label="Status"
                value={statusFilter}
                onChange={setStatusFilter}
                options={[
                    { value: "Open", label: "Open" },
                    { value: "Pending", label: "Pending" },
                    { value: "In Progress", label: "In progress" },
                    { value: "Inspecting", label: "Inspecting" },
                    { value: "Completed", label: "Completed" },
                    { value: "All", label: "All" },
                ]}
            />
            <MobileChips<TypeFilter>
                label="Task type"
                value={typeFilter}
                onChange={setTypeFilter}
                options={[
                    { value: "All", label: "All types" },
                    { value: "Cleaning", label: "Cleaning" },
                    { value: "Maintenance", label: "Maintenance" },
                ]}
            />

            {loading ? (
                <MobileListSkeleton rows={5} />
            ) : filtered.length === 0 ? (
                <MobileEmpty icon={<Wrench className="h-6 w-6" />} title="No tasks here" description="Try another filter." />
            ) : (
                <ul className="space-y-2">
                    {filtered.map((t) => {
                        const step = NEXT_STEP[t.status];
                        const busy = updatingId === String(t.id);
                        return (
                            <li key={t.id}>
                                <MobileCard>
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <p className="font-semibold">Room {t.room_id?.room_number ?? "—"}</p>
                                            <p className="truncate text-sm text-muted-foreground">{t.task_type}</p>
                                        </div>
                                        <div className="flex shrink-0 flex-col items-end gap-1">
                                            <Badge variant="outline" className={priorityClass(t.priority)}>
                                                {t.priority === "Urgent" || t.priority === "High" || t.priority === "Low" ? t.priority : "Normal"}
                                            </Badge>
                                            <StatusLabel status={t.status} />
                                        </div>
                                    </div>
                                    {t.task_description ? <p className="mt-2 line-clamp-3 text-sm text-muted-foreground">{t.task_description}</p> : null}
                                    <div className="mt-2 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                                        {t.estimated_duration_minutes ? <span>~{t.estimated_duration_minutes} min</span> : null}
                                        {t.blocks_availability ? <span className="text-red-600 dark:text-red-400">Blocks room availability</span> : null}
                                    </div>
                                    {step ? (
                                        <Button className="mt-3 h-11 w-full rounded-xl" disabled={busy} onClick={() => advance(t)}>
                                            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : step.label}
                                        </Button>
                                    ) : null}
                                </MobileCard>
                            </li>
                        );
                    })}
                </ul>
            )}

            {/* Reused desktop modal: same validation and room status updates. */}
            <NewTaskModal open={newOpen} onOpenChange={setNewOpen} onSuccess={() => load(true)} />
        </div>
    );
}
