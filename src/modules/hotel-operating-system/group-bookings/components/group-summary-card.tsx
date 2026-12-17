"use client";

import { useEffect } from "react";
import { FileText, X } from "lucide-react";
import { calcStayNights } from "../lib/group-engine";
import type { GroupBlock } from "../types";

interface GroupSummaryCardProps {
  open: boolean;
  group: GroupBlock | null;
  mutating: boolean;
  onClose: () => void;
  onExecuteBatchCheckIn: (groupId: string) => void;
  onSettleMasterFolio: (groupId: string) => void;
}

export function GroupSummaryCard({
  open,
  group,
  mutating,
  onClose,
  onExecuteBatchCheckIn,
  onSettleMasterFolio,
}: GroupSummaryCardProps) {
  useEffect(() => {
    if (!open || !group) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, group, onClose]);

  if (!open || !group) return null;

  const nights = calcStayNights(group.arrivalDate, group.departureDate);
  const unassignedOrDirtyCount = group.roomingList.filter(
    (r) => !r.roomNumber || r.roomCleanStatus === "Dirty"
  ).length;
  const canBatchCheckIn =
    group.roomingList.length > 0 &&
    unassignedOrDirtyCount === 0 &&
    group.status === "Definite / Confirmed";

  const isAllMaster = group.routingRule.startsWith("All Charges");
  const totalIncidentals = group.roomingList.reduce(
    (acc, r) => acc + r.incidentals,
    0
  );
  const masterFolioGrandTotal = isAllMaster
    ? group.masterFolioTotal + totalIncidentals
    : group.masterFolioTotal;
  const individualFoliosTotal = isAllMaster ? 0 : totalIncidentals;
  const balanceDue = Math.max(
    0,
    masterFolioGrandTotal - (group.depositPaid || 0)
  );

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
        aria-label="Group Folio & Batch Summary"
        className="bg-card text-card-foreground w-full max-w-md h-full shadow-2xl border-l border-border p-6 flex flex-col justify-between overflow-y-auto animate-in slide-in-from-right duration-200 ease-out"
      >
        <div className="space-y-5">
          {/* Drawer Header */}
          <div className="flex items-center justify-between pb-4 border-b border-border">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-extrabold text-foreground truncate">
                  Group Folio &amp; Batch Summary
                </h2>
                <p className="text-[11px] text-muted-foreground truncate">
                  {group.name} • {group.id}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close group folio drawer"
              className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer transition shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-3 text-xs bg-muted/40 rounded-2xl border border-border p-4">
            <div className="flex items-center justify-between gap-4">
              <span className="text-muted-foreground font-medium">
                Block Lifecycle State
              </span>
              <span className="font-bold text-foreground">{group.status}</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-muted-foreground font-medium">
                Allotment Utilization
              </span>
              <span className="font-bold text-foreground">
                {group.roomingList.length} / {group.allottedRooms} Rooms (
                {nights} Nights)
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-muted-foreground font-medium">
                OTA Channel Inventory
              </span>
              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                -{Math.max(0, group.allottedRooms - group.roomingList.length)}{" "}
                Held Rooms
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-muted-foreground font-medium">
                Confirmed Deposit
              </span>
              <span className="font-semibold text-foreground tabular-nums">
                ₱
                {(group.depositPaid || 0).toLocaleString("en-PH", {
                  minimumFractionDigits: 2,
                })}
              </span>
            </div>
          </div>

          <div className="bg-blue-50/60 dark:bg-blue-950/30 rounded-2xl border border-blue-200/80 dark:border-blue-800/70 p-4 space-y-2.5 text-xs">
            <div className="flex justify-between text-muted-foreground">
              <span>Master Folio (Room &amp; Tax)</span>
              <span className="font-bold text-foreground tabular-nums">
                ₱
                {masterFolioGrandTotal.toLocaleString("en-PH", {
                  minimumFractionDigits: 2,
                })}
              </span>
            </div>
            <div className="flex justify-between text-muted-foreground">
              <span>Individual Folios (Incidentals)</span>
              <span className="font-bold text-foreground tabular-nums">
                ₱
                {individualFoliosTotal.toLocaleString("en-PH", {
                  minimumFractionDigits: 2,
                })}
              </span>
            </div>
            <div className="pt-2.5 border-t border-blue-200/70 dark:border-blue-800/60 flex items-center justify-between">
              <span className="font-bold text-foreground text-sm">
                Master Balance Due
              </span>
              <span className="font-extrabold text-lg text-blue-600 dark:text-blue-400 tabular-nums">
                ₱
                {balanceDue.toLocaleString("en-PH", {
                  minimumFractionDigits: 2,
                })}
              </span>
            </div>
          </div>

          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              onClick={() => onExecuteBatchCheckIn(group.id)}
              disabled={!canBatchCheckIn || mutating}
              className={`w-full py-3 px-4 rounded-xl font-semibold text-xs transition flex items-center justify-center gap-2 ${
                canBatchCheckIn && !mutating
                  ? "bg-slate-950 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 text-white shadow-xs cursor-pointer"
                  : "bg-muted text-muted-foreground cursor-not-allowed"
              }`}
            >
              <span>
                Execute Batch Check-In ({group.roomingList.length} Rooms)
              </span>
              <span>✓</span>
            </button>
            <button
              type="button"
              disabled={mutating}
              onClick={() => onSettleMasterFolio(group.id)}
              className="w-full bg-card hover:bg-muted text-foreground font-semibold text-xs py-2.5 px-4 rounded-xl border border-border transition disabled:opacity-50 cursor-pointer"
            >
              Reconcile &amp; Post to Master Folio
            </button>
          </div>
        </div>

        <p className="text-[11px] text-muted-foreground italic text-center leading-relaxed pt-4 border-t border-border">
          Individual early departures adjust only the departing guest&apos;s
          stay without corrupting contracted Master Folio totals.
        </p>
      </div>
    </div>
  );
}
