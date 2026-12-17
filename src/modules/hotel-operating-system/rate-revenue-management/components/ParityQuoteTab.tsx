"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { RefreshCw, Scale, ShieldBan } from "lucide-react";
import {
  addDaysIso,
  calculateNightlyRate,
  formatPhp,
} from "../lib/rate-engine";
import type {
  CalendarOverride,
  OtaParityRow,
  PricingAuditEntry,
  RatePlan,
  RoomTypeGuardrail,
  StayQuoteResult,
  YieldRule,
} from "../types";

interface ParityQuoteTabProps {
  baseStartDate: string;
  roomTypes: RoomTypeGuardrail[];
  ratePlans: RatePlan[];
  yieldRules: YieldRule[];
  dailyOccupancy: Record<string, number>;
  calendarOverrides: Record<string, CalendarOverride>;
  otaParity: OtaParityRow[];
  auditLogs: PricingAuditEntry[];
  initialPromoCode?: string;
  canEditPricing: boolean;
  onRunQuote: (payload: {
    roomTypeId: number;
    ratePlanId: number;
    checkIn: string;
    checkOut: string;
    promoCode: string;
    confirmSnapshot?: boolean;
  }) => Promise<StayQuoteResult | null>;
  onSyncParity: () => Promise<void>;
}

