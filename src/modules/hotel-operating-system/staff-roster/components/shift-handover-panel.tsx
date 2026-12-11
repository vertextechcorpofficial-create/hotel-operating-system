"use client";

import { ArrowLeftRight, Check, X } from "lucide-react";
import type {
  AttendanceLog,
  RosterAuditEntry,
  ScheduleMatrix,
  StaffMember,
} from "../types";
import { evaluateHandover } from "../lib/roster-engine";

interface ShiftHandoverPanelProps {
  staffList: StaffMember[];
  staffSchedules: ScheduleMatrix;
  attendanceLogs: AttendanceLog[];
  auditTrail: RosterAuditEntry[];
  todayKey: string;
  handoverOutgoing: string;
  handoverIncoming: string;
  submitting: boolean;
  onOutgoingChange: (empId: string) => void;
  onIncomingChange: (empId: string) => void;
  onExecuteHandover: () => void;
}

export function ShiftHandoverPanel({
  staffList,
  staffSchedules,
  attendanceLogs,
  auditTrail,
  todayKey,
  handoverOutgoing,
  handoverIncoming,
  submitting,
  onOutgoingChange,
  onIncomingChange,
  onExecuteHandover,
}: ShiftHandoverPanelProps) {
  const frontDeskStaff = staffList.filter(
    (s) => s.active && s.dept === "Front Desk"
  );

  const evalResult = evaluateHandover(
    handoverOutgoing,
    handoverIncoming,
    todayKey,
    staffSchedules,
    attendanceLogs
  );

  const checklistItems = [
    {
      ok: evalResult.isDifferentStaff,
      label: "Distinct Outgoing & Incoming Cashiers",
      sub: evalResult.isDifferentStaff
        ? "Verified two separate Front Desk agents."
        : "Select two different cashiers.",
    },
    {
      ok: evalResult.isScheduledToday,
      label: "Incoming Cashier Scheduled Today",
      sub: evalResult.isScheduledToday
        ? `Scheduled for ${evalResult.incomingShift} shift (Dec 9).`
        : "No active shift found on Dec 9 roster.",
    },
    {
      ok: evalResult.isClockedIn,
      label: "Incoming Cashier Clocked In",
      sub: evalResult.isClockedIn
        ? "Active Clock-In verified in attendance logs."
        : "Not clocked in yet. Use Attendance tab to Clock In.",
    },
  ];

  return (
    <div className="xl:col-span-4 space-y-5 xl:sticky xl:top-6">
      {/* Front Desk Shift-Ledger Handover Verifier */}
      <div className="bg-card rounded-2xl border border-border shadow-sm p-6 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-border">
          <div className="flex items-center gap-2">
            <ArrowLeftRight className="w-4 h-4 text-[#1a68ff] shrink-0" />
            <h2 className="text-base font-bold text-foreground">
              Shift-Ledger Handover
            </h2>
          </div>
          <span className="px-2 py-0.5 rounded bg-muted font-mono text-[10px] font-semibold text-muted-foreground">
            Shift Verification
          </span>
        </div>

        <p className="text-xs text-muted-foreground leading-relaxed">
          Verifies that the incoming Front Desk cashier is both{" "}
          <strong className="text-foreground">scheduled on the active roster</strong>{" "}
          and{" "}
          <strong className="text-foreground">currently clocked in</strong> before
          authorizing cash drawer accountability transfer.
        </p>

        <div className="space-y-3 text-xs">
          <div>
            <label
              htmlFor="handover-outgoing"
              className="block font-semibold text-foreground mb-1"
            >
              Outgoing Cashier (Closing Shift)
            </label>
            <select
              id="handover-outgoing"
              value={handoverOutgoing}
              onChange={(e) => onOutgoingChange(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 font-medium text-foreground focus:outline-none focus:border-[#1a68ff] dark:[&>option]:bg-card dark:[&>option]:text-foreground"
            >
              {frontDeskStaff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.roleTitle})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="handover-incoming"
              className="block font-semibold text-foreground mb-1"
            >
              Incoming Cashier (Receiving Drawer)
            </label>
            <select
              id="handover-incoming"
              value={handoverIncoming}
              onChange={(e) => onIncomingChange(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 font-medium text-foreground focus:outline-none focus:border-[#1a68ff] dark:[&>option]:bg-card dark:[&>option]:text-foreground"
            >
              {frontDeskStaff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.roleTitle})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Real-Time Eligibility Checklist */}
        <div className="bg-muted/50 rounded-xl border border-border p-3.5 space-y-2.5 text-xs">
          {checklistItems.map((item) => (
            <div key={item.label} className="flex items-start gap-2">
              {item.ok ? (
                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <X className="w-3.5 h-3.5 text-red-500 shrink-0 mt-0.5" />
              )}
              <div>
                <div
                  className={`font-semibold ${
                    item.ok
                      ? "text-foreground"
                      : "text-red-700 dark:text-red-400"
                  }`}
                >
                  {item.label}
                </div>
                <div className="text-[10px] text-muted-foreground">
                  {item.sub}
                </div>
              </div>
            </div>
          ))}
        </div>

        <button
          type="button"
          disabled={!evalResult.allPassed || submitting}
          onClick={onExecuteHandover}
          className="w-full py-3 px-4 rounded-xl font-semibold text-xs transition flex items-center justify-center gap-2 bg-foreground hover:opacity-90 disabled:bg-muted disabled:text-muted-foreground disabled:cursor-not-allowed text-background shadow-sm cursor-pointer"
        >
          <span>
            {submitting
              ? "Authorizing Handover..."
              : "Authorize Cash Drawer Handover"}
          </span>
          <Check className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Connected Modules & Audit Trail Card */}
      <div className="bg-card rounded-2xl border border-border shadow-sm p-5 space-y-4">
        <div className="flex items-center justify-between pb-2.5 border-b border-border">
          <h3 className="text-xs font-bold text-foreground uppercase tracking-wider">
            Audit Trail & Overrides
          </h3>
          <span className="text-[11px] font-semibold text-muted-foreground">
            {auditTrail.length} entries
          </span>
        </div>

        <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
          {auditTrail.map((item) => (
            <div
              key={item.id}
              className="p-2.5 rounded-xl bg-muted/50 border border-border text-[11px] space-y-0.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-foreground">{item.action}</span>
                <span className="text-[10px] text-muted-foreground shrink-0">
                  {item.ts}
                </span>
              </div>
              <div className="text-muted-foreground leading-snug">
                {item.detail}
              </div>
              <div className="text-[10px] text-muted-foreground/80">
                Actor: {item.actor}
              </div>
            </div>
          ))}
        </div>

        <div className="pt-3 border-t border-border space-y-1.5">
          <div className="text-[10px] font-bold text-muted-foreground uppercase">
            Downstream Roster Sync
          </div>
          <div className="flex flex-wrap gap-1.5 text-[11px]">
            <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800 font-medium">
              ✓ Amenity Scheduling
            </span>
            <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800 font-medium">
              ✓ Transport Dispatch
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
