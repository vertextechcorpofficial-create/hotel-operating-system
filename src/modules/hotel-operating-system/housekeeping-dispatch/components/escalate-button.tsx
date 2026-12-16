"use client";

import { useState } from "react";
import { toast } from "sonner";

const CATEGORIES = [["hvac", "HVAC"], ["plumbing", "Plumbing"], ["electrical", "Electrical"], ["carpentry", "Carpentry"], ["appliances", "Appliances"], ["lock_access", "Lock/Access"], ["fire_safety", "Fire/Safety"]];

interface Task { id: string | number; room_id?: { room_number?: string }; task_type?: string; task_description?: string; blocks_availability?: number; priority?: string }

/** Creates a linked Engineering ticket from a housekeeping task: pick the category to send it. */
export function EscalateButton({ task }: { task: Task }) {
    const [busy, setBusy] = useState(false);
    const escalate = async (category: string) => {
        setBusy(true);
        try {
            const res = await fetch("/api/hos/maintenance-engineering", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    room_number: String(task.room_id?.room_number),
                    source_type: "housekeeping_escalation",
                    source_task_id: String(task.id),
                    category,
                    priority: task.priority === "Urgent" ? "critical" : task.priority === "High" ? "high" : task.priority === "Low" ? "low" : "medium",
                    description: task.task_description || task.task_type || "Defect reported by Housekeeping",
                    blocks_availability: Boolean(task.blocks_availability),
                }),
            });
            const out = await res.json();
            if (!res.ok) toast.error(out.error ?? "Could not escalate.");
            else toast.success(`Sent to Engineering as ${out.data.ticket_code}.`);
        } catch {
            toast.error("Network error.");
        } finally {
            setBusy(false);
        }
    };

    return (
        <select
            aria-label="Escalate defect to Engineering"
            className="border-input bg-background h-8 w-32 rounded-md border px-2 text-xs font-bold"
            value=""
            disabled={busy}
            onChange={(e) => e.target.value && escalate(e.target.value)}
        >
            <option value="">Escalate…</option>
            {CATEGORIES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
    );
}
