"use client";

import { useState } from "react";
import { Download, FileBarChart2, Mail } from "lucide-react";
import { formatPhp } from "../lib/night-audit-engine";
import type { NightAuditConfig, NightAuditRunRecord } from "../types";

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

interface HistoryFlashViewProps {
  config: NightAuditConfig;
  runs: NightAuditRunRecord[];
  onNotify: (message: string, tone?: "success" | "error" | "info") => void;
}

export function HistoryFlashView({
  config,
  runs,
  onNotify,
}: HistoryFlashViewProps) {
  const [selectedRunId, setSelectedRunId] = useState<number>(runs[0]?.id ?? 0);
  const activeRun =
    runs.find((r) => r.id === selectedRunId) ?? runs[0] ?? null;

  function handleExportCsv() {
    if (!activeRun) return;
    const csv = [
      "business_date,rooms_posted,occupancy_pct,adr,revpar,room_revenue,tax_total,incidental_total,payments_total,variance",
      `${activeRun.businessDate},${activeRun.roomsPostedCount},${activeRun.occupancyPct},${activeRun.adr},${activeRun.revpar},${activeRun.roomRevenueTotal},${activeRun.taxTotal},${activeRun.incidentalTotal},${activeRun.paymentsTotal},${activeRun.variance}`,
    ].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `flash_report_${activeRun.businessDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify(`Exported flash_report_${activeRun.businessDate}.csv`, "success");
  }

  function handleDispatchPdf() {
    if (!activeRun) return;
    onNotify(
      `Dispatched Manager Flash Report (${activeRun.businessDate}) to: ${config.flashRecipients}`,
      "success"
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <FileBarChart2 className="w-4 h-4" />
            </div>
            <h1 className="text-2xl font-extrabold text-foreground tracking-tight">
              Historical Runs &amp; Manager Flash Reports
            </h1>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Immutable finalized daily audit snapshots with Today, MTD, and YTD revenue metrics.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-card hover:bg-muted border border-border text-foreground text-xs font-semibold rounded-xl transition cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-muted-foreground" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={handleDispatchPdf}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-xs transition cursor-pointer"
          >
            <Mail className="w-3.5 h-3.5" />
            <span>Send Flash Report</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Past Runs */}
        <div className="lg:col-span-5 bg-card rounded-2xl border border-border shadow-xs overflow-hidden">
          <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Audited Business Dates
            </h2>
            <span className="text-[11px] font-mono text-muted-foreground">
              Immutable Snapshots
            </span>
          </div>

          <div className="divide-y divide-border/70 text-xs">
            {runs.map((r) => {
              const active = activeRun?.id === r.id;
              return (
                <div
                  key={r.id}
                  onClick={() => setSelectedRunId(r.id)}
                  className={`p-4 cursor-pointer transition ${
                    active
                      ? "bg-blue-50/70 dark:bg-blue-950/40 border-l-4 border-blue-600"
                      : "hover:bg-muted/40"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-sm text-foreground whitespace-nowrap">
                      {fmtDate(r.businessDate)}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 uppercase">
                      COMPLETED
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-muted-foreground">
                    <span>
                      {r.roomsPostedCount} rooms • {r.occupancyPct}% occ
                    </span>
                    <span className="font-mono font-bold text-foreground">
                      {formatPhp(r.roomRevenueTotal + r.taxTotal)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Flash Report Detail */}
        <div className="lg:col-span-7 bg-card rounded-2xl border border-border p-5 sm:p-6 shadow-xs space-y-5">
          {activeRun ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border pb-4">
                <div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-900 dark:bg-blue-600 text-white uppercase">
                    Manager Flash Report
                  </span>
                  <h2 className="text-xl font-extrabold text-foreground mt-1.5 whitespace-nowrap">
                    Business Date: {fmtDate(activeRun.businessDate)}
                  </h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Audited by {activeRun.auditor} • {activeRun.completedAt}
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-xl bg-emerald-50 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 font-mono text-xs font-bold">
                  Variance: {formatPhp(activeRun.variance, 2)}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-3 text-xs">
                <div className="p-3.5 rounded-xl bg-blue-50/60 dark:bg-blue-950/40 border border-blue-200/70 dark:border-blue-800">
                  <div className="text-[10px] font-bold uppercase text-blue-600 dark:text-blue-400">
                    Occupancy
                  </div>
                  <div className="text-2xl font-extrabold text-foreground mt-1">
                    {activeRun.occupancyPct}%
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/40 border border-emerald-200/70 dark:border-emerald-800">
                  <div className="text-[10px] font-bold uppercase text-emerald-600 dark:text-emerald-400">
                    ADR
                  </div>
                  <div className="text-2xl font-extrabold text-foreground mt-1 font-mono">
                    {formatPhp(activeRun.adr)}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/40 border border-indigo-200/70 dark:border-indigo-800">
                  <div className="text-[10px] font-bold uppercase text-indigo-600 dark:text-indigo-400">
                    RevPAR
                  </div>
                  <div className="text-2xl font-extrabold text-foreground mt-1 font-mono">
                    {formatPhp(activeRun.revpar)}
                  </div>
                </div>
              </div>

              <div className="space-y-2 text-xs">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Revenue &amp; Collections Summary (Today / MTD / YTD)
                </h3>
                <div className="rounded-xl border border-border divide-y divide-border/70">
                  <div className="px-4 py-2.5 flex justify-between">
                    <span>
                      Today Room Revenue ({activeRun.roomsPostedCount} rooms)
                    </span>
                    <strong className="font-mono">
                      {formatPhp(activeRun.roomRevenueTotal)}
                    </strong>
                  </div>
                  <div className="px-4 py-2.5 flex justify-between">
                    <span>Today VAT &amp; Service Charge</span>
                    <strong className="font-mono">
                      {formatPhp(activeRun.taxTotal)}
                    </strong>
                  </div>
                  <div className="px-4 py-2.5 flex justify-between">
                    <span>Today Incidentals &amp; F&amp;B</span>
                    <strong className="font-mono">
                      {formatPhp(activeRun.incidentalTotal)}
                    </strong>
                  </div>
                  <div className="px-4 py-2.5 flex justify-between">
                    <span>Total Payments Collected</span>
                    <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                      {formatPhp(activeRun.paymentsTotal)}
                    </strong>
                  </div>
                  <div className="px-4 py-2.5 flex justify-between bg-muted/40">
                    <span>Month-to-Date (MTD) Room Revenue</span>
                    <strong className="font-mono">
                      {formatPhp(activeRun.mtdRoomRevenue)}
                    </strong>
                  </div>
                  <div className="px-4 py-2.5 flex justify-between bg-muted/40">
                    <span>Year-to-Date (YTD) Room Revenue</span>
                    <strong className="font-mono">
                      {formatPhp(activeRun.ytdRoomRevenue)}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Payment Mix Bar */}
              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between text-[11px] font-semibold text-muted-foreground">
                  <span>Payment Mix</span>
                  <span>
                    Cash {activeRun.paymentMix.cash}% • Card{" "}
                    {activeRun.paymentMix.card}% • Online{" "}
                    {activeRun.paymentMix.paymongo}%
                  </span>
                </div>
                <div className="w-full h-3 rounded-full overflow-hidden flex">
                  <div
                    className="bg-emerald-500 h-full"
                    style={{ width: `${activeRun.paymentMix.cash}%` }}
                  />
                  <div
                    className="bg-blue-600 h-full"
                    style={{ width: `${activeRun.paymentMix.card}%` }}
                  />
                  <div
                    className="bg-indigo-500 h-full"
                    style={{ width: `${activeRun.paymentMix.paymongo}%` }}
                  />
                </div>
              </div>
            </>
          ) : (
            <div className="text-xs text-muted-foreground py-8 text-center">
              No completed Night Audit runs yet.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
