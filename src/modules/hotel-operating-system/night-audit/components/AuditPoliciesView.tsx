"use client";

import { useState } from "react";
import Link from "next/link";
import { ReceiptText, SlidersVertical } from "lucide-react";
import type { NightAuditConfig } from "../types";

interface AuditPoliciesViewProps {
  config: NightAuditConfig;
  onSavePolicies: (payload: {
    vatPct: number;
    serviceChargePct: number;
    noShowPenaltyFee: number;
    targetCutoff: string;
    flashRecipients: string;
    autoEmailEnabled: boolean;
  }) => Promise<boolean>;
}

export function AuditPoliciesView({
  config,
  onSavePolicies,
}: AuditPoliciesViewProps) {
  const [vatPct, setVatPct] = useState(String(config.vatPct));
  const [serviceChargePct, setServiceChargePct] = useState(
    String(config.serviceChargePct)
  );
  const [noShowPenaltyFee, setNoShowPenaltyFee] = useState(
    String(config.noShowPenaltyFee)
  );
  const [targetCutoff, setTargetCutoff] = useState(config.targetCutoff);
  const [flashRecipients, setFlashRecipients] = useState(
    config.flashRecipients
  );
  const [autoEmailEnabled, setAutoEmailEnabled] = useState(
    config.autoEmailEnabled
  );
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    await onSavePolicies({
      vatPct: Number(vatPct),
      serviceChargePct: Number(serviceChargePct),
      noShowPenaltyFee: Number(noShowPenaltyFee),
      targetCutoff,
      flashRecipients: flashRecipients.trim(),
      autoEmailEnabled,
    });
    setSaving(false);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-900/40 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <SlidersVertical className="w-4 h-4" />
            </div>
            <h1 className="text-2xl font-extrabold text-foreground tracking-tight">
              Audit &amp; Tax Policies
            </h1>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Property business date, tax/service charge percentages, no-show penalty fees, and Flash Report recipients.
          </p>
        </div>

        <Link
          href="/hos/night-audit-postings"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-card hover:bg-muted border border-border text-foreground text-xs font-semibold rounded-xl transition self-start sm:self-auto"
        >
          <ReceiptText className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
          <span>Verify Impact in Posting Preview</span>
        </Link>
      </div>

      <form
        onSubmit={handleSubmit}
        className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs"
      >
        <div className="bg-card rounded-2xl border border-border p-5 shadow-xs space-y-4">
          <h2 className="text-sm font-bold text-foreground border-b border-border pb-2">
            Business Date &amp; Tax / Service Charge Rules
          </h2>

          <div>
            <label className="block font-semibold text-foreground mb-1">
              Active Property Business Date (Asia/Manila)
            </label>
            <input
              type="date"
              readOnly
              value={config.currentBusinessDate}
              className="w-full px-3 py-2 border border-border rounded-xl bg-muted font-mono text-muted-foreground cursor-not-allowed"
            />
            <p className="text-[11px] text-muted-foreground mt-1">
              Advances automatically by +1 day only upon successful Night Audit Rollover.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-foreground mb-1">
                VAT Rate (%)
              </label>
              <input
                type="number"
                step="0.5"
                min={0}
                max={30}
                required
                value={vatPct}
                onChange={(e) => setVatPct(e.target.value)}
                className="w-full px-3 py-2 border border-border rounded-xl bg-background font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-foreground mb-1">
                Service Charge (%)
              </label>
              <input
                type="number"
                step="0.5"
                min={0}
                max={25}
                required
                value={serviceChargePct}
                onChange={(e) => setServiceChargePct(e.target.value)}
                className="w-full px-3 py-2 border border-border rounded-xl bg-background font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-foreground mb-1">
                No-Show Penalty Fee (PHP)
              </label>
              <input
                type="number"
                min={0}
                required
                value={noShowPenaltyFee}
                onChange={(e) => setNoShowPenaltyFee(e.target.value)}
                className="w-full px-3 py-2 border border-border rounded-xl bg-background font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-foreground mb-1">
                Target Rollover Cutoff
              </label>
              <input
                type="time"
                required
                value={targetCutoff}
                onChange={(e) => setTargetCutoff(e.target.value)}
                className="w-full px-3 py-2 border border-border rounded-xl bg-background font-mono"
              />
            </div>
          </div>
        </div>

        <div className="bg-card rounded-2xl border border-border p-5 shadow-xs flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <h2 className="text-sm font-bold text-foreground border-b border-border pb-2">
              Automated Manager Flash Report Dispatch
            </h2>
            <div>
              <label className="block font-semibold text-foreground mb-1">
                Auto-Email Recipients (Comma-Separated)
              </label>
              <textarea
                rows={3}
                required
                value={flashRecipients}
                onChange={(e) => setFlashRecipients(e.target.value)}
                className="w-full px-3 py-2 border border-border rounded-xl bg-background font-mono"
              />
            </div>
            <label className="flex items-center gap-2 font-semibold text-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={autoEmailEnabled}
                onChange={(e) => setAutoEmailEnabled(e.target.checked)}
                className="accent-blue-600"
              />
              <span>
                Automatically email Flash Report PDF on rollover completion
              </span>
            </label>
          </div>

          <div className="pt-3 border-t border-border flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold disabled:opacity-50 cursor-pointer"
            >
              {saving ? "Saving..." : "Save Audit Policies"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
