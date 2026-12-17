"use client";

import { useState, type FormEvent } from "react";
import { X, AlertTriangle } from "lucide-react";
import type {
  AttendanceLog,
  ForecastDay,
  RequestType,
  ScheduleMatrix,
  ShiftTemplate,
  StaffMember,
} from "../types";
import { checkRestViolation } from "../lib/roster-engine";

/* -------------------------------------------------------------------------- */
/* 1. ASSIGN / EDIT SHIFT MODAL                                               */
/* -------------------------------------------------------------------------- */

interface ShiftModalProps {
  emp: StaffMember;
  day: ForecastDay;
  days: ForecastDay[];
  staffSchedules: ScheduleMatrix;
  submitting: boolean;
  onClose: () => void;
  onSave: (shift: ShiftTemplate | "", overrideReason: string) => void;
}

export function ShiftModal({
  emp,
  day,
  days,
  staffSchedules,
  submitting,
  onClose,
  onSave,
}: ShiftModalProps) {
  const initialShift = staffSchedules[emp.id]?.[day.key] || "";
  const [shift, setShift] = useState<ShiftTemplate | "">(initialShift);
  const [overrideReason, setOverrideReason] = useState("");

  const violation = checkRestViolation(
    emp.id,
    day.key,
    shift,
    days,
    staffSchedules
  );

  return (
    <div
      className="fixed inset-0 bg-slate-950/45 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-label="Assign or Edit Shift"
    >
      <div className="bg-card rounded-2xl border border-border shadow-xl max-w-md w-full p-6 space-y-4 animate-in fade-in zoom-in-95 duration-200 ease-out">
        <div className="flex items-center justify-between pb-3 border-b border-border">
          <div>
            <h3 className="text-base font-bold text-foreground">
              Assign / Edit Shift
            </h3>
            <p className="text-xs text-muted-foreground">
              {emp.name} ({emp.dept}) • {day.label}, {day.dateShort}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="text-muted-foreground hover:text-foreground p-1 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3 text-xs">
          <div>
            <label
              htmlFor="shift-template-select"
              className="block font-semibold text-foreground mb-1"
            >
              Shift Template
            </label>
            <select
              id="shift-template-select"
              value={shift}
              onChange={(e) =>
                setShift(e.target.value as ShiftTemplate | "")
              }
              className="w-full rounded-lg border border-border bg-background px-3 py-2 font-medium text-foreground focus:outline-none focus:border-[#1a68ff] dark:[&>option]:bg-card dark:[&>option]:text-foreground"
            >
              <option value="">Off / Unassigned</option>
              <option value="Morning">Morning Shift (06:00 – 14:00)</option>
              <option value="Swing">Swing Shift (14:00 – 22:00)</option>
              <option value="Graveyard">
                Graveyard Shift (22:00 – 06:00 +1d)
              </option>
            </select>
          </div>

          {violation ? (
            <div className="rounded-xl bg-amber-50 border border-amber-300 dark:bg-amber-950/40 dark:border-amber-700 p-3 text-amber-900 dark:text-amber-200 space-y-2">
              <div className="font-semibold flex items-start gap-1.5">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{violation}</span>
              </div>
              <div>
                <label
                  htmlFor="shift-override-reason"
                  className="block text-[11px] font-bold mb-1"
                >
                  Manager Override Reason (Required to Bypass Rest Rule) <span className="text-red-500 dark:text-red-400">*</span>
                </label>
                <textarea
                  id="shift-override-reason"
                  rows={2}
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  placeholder="e.g. Emergency coverage due to sudden sick leave..."
                  className="w-full rounded-lg border border-amber-300 dark:border-amber-700 bg-background p-2 text-xs text-foreground focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>
          ) : null}
        </div>

        <div className="flex justify-end gap-2 pt-3 border-t border-border">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-border text-xs font-semibold text-foreground hover:bg-muted cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={submitting || (Boolean(violation) && !overrideReason.trim())}
            onClick={() => onSave(shift, overrideReason.trim())}
            className="px-4 py-2 rounded-xl bg-[#1a68ff] hover:bg-[#1557d6] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold shadow-sm cursor-pointer"
          >
            {submitting ? "Saving..." : "Save Shift"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. ATTENDANCE EXCEPTION / HISTORICAL PUNCH EDIT MODAL                      */
/* -------------------------------------------------------------------------- */

interface ExceptionModalProps {
  log: AttendanceLog;
  empName: string;
  submitting: boolean;
  onClose: () => void;
  onSave: (clockIn: string, clockOut: string, reason: string) => void;
}

export function ExceptionModal({
  log,
  empName,
  submitting,
  onClose,
  onSave,
}: ExceptionModalProps) {
  const [clockIn, setClockIn] = useState(log.clockIn.slice(0, 5));
  const [clockOut, setClockOut] = useState(
    log.clockOut ? log.clockOut.slice(0, 5) : "06:00"
  );
  const [reason, setReason] = useState("");

  return (
    <div
      className="fixed inset-0 bg-slate-950/45 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-label="Approve Exception or Edit Punch"
    >
      <div className="bg-card rounded-2xl border border-border shadow-xl max-w-md w-full p-6 space-y-4 animate-in fade-in zoom-in-95 duration-200 ease-out">
        <div className="flex items-center justify-between pb-3 border-b border-border">
          <div>
            <h3 className="text-base font-bold text-foreground">
              Approve Exception / Edit Punch
            </h3>
            <p className="text-xs text-muted-foreground">
              {empName} • {log.shiftDate} ({log.shiftType})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="text-muted-foreground hover:text-foreground p-1 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="edit-clock-in"
                className="block font-semibold text-foreground mb-1"
              >
                Corrected Clock In
              </label>
              <input
                id="edit-clock-in"
                type="time"
                value={clockIn}
                onChange={(e) => setClockIn(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-foreground"
              />
            </div>
            <div>
              <label
                htmlFor="edit-clock-out"
                className="block font-semibold text-foreground mb-1"
              >
                Corrected Clock Out
              </label>
              <input
                id="edit-clock-out"
                type="time"
                value={clockOut}
                onChange={(e) => setClockOut(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-foreground"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="exception-audit-reason"
              className="block font-semibold text-foreground mb-1"
            >
              Mandatory Audit Reason <span className="text-red-500 dark:text-red-400">*</span>
            </label>
            <textarea
              id="exception-audit-reason"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain punch correction or exception approval..."
              className="w-full rounded-xl border border-border bg-background p-2.5 text-xs text-foreground focus:outline-none focus:border-[#1a68ff]"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-3 border-t border-border">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-border text-xs font-semibold text-foreground hover:bg-muted cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={submitting || !reason.trim()}
            onClick={() => onSave(clockIn, clockOut, reason.trim())}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold cursor-pointer"
          >
            {submitting ? "Saving..." : "Approve & Log Audit"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. SUBMIT LEAVE OR SHIFT-SWAP REQUEST MODAL                                */
/* -------------------------------------------------------------------------- */

interface RequestModalProps {
  activeStaff: StaffMember[];
  days: ForecastDay[];
  submitting: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    type: RequestType;
    empId: string;
    peerId: string | null;
    dateKey: string;
    notes: string;
  }) => void;
}

export function RequestModal({
  activeStaff,
  days,
  submitting,
  onClose,
  onSubmit,
}: RequestModalProps) {
  const [type, setType] = useState<RequestType>("Shift Swap");
  const [empId, setEmpId] = useState(activeStaff[0]?.id || "");
  const [peerId, setPeerId] = useState(activeStaff[1]?.id || activeStaff[0]?.id || "");
  const [dateKey, setDateKey] = useState(days[0]?.key || "");
  const [notes, setNotes] = useState("");

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!notes.trim()) return;
    onSubmit({
      type,
      empId,
      peerId: type === "Shift Swap" ? peerId : null,
      dateKey,
      notes: notes.trim(),
    });
  };

  return (
    <div
      className="fixed inset-0 bg-slate-950/45 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-label="Submit Leave or Shift-Swap Request"
    >
      <div className="bg-card rounded-2xl border border-border shadow-xl max-w-md w-full p-6 space-y-4 animate-in fade-in zoom-in-95 duration-200 ease-out">
        <div className="flex items-center justify-between pb-3 border-b border-border">
          <h3 className="text-base font-bold text-foreground">
            Submit Leave or Shift-Swap Request
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="text-muted-foreground hover:text-foreground p-1 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          <div>
            <label
              htmlFor="req-type-select"
              className="block font-semibold text-foreground mb-1"
            >
              Request Type
            </label>
            <select
              id="req-type-select"
              value={type}
              onChange={(e) => setType(e.target.value as RequestType)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 font-medium text-foreground dark:[&>option]:bg-card dark:[&>option]:text-foreground"
            >
              <option value="Shift Swap">
                Shift Swap (Requires Peer Acceptance + Manager Approval)
              </option>
              <option value="Leave">Paid / Sick Leave Request</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="req-staff-select"
              className="block font-semibold text-foreground mb-1"
            >
              Requesting Staff
            </label>
            <select
              id="req-staff-select"
              value={empId}
              onChange={(e) => setEmpId(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 font-medium text-foreground dark:[&>option]:bg-card dark:[&>option]:text-foreground"
            >
              {activeStaff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.dept})
                </option>
              ))}
            </select>
          </div>

          {type === "Shift Swap" ? (
            <div>
              <label
                htmlFor="req-peer-select"
                className="block font-semibold text-foreground mb-1"
              >
                Swap With Peer (Same Dept Preferred)
              </label>
              <select
                id="req-peer-select"
                value={peerId}
                onChange={(e) => setPeerId(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 font-medium text-foreground dark:[&>option]:bg-card dark:[&>option]:text-foreground"
              >
                {activeStaff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.dept})
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div>
            <label
              htmlFor="req-date-select"
              className="block font-semibold text-foreground mb-1"
            >
              Target Shift Date
            </label>
            <select
              id="req-date-select"
              value={dateKey}
              onChange={(e) => setDateKey(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 font-medium text-foreground dark:[&>option]:bg-card dark:[&>option]:text-foreground"
            >
              {days.map((d) => (
                <option key={d.key} value={d.key}>
                  {d.label}, {d.dateShort} ({d.key})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="req-notes-input"
              className="block font-semibold text-foreground mb-1"
            >
              Reason / Notes <span className="text-red-500 dark:text-red-400">*</span>
            </label>
            <textarea
              id="req-notes-input"
              required
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Briefly explain your request..."
              className="w-full rounded-xl border border-border bg-background p-2.5 text-xs text-foreground focus:outline-none focus:border-[#1a68ff]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-border font-semibold text-foreground hover:bg-muted cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !notes.trim()}
              className="px-4 py-2 rounded-xl bg-[#1a68ff] hover:bg-[#1557d6] disabled:opacity-50 text-white font-semibold cursor-pointer"
            >
              {submitting ? "Submitting..." : "Submit Request"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
