"use client";

import { useState } from "react";
import { Plus, TicketPercent, X } from "lucide-react";
import { addDaysIso, formatPhp } from "../lib/rate-engine";
import type { PromoCode, PromoDiscountType } from "../types";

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

interface PromoCodesTabProps {
  baseStartDate: string;
  promoCodes: PromoCode[];
  canEditPromos: boolean;
  onCreatePromo: (payload: {
    code: string;
    discountType: PromoDiscountType;
    discountValue: number;
    minNights: number;
    maxRedemptions: number;
    validFrom: string;
    validUntil: string;
  }) => Promise<boolean>;
  onTogglePromo: (promoId: number) => Promise<void>;
  onTestInQuote: (code: string) => void;
}

export function PromoCodesTab({
  baseStartDate,
  promoCodes,
  canEditPromos,
  onCreatePromo,
  onTogglePromo,
  onTestInQuote,
}: PromoCodesTabProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [code, setCode] = useState("");
  const [discountType, setDiscountType] = useState<PromoDiscountType>("pct");
  const [discountValue, setDiscountValue] = useState("10");
  const [minNights, setMinNights] = useState("1");
  const [maxRedemptions, setMaxRedemptions] = useState("50");
  const [validFrom, setValidFrom] = useState(baseStartDate);
  const [validUntil, setValidUntil] = useState(addDaysIso(baseStartDate, 45));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    const ok = await onCreatePromo({
      code,
      discountType,
      discountValue: Number(discountValue),
      minNights: Number(minNights),
      maxRedemptions: Number(maxRedemptions),
      validFrom,
      validUntil,
    });
    setSubmitting(false);
    if (ok) {
      setModalOpen(false);
      setCode("");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <TicketPercent className="w-4 h-4" />
            </div>
            <h1 className="text-2xl font-extrabold text-foreground tracking-tight">
              Promo Codes &amp; Campaigns
            </h1>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Atomic redemption control with minimum-night eligibility and ≥90% exhaustion alerts.
          </p>
        </div>

        {canEditPromos && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-xs transition cursor-pointer self-start sm:self-auto"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Promo Code</span>
          </button>
        )}
      </div>

      {/* Promo Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {promoCodes.map((p) => {
          const pct = Math.min(
            100,
            Math.round((p.usedCount / Math.max(1, p.maxRedemptions)) * 100)
          );
          const isExhausting = pct >= 90;

          return (
            <div
              key={`${p.id}-${p.code}`}
              className={`bg-card rounded-2xl border p-5 shadow-xs flex flex-col justify-between space-y-4 ${
                isExhausting
                  ? "border-amber-300 dark:border-amber-800"
                  : "border-border"
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="px-3 py-1 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-mono text-xs font-extrabold tracking-wide">
                    {p.code}
                  </span>
                  {isExhausting ? (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                      ≥90% USED
                    </span>
                  ) : (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        p.active
                          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {p.active ? "ACTIVE" : "PAUSED"}
                    </span>
                  )}
                </div>

                <div className="text-xl font-extrabold text-blue-600 dark:text-blue-400">
                  {p.discountType === "pct"
                    ? `${p.discountValue}% OFF`
                    : `${formatPhp(p.discountValue)} OFF`}
                </div>

                <div className="text-[11px] text-muted-foreground space-y-0.5">
                  <div className="whitespace-nowrap">
                    Valid: <strong className="text-foreground">{fmtDate(p.validFrom)}</strong>{" "}
                    → <strong className="text-foreground">{fmtDate(p.validUntil)}</strong>
                  </div>
                  <div>
                    Min Stay:{" "}
                    <strong className="text-foreground">
                      {p.minNights} night(s)
                    </strong>
                  </div>
                </div>

                <div className="pt-1">
                  <div className="flex justify-between text-[11px] font-semibold mb-1">
                    <span className="text-muted-foreground">Redemptions</span>
                    <span
                      className={
                        isExhausting
                          ? "text-amber-700 dark:text-amber-400 font-bold"
                          : "text-foreground"
                      }
                    >
                      {p.usedCount} / {p.maxRedemptions} ({pct}%)
                    </span>
                  </div>
                  <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        isExhausting ? "bg-amber-500" : "bg-blue-600"
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-border flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => onTestInQuote(p.code)}
                  className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  Test in Quote →
                </button>
                <button
                  type="button"
                  disabled={!canEditPromos}
                  onClick={() => onTogglePromo(p.id)}
                  className="px-3 py-1 rounded-lg border border-border hover:bg-muted disabled:opacity-40 text-[11px] font-semibold cursor-pointer"
                >
                  {p.active ? "Pause" : "Resume"}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Create Promo Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Create Promo Code"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 backdrop-blur-sm p-4 animate-in fade-in duration-200"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false);
          }}
        >
          <div className="bg-card border border-border rounded-2xl shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-200 ease-out">
            <div className="px-6 py-4 border-b border-border flex items-center justify-between">
              <h3 className="text-base font-extrabold text-foreground">
                Create Promo Code
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-foreground mb-1">
                    Promo Code <span className="text-red-500 dark:text-red-400">*</span>
                  </label>
                  <input
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    placeholder="e.g., SUMMER20"
                    className="w-full px-3 py-2 border border-border rounded-xl bg-background uppercase font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-foreground mb-1">
                    Discount Type
                  </label>
                  <select
                    value={discountType}
                    onChange={(e) =>
                      setDiscountType(e.target.value as PromoDiscountType)
                    }
                    className="w-full px-3 py-2 border border-border rounded-xl bg-background"
                  >
                    <option value="pct">Percentage (%)</option>
                    <option value="fixed">Fixed Amount (PHP)</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-semibold text-foreground mb-1">
                    Value <span className="text-red-500 dark:text-red-400">*</span>
                  </label>
                  <input
                    required
                    type="number"
                    min={1}
                    value={discountValue}
                    onChange={(e) => setDiscountValue(e.target.value)}
                    className="w-full px-3 py-2 border border-border rounded-xl bg-background font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-foreground mb-1">
                    Min Nights
                  </label>
                  <input
                    required
                    type="number"
                    min={1}
                    value={minNights}
                    onChange={(e) => setMinNights(e.target.value)}
                    className="w-full px-3 py-2 border border-border rounded-xl bg-background font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-foreground mb-1">
                    Max Uses
                  </label>
                  <input
                    required
                    type="number"
                    min={1}
                    value={maxRedemptions}
                    onChange={(e) => setMaxRedemptions(e.target.value)}
                    className="w-full px-3 py-2 border border-border rounded-xl bg-background font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-foreground mb-1">
                    Valid From
                  </label>
                  <input
                    required
                    type="date"
                    min={baseStartDate}
                    max={addDaysIso(baseStartDate, 365)}
                    value={validFrom}
                    onChange={(e) => {
                      const nextFrom = e.target.value;
                      setValidFrom(nextFrom);
                      if (nextFrom && validUntil && validUntil < nextFrom) {
                        setValidUntil(nextFrom);
                      }
                    }}
                    className="w-full px-3 py-2 border border-border rounded-xl bg-background"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-foreground mb-1">
                    Valid Until
                  </label>
                  <input
                    required
                    type="date"
                    min={validFrom || baseStartDate}
                    max={addDaysIso(baseStartDate, 365)}
                    value={validUntil}
                    onChange={(e) => setValidUntil(e.target.value)}
                    className="w-full px-3 py-2 border border-border rounded-xl bg-background"
                  />
                </div>
              </div>
              <div className="pt-2 flex justify-end gap-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-border font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? "Launching..." : "Launch Promo"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
