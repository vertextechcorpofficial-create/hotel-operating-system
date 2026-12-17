"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Lock,
  ReceiptText,
  SlidersVertical,
  Unlock,
  X,
} from "lucide-react";
import { formatPhp } from "../lib/night-audit-engine";
import type {
  AuditLedgerEntry,
  NightAuditConfig,
  NightAuditPreview,
} from "../types";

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

interface PostingPreviewViewProps {
  config: NightAuditConfig;
  preview: NightAuditPreview;
  ledgerEntries: AuditLedgerEntry[];
  onPostAdjustment: (payload: {
    reference: string;
    amount: number;
    reason: string;
  }) => Promise<boolean>;
  onLockedEditAttempt: (code: string) => void;
}

export function PostingPreviewView({
  config,
  preview,
  ledgerEntries,
  onPostAdjustment,
  onLockedEditAttempt,
}: PostingPreviewViewProps) {
  const [adjOpen, setAdjOpen] = useState(false);
  const [refInput, setRefInput] = useState("");
  const [amtInput, setAmtInput] = useState("");
  const [reasonInput, setReasonInput] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleAdjSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    const ok = await onPostAdjustment({
      reference: refInput.trim(),
      amount: Number(amtInput),
      reason: reasonInput.trim(),
    });
    setSubmitting(false);
    if (ok) {
      setAdjOpen(false);
      setRefInput("");
      setAmtInput("");
      setReasonInput("");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <ReceiptText className="w-4 h-4" />
            </div>
            <h1 className="text-2xl font-extrabold text-foreground tracking-tight">
              Room &amp; Tax Posting Preview
            </h1>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Dry-run batch preview with duplicate-posting protection and Daily Trial Balance verification.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/hos/night-audit-policies"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-card hover:bg-muted border border-border text-foreground text-xs font-semibold rounded-xl transition"
          >
            <SlidersVertical className="w-3.5 h-3.5 text-muted-foreground" />
            <span>Tax &amp; SC Rules</span>
          </Link>
          <Link
            href="/hos/night-audit"
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-xs transition"
          >
            <span>Go to Execute Rollover</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* Daily Trial Balance Equation */}
      <div className="bg-card rounded-2xl border border-border p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-foreground">
              Daily Trial Balance Equation
            </h2>
            <p className="text-[11px] text-muted-foreground">
              Opening Ledger + Today Charges (Room + Tax + Incidental) − Today Payments = Closing Ledger
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
            Variance: {formatPhp(preview.variance, 2)} (Balanced)
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-xs">
          {[
            {
              label: "Opening Ledger",
              val: formatPhp(preview.openingLedger),
              cls: "text-foreground",
            },
            {
              label: "+ Room & Tax Batch",
              val: formatPhp(preview.roomRevenueTotal + preview.taxTotal),
              cls: "text-blue-600 dark:text-blue-400",
            },
            {
              label: "+ Incidentals / Adj",
              val: formatPhp(preview.incidentalTotal),
              cls: "text-indigo-600 dark:text-indigo-400",
            },
            {
              label: "− Today Payments",
              val: `−${formatPhp(preview.paymentsTotal)}`,
              cls: "text-emerald-600 dark:text-emerald-400",
            },
            {
              label: "= Closing Ledger",
              val: formatPhp(preview.closingLedger),
              cls: "text-foreground font-extrabold",
            },
          ].map((item) => (
            <div
              key={item.label}
              className="p-3 rounded-xl bg-muted/40 border border-border"
            >
              <div className="text-[10px] font-bold uppercase text-muted-foreground">
                {item.label}
              </div>
              <div className={`text-base font-bold font-mono mt-1 ${item.cls}`}>
                {item.val}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Batch Posting Preview Table */}
      <div className="bg-card rounded-2xl border border-border shadow-xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            In-House Stays Queued for Nightly Posting
          </h2>
          <span className="text-[11px] font-mono text-muted-foreground">
            VAT {config.vatPct}% • Service Charge {config.serviceChargePct}%
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-muted/50 border-b border-border text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                <th className="px-4 py-3">Reservation &amp; Room</th>
                <th className="px-4 py-3">Guest &amp; Plan</th>
                <th className="px-4 py-3">Idempotency Key</th>
                <th className="px-4 py-3 text-right">Nightly Rate</th>
                <th className="px-4 py-3 text-right">VAT + Service</th>
                <th className="px-4 py-3 text-right">Tonight Total</th>
                <th className="px-4 py-3 text-right">Projected Folio</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70 text-xs">
              {preview.rows.map((r) => (
                <tr key={r.id} className="hover:bg-muted/40">
                  <td className="px-4 py-3.5">
                    <div className="font-bold text-foreground">
                      {r.roomNumber}{" "}
                      <span className="text-[10px] font-mono text-muted-foreground">
                        ({r.code})
                      </span>
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {r.roomType} • {r.nightsStayed} stayed /{" "}
                      {r.nightsRemaining} left
                    </div>
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="font-semibold text-foreground">
                      {r.guestName}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {r.ratePlan} • {r.guarantee}
                    </div>
                  </td>
                  <td className="px-4 py-3.5 font-mono text-[11px] text-muted-foreground">
                    {r.idempotencyKey}
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono">
                    {formatPhp(r.roomAmt)}
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono text-muted-foreground">
                    {formatPhp(r.taxAndSc)}
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono font-bold text-blue-600 dark:text-blue-400">
                    {formatPhp(r.tonightTotal)}
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono font-bold">
                    {formatPhp(r.projectedBalance)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Immutable Locked Ledger Guard */}
      <div className="bg-card rounded-2xl border border-border p-5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-foreground">
              Immutable Locked Ledger Guard
            </h2>
            <p className="text-[11px] text-muted-foreground">
              Prior-date audited charges and payments reject direct edits; corrections require signed adjustments on the current open business date.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAdjOpen(true)}
            className="px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold cursor-pointer"
          >
            + Post Signed Adjustment
          </button>
        </div>

        <div className="space-y-2 text-xs">
          {ledgerEntries.slice(0, 8).map((l) => {
            const isLocked = l.nightAuditId !== null;
            return (
              <div
                key={l.id}
                className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
                  isLocked
                    ? "border-border bg-muted/40"
                    : "border-blue-200 dark:border-blue-800/60 bg-blue-50/30 dark:bg-blue-950/20"
                }`}
              >
                <div>
                  <div className="font-bold text-foreground flex items-center gap-1.5">
                    {isLocked ? (
                      <Lock className="w-3.5 h-3.5 text-muted-foreground" />
                    ) : (
                      <Unlock className="w-3.5 h-3.5 text-blue-600" />
                    )}
                    <span>{l.reference}</span>
                    <span className="text-[10px] text-muted-foreground whitespace-nowrap">
                      {fmtDate(l.businessDate)}
                    </span>
                  </div>
                  <div className="text-[11px] text-muted-foreground mt-0.5">
                    {isLocked
                      ? `Locked by Audit Run #${l.nightAuditId} (Immutable)`
                      : "Open business date transaction"}
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <span
                    className={`font-mono font-bold ${
                      l.amount < 0
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-foreground"
                    }`}
                  >
                    {l.amount < 0 ? "−" : ""}
                    {formatPhp(Math.abs(l.amount))}
                  </span>
                  {isLocked ? (
                    <button
                      type="button"
                      onClick={() => onLockedEditAttempt(l.code)}
                      className="px-2.5 py-1 rounded-lg border border-border text-[11px] font-semibold text-muted-foreground hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                    >
                      Test Edit Guard
                    </button>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300 text-[10px] font-bold">
                      OPEN
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Signed Adjustment Modal */}
      {adjOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Post Signed Reversing Adjustment"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 backdrop-blur-sm p-4 animate-in fade-in duration-200"
          onClick={(e) => {
            if (e.target === e.currentTarget) setAdjOpen(false);
          }}
        >
          <div className="bg-card border border-border rounded-2xl shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-200 ease-out">
            <div className="px-6 py-4 border-b border-border flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-foreground">
                  Post Signed Reversing Adjustment
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Locked prior-date rows remain immutable; posts to current open business date.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAdjOpen(false)}
                className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={handleAdjSubmit}
              className="p-6 space-y-3.5 text-xs"
            >
              <div>
                <label className="block font-semibold mb-1">
                  Reference Reservation / Folio <span className="text-red-500 dark:text-red-400">*</span>
                </label>
                <input
                  required
                  value={refInput}
                  onChange={(e) => setRefInput(e.target.value)}
                  placeholder="e.g., RES-2026-441 (Room 101)"
                  className="w-full px-3 py-2 border border-border rounded-xl bg-background"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">
                  Signed Amount (PHP, negative for rebate/refund) <span className="text-red-500 dark:text-red-400">*</span>
                </label>
                <input
                  required
                  type="number"
                  value={amtInput}
                  onChange={(e) => setAmtInput(e.target.value)}
                  placeholder="e.g., -500 or 1200"
                  className="w-full px-3 py-2 border border-border rounded-xl bg-background font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">
                  Audit Reason <span className="text-red-500 dark:text-red-400">*</span>
                </label>
                <input
                  required
                  value={reasonInput}
                  onChange={(e) => setReasonInput(e.target.value)}
                  placeholder="e.g., Billing correction approved by Finance Controller"
                  className="w-full px-3 py-2 border border-border rounded-xl bg-background"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setAdjOpen(false)}
                  className="px-4 py-2 rounded-xl border border-border font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-xl bg-blue-600 text-white font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? "Posting..." : "Post Adjustment"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
