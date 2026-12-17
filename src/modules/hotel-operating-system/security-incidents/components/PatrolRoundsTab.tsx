"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  MapPin,
  Radar,
  RotateCcw,
  X,
} from "lucide-react";
import { formatManilaTimeLabel } from "../lib/security-engine";
import type {
  IncidentCategory,
  IncidentSeverity,
  PatrolCheckpoint,
  PatrolLogEntry,
  PatrolScanStatus,
} from "../types";

interface PatrolRoundsTabProps {
  checkpoints: PatrolCheckpoint[];
  patrolLogs: PatrolLogEntry[];
  compliancePct: number;
  onScanCheckpoint: (payload: {
    checkpointId: string;
    status: PatrolScanStatus;
    notes: string;
    issueSeverity?: IncidentSeverity;
    issueCategory?: IncidentCategory;
  }) => Promise<boolean>;
  onResetShift: () => Promise<void>;
}

export function PatrolRoundsTab({
  checkpoints,
  patrolLogs,
  compliancePct,
  onScanCheckpoint,
  onResetShift,
}: PatrolRoundsTabProps) {
  const [scanTarget, setScanTarget] = useState<PatrolCheckpoint | null>(null);
  const [scanStatus, setScanStatus] = useState<PatrolScanStatus>("clear");
  const [notes, setNotes] = useState("");
  const [issueSeverity, setIssueSeverity] =
    useState<IncidentSeverity>("major");
  const [issueCategory, setIssueCategory] =
    useState<IncidentCategory>("Fire/Safety");
  const [submitting, setSubmitting] = useState(false);

  const scannedCount = useMemo(
    () => checkpoints.filter((c) => c.lastScannedAt !== null).length,
    [checkpoints]
  );
  const pendingCount = checkpoints.length - scannedCount;
  const issuesCount = useMemo(
    () => patrolLogs.filter((l) => l.status === "issue_found").length,
    [patrolLogs]
  );

  async function handleScanSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!scanTarget) return;
    setSubmitting(true);
    const ok = await onScanCheckpoint({
      checkpointId: scanTarget.id,
      status: scanStatus,
      notes,
      issueSeverity: scanStatus === "issue_found" ? issueSeverity : undefined,
      issueCategory: scanStatus === "issue_found" ? issueCategory : undefined,
    });
    setSubmitting(false);
    if (ok) {
      setScanTarget(null);
      setScanStatus("clear");
      setNotes("");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <Radar className="w-4 h-4" />
            </div>
            <h1 className="text-2xl font-extrabold text-foreground tracking-tight">
              Security Patrol Rounds
            </h1>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Shift checkpoint scanner for roving officers. Marking an issue automatically creates and links an Incident Report.
          </p>
        </div>

        <button
          type="button"
          onClick={onResetShift}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-card hover:bg-muted border border-border text-foreground text-xs font-semibold rounded-xl shadow-xs transition cursor-pointer self-start sm:self-auto"
        >
          <RotateCcw className="w-3.5 h-3.5 text-muted-foreground" />
          <span>Start New Shift Round</span>
        </button>
      </div>

      {/* Compliance Gauge & KPIs */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-900/60 bg-gradient-to-br from-white via-emerald-50/40 to-emerald-100/50 dark:from-card dark:via-emerald-950/20 dark:to-emerald-950/40 p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              Shift Patrol Compliance
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-card text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
              SLA ≥ 98%
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-4xl font-extrabold text-emerald-800 dark:text-emerald-300">
              {compliancePct}%
            </span>
            <span className="text-xs font-semibold text-emerald-700/80 dark:text-emerald-400/80">
              {scannedCount} / {checkpoints.length} checkpoints
            </span>
          </div>
          <div className="w-full h-2.5 bg-emerald-200/60 dark:bg-emerald-950 rounded-full overflow-hidden mt-3">
            <div
              className="h-full bg-emerald-600 rounded-full transition-all duration-300"
              style={{ width: `${compliancePct}%` }}
            />
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">
              Pending Checkpoints
            </span>
            <div className="w-8 h-8 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 flex items-center justify-center">
              <MapPin className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-foreground mt-2">
            {pendingCount}
          </div>
          <div className="text-[11px] font-medium text-muted-foreground mt-1">
            Remaining in current shift round
          </div>
        </div>

        <div className="rounded-2xl border border-rose-200/80 dark:border-rose-900/60 bg-gradient-to-br from-white via-rose-50/40 to-rose-100/50 dark:from-card dark:via-rose-950/20 dark:to-rose-950/40 p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-rose-700 dark:text-rose-400">
              Issues Found Today
            </span>
            <div className="w-8 h-8 rounded-xl bg-rose-600 text-white flex items-center justify-center">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-rose-600 dark:text-rose-400 mt-2">
            {issuesCount}
          </div>
          <div className="text-[11px] font-medium text-rose-700/80 dark:text-rose-300/80 mt-1">
            Auto-linked to Incident Logbook
          </div>
        </div>
      </div>

      {/* Checkpoint Cards Grid */}
      <div>
        <h2 className="text-sm font-bold text-foreground mb-3">
          Scheduled Property Checkpoints (Current Shift)
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {checkpoints.map((cp) => (
            <div
              key={cp.id}
              className="bg-card rounded-2xl border border-border p-4 shadow-xs flex flex-col justify-between gap-3"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    {cp.zone}
                  </span>
                  {cp.lastStatus === "clear" ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                      <CheckCircle2 className="w-3 h-3" />
                      Clear
                    </span>
                  ) : cp.lastStatus === "issue_found" ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300">
                      <AlertTriangle className="w-3 h-3" />
                      Issue
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-muted text-muted-foreground">
                      Pending
                    </span>
                  )}
                </div>
                <h3 className="text-sm font-bold text-foreground mt-1.5">
                  {cp.name}
                </h3>
                {cp.lastScannedAt ? (
                  <p className="text-[11px] text-muted-foreground mt-1 line-clamp-2">
                    {cp.lastNotes}
                  </p>
                ) : (
                  <p className="text-[11px] text-muted-foreground mt-1">
                    Not yet scanned this shift.
                  </p>
                )}
              </div>

              <div className="pt-2.5 border-t border-border flex items-center justify-between gap-2">
                <span className="text-[10px] text-muted-foreground truncate">
                  {cp.lastScannedAt
                    ? formatManilaTimeLabel(cp.lastScannedAt)
                    : "Awaiting scan"}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setScanTarget(cp);
                    setScanStatus("clear");
                    setNotes("");
                  }}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold transition cursor-pointer shrink-0"
                >
                  {cp.lastScannedAt ? "Re-Scan" : "Scan Now"}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Recent Patrol Scan History */}
      <div className="bg-card rounded-2xl border border-border shadow-xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Recent Patrol Scan Log
          </h3>
          <span className="text-[11px] text-muted-foreground">
            Shift Audit Trail
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-muted/50 border-b border-border text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Checkpoint</th>
                <th className="px-4 py-3">Officer</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Observation Notes</th>
                <th className="px-4 py-3 text-right">Linked Incident</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70 text-xs">
              {patrolLogs.map((log) => (
                <tr key={log.id} className="hover:bg-muted/40">
                  <td className="px-4 py-3 text-[11px] text-muted-foreground whitespace-nowrap">
                    {formatManilaTimeLabel(log.scannedAt)}
                  </td>
                  <td className="px-4 py-3 font-semibold text-foreground">
                    {log.checkpointName}
                  </td>
                  <td className="px-4 py-3 text-foreground">
                    {log.patrolOfficerName}
                  </td>
                  <td className="px-4 py-3">
                    {log.status === "clear" ? (
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                        Clear
                      </span>
                    ) : (
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300">
                        Issue Found
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {log.notes}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-bold text-foreground">
                    {log.linkedIncidentCode ?? "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Scan Checkpoint Modal */}
      {scanTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Scan ${scanTarget.name}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 backdrop-blur-sm p-4 animate-in fade-in duration-200"
          onClick={(e) => {
            if (e.target === e.currentTarget) setScanTarget(null);
          }}
        >
          <div className="bg-card border border-border rounded-2xl shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-200 ease-out">
            <div className="px-5 py-4 border-b border-border flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-foreground">
                  Scan Checkpoint: {scanTarget.name}
                </h3>
                <p className="text-[11px] text-muted-foreground">
                  {scanTarget.zone}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setScanTarget(null)}
                className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleScanSubmit} className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setScanStatus("clear")}
                  className={`py-2.5 rounded-xl border font-bold cursor-pointer ${
                    scanStatus === "clear"
                      ? "bg-emerald-600 text-white border-emerald-600"
                      : "bg-background border-border text-foreground"
                  }`}
                >
                  All Clear
                </button>
                <button
                  type="button"
                  onClick={() => setScanStatus("issue_found")}
                  className={`py-2.5 rounded-xl border font-bold cursor-pointer ${
                    scanStatus === "issue_found"
                      ? "bg-rose-600 text-white border-rose-600"
                      : "bg-background border-border text-foreground"
                  }`}
                >
                  Issue Found
                </button>
              </div>

              {scanStatus === "issue_found" && (
                <div className="grid grid-cols-2 gap-3 p-3 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50/50 dark:bg-rose-950/20">
                  <div>
                    <label className="block font-semibold text-foreground mb-1">
                      Incident Category
                    </label>
                    <select
                      value={issueCategory}
                      onChange={(e) =>
                        setIssueCategory(e.target.value as IncidentCategory)
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg bg-background border border-border text-foreground"
                    >
                      <option value="Fire/Safety">Fire/Safety</option>
                      <option value="Access Breach">Access Breach</option>
                      <option value="Property Damage">Property Damage</option>
                      <option value="Noise/Disturbance">Noise/Disturbance</option>
                      <option value="Medical">Medical</option>
                      <option value="Theft/Loss">Theft/Loss</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-foreground mb-1">
                      Severity
                    </label>
                    <select
                      value={issueSeverity}
                      onChange={(e) =>
                        setIssueSeverity(e.target.value as IncidentSeverity)
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg bg-background border border-border text-foreground"
                    >
                      <option value="minor">Minor</option>
                      <option value="major">Major</option>
                      <option value="critical">Critical</option>
                    </select>
                  </div>
                </div>
              )}

              <div>
                <label className="block font-semibold text-foreground mb-1">
                  Observation Notes <span className="text-red-500 dark:text-red-400">*</span>
                </label>
                <textarea
                  required
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Enter checkpoint inspection notes..."
                  className="w-full px-3 py-2 rounded-xl bg-background border border-border text-foreground"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setScanTarget(null)}
                  className="px-4 py-2 rounded-xl border border-border text-foreground font-semibold hover:bg-muted cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? "Logging..." : "Submit Scan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
