"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, ShieldAlert } from "lucide-react";
import type { AuditExceptionRecord, AuditResolutionAction } from "../types";

interface ExceptionResolverViewProps {
  exceptions: AuditExceptionRecord[];
  onResolveException: (
    exceptionId: number,
    action: AuditResolutionAction
  ) => Promise<void>;
}

const TYPE_BADGES: Record<string, { label: string; cls: string }> = {
  open_shift: {
    label: "OPEN SHIFT",
    cls: "bg-rose-100 dark:bg-rose-900/50 text-rose-700 dark:text-rose-300",
  },
  no_show: {
    label: "PENDING ARRIVAL",
    cls: "bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300",
  },
  overdue_departure: {
    label: "OVERDUE DEPARTURE",
    cls: "bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300",
  },
  unsettled_folio: {
    label: "UNSETTLED FOLIO",
    cls: "bg-muted text-foreground",
  },
};

export function ExceptionResolverView({
  exceptions,
  onResolveException,
}: ExceptionResolverViewProps) {
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("open");

  const filtered = useMemo(
    () =>
      exceptions.filter((e) => {
        if (typeFilter !== "all" && e.exceptionType !== typeFilter) return false;
        if (statusFilter !== "all" && e.status !== statusFilter) return false;
        return true;
      }),
    [exceptions, typeFilter, statusFilter]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-rose-50 dark:bg-rose-900/40 text-rose-600 dark:text-rose-400 flex items-center justify-center">
              <ShieldAlert className="w-4 h-4" />
            </div>
            <h1 className="text-2xl font-extrabold text-foreground tracking-tight">
              Exception Resolver
            </h1>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Clear pending arrivals, overdue departures, and open cashier drawers before executing end-of-day rollover.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/hos/night-audit"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-card hover:bg-muted border border-border text-foreground text-xs font-semibold rounded-xl transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Guided Wizard</span>
          </Link>
          <Link
            href="/hos/night-audit-postings"
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-xs transition"
          >
            <span>Proceed to Posting Preview</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center gap-2.5 bg-card p-3.5 rounded-2xl border border-border">
        <span className="text-[11px] font-bold uppercase text-muted-foreground">
          Filter Queue:
        </span>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="px-3 py-1.5 text-xs font-semibold bg-background border border-border rounded-xl cursor-pointer"
        >
          <option value="all">All Exception Types</option>
          <option value="open_shift">Open Cashier Shifts</option>
          <option value="no_show">Pending Arrivals (No-Show)</option>
          <option value="overdue_departure">Overdue Departures</option>
          <option value="unsettled_folio">Unsettled Folios</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-1.5 text-xs font-semibold bg-background border border-border rounded-xl cursor-pointer"
        >
          <option value="open">Open Blockers Only</option>
          <option value="all">All (Open + Resolved)</option>
          <option value="resolved">Resolved Only</option>
        </select>
      </div>

      {/* Queue Table */}
      <div className="bg-card rounded-2xl border border-border shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-muted/50 border-b border-border text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                <th className="px-4 py-3">Exception Type</th>
                <th className="px-4 py-3">Reference / Owner</th>
                <th className="px-4 py-3">Details &amp; Business Rule</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">
                  Inline Resolution Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70 text-xs">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-8 text-center text-emerald-700 dark:text-emerald-400 font-semibold"
                  >
                    All exceptions cleared for this filter! You are ready to proceed to Posting Preview &amp; Rollover.
                  </td>
                </tr>
              ) : (
                filtered.map((e) => {
                  const badge = TYPE_BADGES[e.exceptionType] ?? {
                    label: e.exceptionType,
                    cls: "bg-muted text-foreground",
                  };
                  return (
                    <tr
                      key={e.id}
                      className={
                        e.status === "open"
                          ? "bg-rose-50/20 dark:bg-rose-950/10"
                          : "opacity-70"
                      }
                    >
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-bold text-foreground font-mono">
                          {e.referenceId}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {e.owner}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-muted-foreground max-w-md">
                        {e.detail}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        {e.status === "open" ? (
                          <span className="px-2 py-0.5 rounded-full bg-rose-50 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300 font-bold text-[10px]">
                            BLOCKING
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 font-bold text-[10px]">
                            CLEARED
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        {e.status === "resolved" ? (
                          <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                            Resolved ({e.resolutionAction?.replaceAll("_", " ")})
                          </span>
                        ) : e.exceptionType === "open_shift" ? (
                          <button
                            type="button"
                            onClick={() =>
                              onResolveException(e.id, "shift_closed")
                            }
                            className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 text-white font-semibold cursor-pointer"
                          >
                            Force Close Shift
                          </button>
                        ) : e.exceptionType === "no_show" ? (
                          <div className="flex flex-wrap justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                onResolveException(
                                  e.id,
                                  "marked_no_show_with_fee"
                                )
                              }
                              className="px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer"
                            >
                              No-Show + Fee
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onResolveException(e.id, "marked_no_show")
                              }
                              className="px-2.5 py-1.5 rounded-lg border border-border font-semibold cursor-pointer"
                            >
                              Waive &amp; No-Show
                            </button>
                          </div>
                        ) : (
                          <div className="flex flex-wrap justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                onResolveException(e.id, "extended_stay")
                              }
                              className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold cursor-pointer"
                            >
                              Extend +1 Night
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onResolveException(e.id, "checked_out")
                              }
                              className="px-2.5 py-1.5 rounded-lg border border-border font-semibold cursor-pointer"
                            >
                              Check Out
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