export function ParityQuoteTab({
  baseStartDate,
  roomTypes,
  ratePlans,
  yieldRules,
  dailyOccupancy,
  calendarOverrides,
  otaParity,
  auditLogs,
  initialPromoCode = "",
  canEditPricing,
  onRunQuote,
  onSyncParity,
}: ParityQuoteTabProps) {
  const activePlans = ratePlans.filter((p) => p.active);
  const [roomTypeId, setRoomTypeId] = useState<number>(roomTypes[0]?.id ?? 1);
  const [ratePlanId, setRatePlanId] = useState<number>(
    activePlans[0]?.id ?? 1
  );
  const [checkIn, setCheckIn] = useState(baseStartDate);
  const [checkOut, setCheckOut] = useState(addDaysIso(baseStartDate, 2));
  const [promoCode, setPromoCode] = useState(initialPromoCode);
  const [quote, setQuote] = useState<StayQuoteResult | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (initialPromoCode) {
      setPromoCode(initialPromoCode);
    }
  }, [initialPromoCode]);

  async function compute(confirmSnapshot = false) {
    setLoading(true);
    const res = await onRunQuote({
      roomTypeId,
      ratePlanId,
      checkIn,
      checkOut,
      promoCode,
      confirmSnapshot,
    });
    setLoading(false);
    if (res) setQuote(res);
  }

  useEffect(() => {
    void compute(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomTypeId, ratePlanId, checkIn, checkOut]);

  const barPlan = ratePlans[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center">
              <Scale className="w-4 h-4" />
            </div>
            <h1 className="text-2xl font-extrabold text-foreground tracking-tight">
              Rate Parity &amp; Stay Quote Engine
            </h1>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Verify OTA rate parity accuracy and test the authoritative stay quote engine used across booking channels.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <Link
            href="/hos/channel-manager"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-card hover:bg-muted border border-border text-foreground text-xs font-semibold rounded-xl transition"
          >
            <span>Open Channel Sync</span>
          </Link>
          <button
            type="button"
            disabled={!canEditPricing}
            onClick={onSyncParity}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 text-xs font-semibold rounded-xl shadow-xs transition disabled:opacity-40 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Push BAR &amp; Restrictions to Channel Manager</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left 7 Cols: Live Stay Quote Simulator */}
        <div className="xl:col-span-7 bg-card rounded-2xl border border-border p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <div>
              <h2 className="text-sm font-bold text-foreground">
                Live Stay Quote Simulator
              </h2>
              <p className="text-[11px] text-muted-foreground">
                Tests restrictions (Stop-Sell, CTA, CTD, MinLOS), yield rules, floor clamping, and promo codes.
              </p>
            </div>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
              Single Source of Truth
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-semibold text-foreground mb-1">
                Room Type
              </label>
              <select
                value={roomTypeId}
                onChange={(e) => setRoomTypeId(Number(e.target.value))}
                className="w-full px-3 py-2 border border-border rounded-xl bg-background text-foreground"
              >
                {roomTypes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} (Base {formatPhp(r.basePrice)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-foreground mb-1">
                Rate Plan
              </label>
              <select
                value={ratePlanId}
                onChange={(e) => setRatePlanId(Number(e.target.value))}
                className="w-full px-3 py-2 border border-border rounded-xl bg-background text-foreground"
              >
                {activePlans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-foreground mb-1">
                Check-In Date
              </label>
              <input
                type="date"
                min={baseStartDate}
                max={addDaysIso(baseStartDate, 365)}
                value={checkIn}
                onChange={(e) => {
                  const nextIn = e.target.value;
                  setCheckIn(nextIn);
                  if (nextIn && checkOut && checkOut <= nextIn) {
                    setCheckOut(addDaysIso(nextIn, 1));
                  }
                }}
                className="w-full px-3 py-2 border border-border rounded-xl bg-background text-foreground"
              />
            </div>
            <div>
              <label className="block font-semibold text-foreground mb-1">
                Check-Out Date
              </label>
              <input
                type="date"
                min={checkIn ? addDaysIso(checkIn, 1) : addDaysIso(baseStartDate, 1)}
                max={addDaysIso(baseStartDate, 365)}
                value={checkOut}
                onChange={(e) => setCheckOut(e.target.value)}
                className="w-full px-3 py-2 border border-border rounded-xl bg-background text-foreground"
              />
            </div>
            <div className="sm:col-span-2 flex gap-2">
              <input
                type="text"
                value={promoCode}
                onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                placeholder="Optional Promo Code (e.g., HOLIDAY15 or STAY2SAVE)"
                className="flex-1 px-3 py-2 border border-border rounded-xl bg-background uppercase font-mono"
              />
              <button
                type="button"
                disabled={loading}
                onClick={() => compute(false)}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                {loading ? "Calculating..." : "Calculate Quote"}
              </button>
            </div>
          </div>

          {/* Quote Output */}
          {quote && (
            <div className="rounded-2xl border border-border bg-muted/40 p-4 text-xs space-y-3">
              {!quote.valid ? (
                <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 p-3.5 text-rose-900 dark:text-rose-200 space-y-1.5">
                  <div className="font-extrabold flex items-center gap-1.5 text-rose-700 dark:text-rose-400">
                    <ShieldBan className="w-4 h-4" />
                    Booking Blocked by Stay Restrictions
                  </div>
                  <ul className="list-disc pl-5 space-y-0.5">
                    {quote.errors.map((err, i) => (
                      <li key={i}>{err}</li>
                    ))}
                  </ul>
                </div>
              ) : (
                <>
                  <div className="space-y-2">
                    <div className="font-bold text-muted-foreground uppercase text-[10px] tracking-wider">
                      Per-Night Deterministic Snapshot ({quote.nightsCount}{" "}
                      Night{quote.nightsCount > 1 ? "s" : ""})
                    </div>
                    {quote.breakdown.map((b) => (
                      <div
                        key={b.dateStr}
                        className="flex items-center justify-between bg-card px-3 py-2 rounded-xl border border-border"
                      >
                        <div>
                          <span className="font-mono font-bold text-foreground">
                            {b.dateStr}
                          </span>
                          <span className="text-[10px] text-muted-foreground ml-1.5">
                            {b.occPct}% occ{" "}
                            {b.yieldRule
                              ? `• ${
                                  b.yieldRule.adjustmentPct > 0 ? "+" : ""
                                }${b.yieldRule.adjustmentPct}% yield`
                              : ""}
                          </span>
                        </div>
                        <div className="font-mono font-bold text-foreground">
                          {formatPhp(b.finalRate)}
                          {b.clampStatus && (
                            <span className="ml-1.5 text-[9px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                              CLAMPED
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {quote.promoError && (
                    <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-amber-900 dark:text-amber-200 font-semibold">
                      {quote.promoError}
                    </div>
                  )}
                  {quote.promoFloorClamped && (
                    <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-amber-900 dark:text-amber-200 font-semibold">
                      Floor-Price Clamp Active: Promo discount capped to protect minimum room floor price.
                    </div>
                  )}

                  <div className="border-t border-border pt-3 space-y-1.5">
                    <div className="flex justify-between text-muted-foreground">
                      <span>Room Subtotal</span>
                      <span className="font-mono font-semibold text-foreground">
                        {formatPhp(quote.subtotal)}
                      </span>
                    </div>
                    {quote.promoApplied && (
                      <div className="flex justify-between text-emerald-700 dark:text-emerald-400 font-semibold">
                        <span>Promo ({quote.promoApplied.code})</span>
                        <span className="font-mono">
                          -{formatPhp(quote.promoDiscount)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between text-base font-extrabold text-foreground pt-1">
                      <span>Net Quoted Stay Total</span>
                      <span className="text-blue-600 dark:text-blue-400">
                        {formatPhp(quote.netTotal)}
                      </span>
                    </div>
                  </div>

                  <div className="pt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={() => compute(true)}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                    >
                      Confirm &amp; Lock Stay Snapshot
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* Right 5 Cols: OTA Parity & Audit Trail */}
        <div className="xl:col-span-5 space-y-6">
          <div className="bg-card rounded-2xl border border-border shadow-xs overflow-hidden">
            <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
              <h2
                title="Compares your direct hotel rate against OTA prices (Agoda, Booking.com, Expedia) to catch undercutting."
                className="text-sm font-bold text-foreground cursor-help underline decoration-dotted decoration-muted-foreground/60 underline-offset-2"
              >
                OTA Rate Parity Monitor (Today)
              </h2>
              <span className="text-[11px] text-muted-foreground">
                Tolerance: ±₱150
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-muted/50 border-b border-border text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    <th className="px-4 py-2.5">Room Type</th>
                    <th className="px-3 py-2.5">Direct BAR</th>
                    <th className="px-3 py-2.5">Booking.com</th>
                    <th className="px-3 py-2.5">Agoda</th>
                    <th className="px-3 py-2.5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70 text-xs">
                  {otaParity.map((o) => {
                    const rt = roomTypes.find((r) => r.id === o.roomTypeId);
                    if (!rt) return null;
                    const directBar = calculateNightlyRate({
                      roomType: rt,
                      plan: barPlan,
                      dateStr: baseStartDate,
                      occPct: dailyOccupancy[baseStartDate] ?? 65,
                      override: calendarOverrides[`${rt.id}_${baseStartDate}`],
                      yieldRules,
                    }).finalRate;
                    const bDrift = Math.abs(o.bookingRate - directBar) > 150;
                    const aDrift = Math.abs(o.agodaRate - directBar) > 150;
                    const hasDrift = bDrift || aDrift;

                    return (
                      <tr
                        key={o.roomTypeId}
                        className={
                          hasDrift ? "bg-rose-50/40 dark:bg-rose-950/20" : ""
                        }
                      >
                        <td className="px-4 py-3 font-bold text-foreground">
                          {rt.name}
                        </td>
                        <td className="px-3 py-3 font-mono font-bold text-blue-600 dark:text-blue-400">
                          {formatPhp(directBar)}
                        </td>
                        <td
                          className={`px-3 py-3 font-mono ${
                            bDrift
                              ? "text-rose-600 dark:text-rose-400 font-bold"
                              : "text-foreground"
                          }`}
                        >
                          {formatPhp(o.bookingRate)}
                        </td>
                        <td
                          className={`px-3 py-3 font-mono ${
                            aDrift
                              ? "text-rose-600 dark:text-rose-400 font-bold"
                              : "text-foreground"
                          }`}
                        >
                          {formatPhp(o.agodaRate)}
                        </td>
                        <td className="px-3 py-3 text-right">
                          {hasDrift ? (
                            <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300 font-bold text-[10px]">
                              DRIFT
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 font-bold text-[10px]">
                              100% MATCH
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-card rounded-2xl border border-border p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-foreground">
                Pricing &amp; Override Audit Trail
              </h2>
              <span className="text-[10px] font-bold text-muted-foreground uppercase">
                Change History
              </span>
            </div>
            <div className="space-y-2.5 max-h-60 overflow-y-auto text-xs">
              {auditLogs.map((a) => (
                <div
                  key={a.id}
                  className="p-3 rounded-xl bg-muted/40 border border-border"
                >
                  <div className="flex items-center justify-between text-[10px] font-semibold text-muted-foreground">
                    <span>{a.actor}</span>
                    <span>{a.time}</span>
                  </div>
                  <div className="font-bold text-foreground mt-0.5">
                    {a.action}
                  </div>
                  <div className="text-muted-foreground mt-0.5">{a.detail}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
