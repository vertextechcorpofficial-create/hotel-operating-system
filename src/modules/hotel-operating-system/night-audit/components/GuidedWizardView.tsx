"use client";

import { useState } from "react";
import Link from "next/link";

function fmtDate(iso: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return iso || "—";
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}
import {
  AlertCircle,
  AlertOctagon,
  Banknote,
  BedDouble,
  CheckCircle2,
  Lock,
  Scale,
  ScanSearch,
  X,
} from "lucide-react";
import { buildWizardChecklist, formatPhp } from "../lib/night-audit-engine";
import type { NightAuditSnapshot } from "../types";

interface GuidedWizardViewProps {
  snapshot: NightAuditSnapshot;
  onRunDryRun: () => Promise<void>;
  onExecuteRollover: () => Promise<boolean>;
}

export function GuidedWizardView({
  snapshot,
  onRunDryRun,
  onExecuteRollover,
}: GuidedWizardViewProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [executing, setExecuting] = useState(false);

  const openExceptions = snapshot.exceptions.filter((e) => e.status === "open");
  const isBlocked = openExceptions.length > 0;
  const steps = buildWizardChecklist({
    openExceptions,
    preview: snapshot.preview,
  });
  const doneSteps = steps.filter((s) => s.ok).length;

  async function handleConfirmRollover() {
    setExecuting(true);
    const ok = await onExecuteRollover();
    setExecuting(false);
    if (ok) setConfirmOpen(false);
  }

  return (
    <div className="space-y-6">
      {/* Active Business Date Banner */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 text-white p-5 sm:p-6 shadow-md flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-blue-600 text-white">
              Active Business Date (Asia/Manila)
            </span>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                isBlocked
                  ? "bg-rose-500/20 text-rose-300 border-rose-500/40"
                  : "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
              }`}
            >
              {isBlocked
                ? `Blocked (${openExceptions.length} Open)`
                : "Ready for Rollover"}
            </span>
          </div>

          <div className="flex flex-wrap items-baseline gap-3">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight font-mono">
              {snapshot.config.currentBusinessDate}
            </h1>
            <span className="text-xs text-slate-400">
              Target Rollover SLA: {snapshot.config.targetCutoff} AM • Next
              Date:{" "}
              <strong className="text-slate-200 font-mono">
                {snapshot.preview.nextBusinessDate}
              </strong>
            </span>
          </div>

          <p className="text-xs text-slate-400">
            Verify shift closures, pending arrivals, and nightly room &amp; tax postings before advancing the hotel business date.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onRunDryRun}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-100 transition cursor-pointer"
          >
            <ScanSearch className="w-3.5 h-3.5 text-blue-400" />
            <span>Run Pre-Audit Scan</span>
          </button>

          <button
            type="button"
            disabled={isBlocked}
            onClick={() => setConfirmOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-700 disabled:text-slate-400 disabled:cursor-not-allowed text-white text-xs font-bold shadow-xs transition cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Execute Rollover &amp; Post</span>
          </button>
        </div>
      </div>

      {/* 5-Step Progress Indicator */}
      <div className="bg-card rounded-2xl border border-border p-5 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-bold text-foreground">
            5-Step End-of-Day Closing Checklist
          </h2>
          <span className="text-xs font-bold text-blue-600 dark:text-blue-400">
            {doneSteps} / 5 Steps Ready
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {steps.map((s) => (
            <Link
              key={s.num}
              href={s.href}
              className={`p-3.5 rounded-xl border transition block ${
                s.ok
                  ? "border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/50 dark:bg-emerald-950/30 hover:bg-emerald-50"
                  : "border-rose-200 dark:border-rose-800/70 bg-rose-50/50 dark:bg-rose-950/30 hover:bg-rose-50"
              }`}
            >
              <div className="flex items-center justify-between">
                <span
                  className={`text-[10px] font-bold uppercase ${
                    s.ok
                      ? "text-emerald-700 dark:text-emerald-400"
                      : "text-rose-700 dark:text-rose-400"
                  }`}
                >
                  Step {s.num}
                </span>
                {s.ok ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                )}
              </div>
              <div className="font-bold text-xs text-foreground mt-1.5">
                {s.title}
              </div>
              <div className="text-[11px] text-muted-foreground mt-0.5">
                {s.detail}
              </div>
            </Link>
          ))}
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-rose-200/80 dark:border-rose-900/60 bg-gradient-to-br from-white via-rose-50/40 to-rose-100/50 dark:from-card dark:via-rose-950/20 dark:to-rose-950/40 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-rose-700 dark:text-rose-400">
              Open Blockers
            </span>
            <div className="w-8 h-8 rounded-xl bg-rose-600 text-white flex items-center justify-center">
              <AlertOctagon className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-rose-600 dark:text-rose-400 mt-2">
            {openExceptions.length}
          </div>
          <div className="text-[11px] font-medium text-rose-700/80 dark:text-rose-300/80 mt-1">
            Must be 0 prior to rollover
          </div>
        </div>

        <div className="rounded-2xl border border-blue-200/80 dark:border-blue-900/60 bg-gradient-to-br from-white via-blue-50/40 to-blue-100/50 dark:from-card dark:via-blue-950/20 dark:to-blue-950/40 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-blue-700 dark:text-blue-400">
              Rooms to Bill Tonight
            </span>
            <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center">
              <BedDouble className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-blue-950 dark:text-blue-100 mt-2">
            {snapshot.preview.roomsCount}
          </div>
          <div className="text-[11px] font-medium text-blue-700/80 dark:text-blue-300/80 mt-1">
            Checked-in stays (idempotent)
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-900/60 bg-gradient-to-br from-white via-emerald-50/40 to-emerald-100/50 dark:from-card dark:via-emerald-950/20 dark:to-emerald-950/40 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              Est. Room + Tax Posting
            </span>
            <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
              <Banknote className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-emerald-700 dark:text-emerald-400 mt-2">
            {formatPhp(
              snapshot.preview.roomRevenueTotal + snapshot.preview.taxTotal
            )}
          </div>
          <div className="text-[11px] font-medium text-emerald-700/80 dark:text-emerald-300/80 mt-1">
            Includes configured VAT &amp; SC
          </div>
        </div>

        <div className="rounded-2xl border border-amber-200/80 dark:border-amber-900/60 bg-gradient-to-br from-white via-amber-50/40 to-amber-100/50 dark:from-card dark:via-amber-950/20 dark:to-amber-950/40 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">
              Trial Balance Variance
            </span>
            <div className="w-8 h-8 rounded-xl bg-amber-500 text-white flex items-center justify-center">
              <Scale className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-amber-900 dark:text-amber-100 mt-2">
            {formatPhp(snapshot.preview.variance, 2)}
          </div>
          <div className="text-[11px] font-medium text-amber-700/80 dark:text-amber-300/80 mt-1">
            SLA Target: ₱0.00 variance
          </div>
        </div>
      </div>

      {/* Validation Panel + Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-card rounded-2xl border border-border p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-foreground">
                Pre-Audit Validation Blockers
              </h2>
              <p className="text-[11px] text-muted-foreground">
                Checks across Cashier Shifts, Pending Arrivals, and Overdue Departures.
              </p>
            </div>
            <Link
              href="/hos/night-audit-exceptions"
              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
            >
              Open Exception Resolver →
            </Link>
          </div>

          <div className="space-y-2.5 text-xs">
            {snapshot.exceptions.length === 0 ? (
              <div className="p-4 rounded-xl bg-emerald-50/50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 font-semibold">
                No exceptions detected for {snapshot.config.currentBusinessDate}.
                Ready for rollover!
              </div>
            ) : (
              snapshot.exceptions.map((e) => {
                const isOpen = e.status === "open";
                return (
                  <div
                    key={e.id}
                    className={`p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
                      isOpen
                        ? "border-rose-200 dark:border-rose-800/70 bg-rose-50/40 dark:bg-rose-950/20"
                        : "border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/30 dark:bg-emerald-950/20"
                    }`}
                  >
                    <div>
                      <div className="font-bold text-foreground flex items-center gap-1.5">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            isOpen ? "bg-rose-600" : "bg-emerald-500"
                          }`}
                        />
                        <span>{e.referenceId}</span>
                        <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-background border border-border">
                          {e.exceptionType.replace("_", " ")}
                        </span>
                      </div>
                      <div className="text-[11px] text-muted-foreground mt-0.5">
                        {e.detail}
                      </div>
                    </div>
                    {isOpen ? (
                      <Link
                        href="/hos/night-audit-exceptions"
                        className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold"
                      >
                        Resolve →
                      </Link>
                    ) : (
                      <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                        Cleared ({e.resolutionAction?.replaceAll("_", " ")})
                      </span>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="lg:col-span-5 bg-card rounded-2xl border border-border p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-foreground">
              Recent Audit Activity
            </h2>
            <Link
              href="/hos/night-audit-history"
              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
            >
              View Flash Reports →
            </Link>
          </div>
          <div className="space-y-2 max-h-64 overflow-y-auto text-xs">
            {snapshot.activityLogs.slice(0, 8).map((l) => (
              <div
                key={l.id}
                className="p-3 rounded-xl bg-muted/40 border border-border"
              >
                <div className="flex justify-between text-[10px] font-semibold text-muted-foreground">
                  <span>{l.actor}</span>
                  <span className="font-mono">{l.time}</span>
                </div>
                <div className="font-bold text-foreground mt-0.5">
                  {l.action}
                </div>
                <div className="text-muted-foreground mt-0.5">{l.detail}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Execute Rollover Modal */}
      {confirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm End-of-Day Rollover"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 backdrop-blur-sm p-4 animate-in fade-in duration-200"
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfirmOpen(false);
          }}
        >
          <div className="bg-card border border-border rounded-2xl shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-200 ease-out">
            <div className="px-6 py-4 border-b border-border flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-foreground">
                  Confirm End-of-Day Rollover
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Locks audited ledger rows and advances the property date.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div className="p-4 rounded-xl bg-muted/40 border border-border space-y-2">
                <div className="flex justify-between">
                  <span>Closing Business Date</span>
                  <strong className="whitespace-nowrap">
                    {fmtDate(snapshot.preview.businessDate)}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span>Next Open Business Date</span>
                  <strong className="text-blue-600 dark:text-blue-400 whitespace-nowrap">
                    {fmtDate(snapshot.preview.nextBusinessDate)}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span>Checked-In Rooms to Bill</span>
                  <strong>{snapshot.preview.roomsCount} room(s)</strong>
                </div>
                <div className="flex justify-between">
                  <span>Nightly Room + Tax Total</span>
                  <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                    {formatPhp(
                      snapshot.preview.roomRevenueTotal +
                        snapshot.preview.taxTotal
                    )}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span>Trial Balance Variance</span>
                  <strong className="font-mono">
                    {formatPhp(snapshot.preview.variance, 2)}
                  </strong>
                </div>
              </div>

              <p className="text-muted-foreground leading-relaxed">
                Executing will post idempotent room &amp; tax charges, lock all
                prior-date ledger entries, advance the property business date,
                and{" "}
                {snapshot.config.autoEmailEnabled
                  ? "prepare the automated Manager Flash Report."
                  : "archive the Manager Flash Report snapshot."}
              </p>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setConfirmOpen(false)}
                  className="px-4 py-2 rounded-xl border border-border font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={executing}
                  onClick={handleConfirmRollover}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold disabled:opacity-50 cursor-pointer"
                >
                  {executing
                    ? "Executing..."
                    : "Confirm & Execute Rollover"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
