"use client";

import { useEffect, useState } from "react";
import { FileText, X } from "lucide-react";
import {
  NEXT_LAUNDRY_TRANSITIONS,
  calculateLaundryOrderTotal,
} from "../lib/laundry-engine";
import type { LaundryOrder } from "../types";

interface TicketSummaryCardProps {
  open: boolean;
  order: LaundryOrder | null;
  mutating: boolean;
  onClose: () => void;
  onAdvanceStatus: (orderId: string) => void;
  onPostToFolio: (orderId: string) => void;
  onRequestOverride: (
    type: "reopen" | "damage_credit",
    orderId: string
  ) => void;
  onDeleteTicket: (orderId: string) => void;
}

export function TicketSummaryCard({
  open,
  order,
  mutating,
  onClose,
  onAdvanceStatus,
  onPostToFolio,
  onRequestOverride,
  onDeleteTicket,
}: TicketSummaryCardProps) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  useEffect(() => {
    if (!open || !order) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, order, onClose]);

  if (!open || !order) {
    return null;
  }

  const total = calculateLaundryOrderTotal(order);
  const nextState = NEXT_LAUNDRY_TRANSITIONS[order.status];
  const isLinen = order.category === "LINEN";
  const garmentSummary =
    order.items.map((it) => `${it.qty} ${it.name}`).join(", ") || "—";

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-sm flex justify-end animate-in fade-in duration-200"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Ticket Summary & Workflow"
        className="bg-card text-card-foreground w-full max-w-md h-full shadow-2xl border-l border-border p-6 flex flex-col justify-between overflow-y-auto animate-in slide-in-from-right duration-200 ease-out"
      >
        <div className="space-y-5">
          {/* Drawer Header */}
          <div className="flex items-center justify-between pb-4 border-b border-border">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-extrabold text-foreground">
                  Ticket Summary &amp; Workflow
                </h2>
                <p className="text-[11px] text-muted-foreground">
                  Manage state progression &amp; folio billing
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close ticket summary"
              className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Metadata Key-Value Rows */}
          <div className="space-y-3 text-xs bg-muted/40 rounded-2xl border border-border p-4">
            <div className="flex items-center justify-between gap-4">
              <span className="text-muted-foreground font-medium">Ticket ID</span>
              <span className="font-mono font-bold text-foreground">
                {order.id}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-muted-foreground font-medium">
                Account / Dept
              </span>
              <span className="font-bold text-foreground text-right">
                {order.roomOrDept}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-muted-foreground font-medium">
                Order Category
              </span>
              <span className="font-bold text-foreground">
                {isLinen ? "Hotel Bulk Linen" : "Guest Valet (Billable)"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-muted-foreground font-medium">Garments</span>
              <span className="font-semibold text-foreground/85 text-right max-w-[210px]">
                {garmentSummary}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-muted-foreground font-medium">
                Turnaround SLA
              </span>
              <span className="font-bold text-foreground">{order.tier}</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-muted-foreground font-medium">
                Current State
              </span>
              <span className="font-bold text-blue-600 dark:text-blue-400">
                {order.status}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-muted-foreground font-medium">
                Folio Billing
              </span>
              <span
                className={`font-semibold ${
                  order.billedToFolio
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-amber-600 dark:text-amber-400"
                }`}
              >
                {isLinen
                  ? "Disabled (Bulk Linen)"
                  : order.billedToFolio
                  ? "Posted to Guest Folio ✓"
                  : "Pending Quality Check"}
              </span>
            </div>
          </div>

          {/* Total Valet Charge Box */}
          <div className="rounded-xl bg-blue-50/70 dark:bg-blue-950/35 border border-blue-200/80 dark:border-blue-800/70 px-4 py-3.5 flex items-center justify-between">
            <span className="text-xs font-bold text-foreground">
              Total Valet Charge
            </span>
            <span className="text-lg font-extrabold text-blue-600 dark:text-blue-400 tabular-nums">
              {isLinen
                ? "₱0.00"
                : `₱${total.toLocaleString("en-US", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}`}
            </span>
          </div>

          {order.damageNotes ? (
            <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-800/70 text-[11px] text-amber-900 dark:text-amber-200">
              <span className="font-bold">Intake Notes:</span> {order.damageNotes}
            </div>
          ) : null}

          {/* Workflow Action Buttons */}
          <div className="space-y-2.5 pt-1">
            {nextState ? (
              <button
                type="button"
                disabled={mutating}
                onClick={() => onAdvanceStatus(order.id)}
                className="w-full py-2.5 px-4 rounded-xl bg-slate-950 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 text-white text-xs font-semibold shadow-xs transition disabled:opacity-50 cursor-pointer"
              >
                Advance to &ldquo;{nextState}&rdquo; ✓
              </button>
            ) : null}

            {!isLinen &&
            !order.billedToFolio &&
            order.status !== "Cancelled" ? (
              <button
                type="button"
                disabled={mutating}
                onClick={() => onPostToFolio(order.id)}
                className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs transition disabled:opacity-50 cursor-pointer"
              >
                Post Charge to Guest Folio
              </button>
            ) : null}

            {order.status === "Delivered" ? (
              <button
                type="button"
                disabled={mutating}
                onClick={() => onRequestOverride("reopen", order.id)}
                className="w-full py-2.5 px-4 rounded-xl border border-border bg-card hover:bg-muted text-foreground text-xs font-semibold transition disabled:opacity-50 cursor-pointer"
              >
                Reopen Delivered Ticket (Supervisor)
              </button>
            ) : null}

            {!isLinen ? (
              <button
                type="button"
                disabled={mutating}
                onClick={() => onRequestOverride("damage_credit", order.id)}
                className="w-full py-2.5 px-4 rounded-xl bg-amber-50 hover:bg-amber-100/80 dark:bg-amber-950/40 dark:hover:bg-amber-900/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs font-semibold transition disabled:opacity-50 cursor-pointer"
              >
                Issue Damage / Lost Credit
              </button>
            ) : null}

            {confirmingDelete && !order.billedToFolio ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={mutating}
                  onClick={() => {
                    setConfirmingDelete(false);
                    onDeleteTicket(order.id);
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition disabled:opacity-50 cursor-pointer"
                >
                  Confirm Delete
                </button>
                <button
                  type="button"
                  disabled={mutating}
                  onClick={() => setConfirmingDelete(false)}
                  className="px-3 py-2.5 rounded-xl border border-border text-xs font-semibold text-foreground hover:bg-muted cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={mutating || order.billedToFolio}
                title={
                  order.billedToFolio
                    ? "Billed valet tickets cannot be deleted"
                    : "Delete unbilled ticket"
                }
                onClick={() => setConfirmingDelete(true)}
                className={`w-full py-2.5 px-4 rounded-xl border text-xs font-semibold transition ${
                  order.billedToFolio
                    ? "border-border bg-muted/50 text-muted-foreground cursor-not-allowed opacity-70"
                    : "border-rose-200 dark:border-rose-900 bg-rose-50/70 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 hover:bg-rose-100 cursor-pointer"
                }`}
              >
                {order.billedToFolio
                  ? "Delete Blocked (Posted to Folio)"
                  : "Delete Unbilled Ticket"}
              </button>
            )}
          </div>
        </div>

        {/* Policy Footnote */}
        <p className="text-[11px] italic text-muted-foreground text-center leading-relaxed pt-4 border-t border-border">
          Valet charges auto-post to the guest folio once marked Ready/Delivered.
          Billed tickets cannot be deleted.
        </p>
      </div>
    </div>
  );
}
