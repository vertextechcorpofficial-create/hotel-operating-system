"use client";

import { ChevronRight } from "lucide-react";
import {
  calculateLaundryOrderTotal,
  formatSlaCountdown,
} from "../lib/laundry-engine";
import type { LaundryOrder } from "../types";

interface TicketsWorkspaceProps {
  orders: LaundryOrder[];
  selectedOrderId: string;
  typeFilter: string;
  statusFilter: string;
  expressOnly: boolean;
  onTypeFilterChange: (value: string) => void;
  onStatusFilterChange: (value: string) => void;
  onExpressOnlyChange: (value: boolean) => void;
  onSelectOrder: (orderId: string) => void;
}

export function TicketsWorkspace({
  orders,
  selectedOrderId,
  typeFilter,
  statusFilter,
  expressOnly,
  onTypeFilterChange,
  onStatusFilterChange,
  onExpressOnlyChange,
  onSelectOrder,
}: TicketsWorkspaceProps) {
  const filtered = orders.filter((o) => {
    if (typeFilter !== "ALL" && o.category !== typeFilter) return false;
    if (statusFilter !== "ALL" && o.status !== statusFilter) return false;
    if (expressOnly && o.tier !== "Express") return false;
    return true;
  });

  return (
    <div className="bg-card text-card-foreground rounded-2xl border border-border p-5 sm:p-6 shadow-2xs space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-foreground">
            Guest Valet &amp; SLA Queue
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Select any ticket to open its workflow and billing controls.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={typeFilter}
            onChange={(e) => onTypeFilterChange(e.target.value)}
            aria-label="Filter by Ticket Type"
            className="bg-background border border-border rounded-xl px-3 py-1.5 text-xs font-medium text-foreground focus:outline-none focus:border-blue-500 dark:[&>option]:bg-card dark:[&>option]:text-foreground cursor-pointer"
          >
            <option value="ALL">All Types (Valet &amp; Linen)</option>
            <option value="VALET">Guest Valet (Billable)</option>
            <option value="LINEN">Hotel Bulk Linen (Non-Billable)</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => onStatusFilterChange(e.target.value)}
            aria-label="Filter by Status"
            className="bg-background border border-border rounded-xl px-3 py-1.5 text-xs font-medium text-foreground focus:outline-none focus:border-blue-500 dark:[&>option]:bg-card dark:[&>option]:text-foreground cursor-pointer"
          >
            <option value="ALL">All Statuses</option>
            <option value="Collected">Collected</option>
            <option value="Tagged / In Processing">Tagged / In Processing</option>
            <option value="Outsourced">Outsourced (Vendor)</option>
            <option value="Quality Check / Ready">Quality Check / Ready</option>
            <option value="Delivered">Delivered</option>
            <option value="Cancelled">Cancelled</option>
          </select>

          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border bg-muted/60 text-xs font-semibold text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={expressOnly}
              onChange={(e) => onExpressOnlyChange(e.target.checked)}
              className="rounded accent-blue-600"
            />
            <span>Express Only</span>
          </label>
        </div>
      </div>

      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="py-10 text-center text-xs text-muted-foreground border border-dashed border-border rounded-xl">
            No laundry tickets match your current filter criteria.
          </div>
        ) : (
          filtered.map((o) => {
            const total = calculateLaundryOrderTotal(o);
            const sla = formatSlaCountdown(o);
            const isSelected = o.id === selectedOrderId;

            const stateColor =
              o.status === "Delivered"
                ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800"
                : o.status === "Quality Check / Ready"
                ? "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800"
                : o.status === "Cancelled"
                ? "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800"
                : "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800";

            const garmentSummary =
              o.items.map((it) => `${it.qty} ${it.name}`).join(", ") ||
              "No garments listed";

            return (
              <button
                key={o.id}
                type="button"
                onClick={() => onSelectOrder(o.id)}
                className={`group w-full text-left rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition cursor-pointer ${
                  isSelected
                    ? "border-blue-400 bg-blue-50/40 dark:bg-blue-950/20 shadow-xs"
                    : "border-border bg-card hover:border-blue-400 hover:shadow-xs"
                }`}
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-extrabold text-foreground group-hover:text-blue-600 dark:group-hover:text-blue-400 transition">
                      {o.id}
                    </span>
                    <span className="text-xs font-semibold text-foreground/85">
                      • {o.roomOrDept}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        o.tier === "Express"
                          ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {o.tier}
                    </span>
                    {sla.urgent ? (
                      <span className="text-[10px] font-bold text-rose-600 dark:text-rose-400">
                        {sla.label}
                      </span>
                    ) : null}
                  </div>
                  <div className="text-[11px] text-muted-foreground truncate">
                    {garmentSummary}
                  </div>
                </div>

                <div className="flex items-center gap-3 self-start sm:self-center shrink-0">
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border whitespace-nowrap ${stateColor}`}
                  >
                    {o.status}
                  </span>
                  <span className="text-xs font-extrabold text-foreground tabular-nums">
                    {o.category === "LINEN"
                      ? "Non-Billable"
                      : `₱${total.toLocaleString("en-US", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}`}
                  </span>
                  <ChevronRight className="w-4 h-4 text-muted-foreground/50 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition" />
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
