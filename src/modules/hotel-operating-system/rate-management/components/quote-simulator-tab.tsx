"use client";

import { useMemo, useState } from "react";
import {
  DAY_LABELS,
  addDaysISO,
  computeNightlyRate,
  formatPeso,
  formatPesoShort,
  parseDateUTC,
  validatePromo,
} from "../lib/rate-engine";
import type {
  LockedReservationQuote,
  PromoCode,
  RateAuditEntry,
  RateRole,
  RateRule,
  RoomTypeRate,
} from "../types";

interface QuoteSimulatorTabProps {
  activeRole: RateRole;
  roomTypes: RoomTypeRate[];
  rateRules: RateRule[];
  promoCodes: PromoCode[];
  lockedReservations: LockedReservationQuote[];
  auditLogs: RateAuditEntry[];
  submitting: boolean;
  onLockQuote: (payload: {
    channel: string;
    roomCode: string;
    checkIn: string;
    checkOut: string;
    promoCode: string;
  }) => void;
}

const SAMPLE_PROMO_CHIPS = [
  "BAYFRONT15",
  "HOLIDAY1500",
  "SUPERFLAT9999",
  "EARLY2027",
  "NOVFLASH",
];

export function QuoteSimulatorTab({
  activeRole,
  roomTypes,
  rateRules,
  promoCodes,
  lockedReservations,
  auditLogs,
  submitting,
  onLockQuote,
}: QuoteSimulatorTabProps) {
  const [channel, setChannel] = useState(
    activeRole === "Front Desk Agent"
      ? "Front Desk Walk-In"
      : "Public Booking Engine (/hotel-landing-page/booking)"
  );
  const [roomCode, setRoomCode] = useState(roomTypes[1]?.code || roomTypes[0]?.code || "DLX-K");
  const [checkIn, setCheckIn] = useState("2026-12-21");
  const [checkOut, setCheckOut] = useState("2026-12-25");
  const [promoInput, setPromoInput] = useState("");
  const [appliedPromoCode, setAppliedPromoCode] = useState("");

  const quote = useMemo(() => {
    if (!checkIn || !checkOut || checkOut <= checkIn) {
      return {
        validDates: false,
        nights: [] as Array<{
          date: string;
          finalRate: number;
          basePrice: number;
          winningRule: RateRule | null;
        }>,
        subtotal: 0,
        effDisc: 0,
        finalTotal: 0,
        floorActive: false,
        promoResult: null as ReturnType<typeof validatePromo> | null,
      };
    }

    const nights: Array<{
      date: string;
      finalRate: number;
      basePrice: number;
      winningRule: RateRule | null;
    }> = [];
    let cur = checkIn;
    let guard = 0;
    while (cur < checkOut && guard < 30) {
      const calc = computeNightlyRate(roomCode, cur, roomTypes, rateRules);
      nights.push({ date: cur, ...calc });
      cur = addDaysISO(cur, 1);
      guard++;
    }

    const subtotal = nights.reduce((s, n) => s + n.finalRate, 0);
    const pr = appliedPromoCode
      ? validatePromo(
          appliedPromoCode,
          roomCode,
          nights.length,
          subtotal,
          checkIn,
          promoCodes
        )
      : null;

    let effDisc = pr?.valid ? pr.discount : 0;
    let finalTotal = subtotal - effDisc;
    let floorActive = false;
    if (finalTotal < 0) {
      effDisc = subtotal;
      finalTotal = 0;
      floorActive = true;
    }

    return {
      validDates: true,
      nights,
      subtotal,
      effDisc,
      finalTotal,
      floorActive,
      promoResult: pr,
    };
  }, [checkIn, checkOut, roomCode, roomTypes, rateRules, appliedPromoCode, promoCodes]);

  const handleQuickPromo = (code: string) => {
    setPromoInput(code);
    setAppliedPromoCode(code);
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left 5 Cols: Live Dynamic Quote & Promo Validator */}
      <div className="xl:col-span-5 bg-card rounded-xl border border-border shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-border bg-muted/50">
          <h2 className="text-sm font-bold text-foreground">
            Live Dynamic Quote &amp; Promo Validator
          </h2>
          <p className="text-[11px] text-muted-foreground">
            Night-by-night rate calculation across weekday/weekend/holiday
            boundaries
          </p>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <div>
            <label
              htmlFor="sim-channel"
              className="block font-semibold text-foreground mb-1"
            >
              Booking Channel
            </label>
            <select
              id="sim-channel"
              value={channel}
              onChange={(e) => setChannel(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 font-medium text-foreground dark:[&>option]:bg-card dark:[&>option]:text-foreground"
            >
              <option value="Public Booking Engine (/hotel-landing-page/booking)">
                Public Booking Engine (/hotel-landing-page/booking)
              </option>
              <option value="Front Desk Walk-In">
                Front Desk Walk-In / Phone Reservation
              </option>
            </select>
          </div>

          <div>
            <label
              htmlFor="sim-room-type"
              className="block font-semibold text-foreground mb-1"
            >
              Room Type
            </label>
            <select
              id="sim-room-type"
              value={roomCode}
              onChange={(e) => setRoomCode(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 font-medium text-foreground dark:[&>option]:bg-card dark:[&>option]:text-foreground"
            >
              {roomTypes.map((rt) => (
                <option key={rt.code} value={rt.code}>
                  {rt.name} ({rt.code}) — Base {formatPesoShort(rt.basePrice)}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="sim-checkin"
                className="block font-semibold text-foreground mb-1"
              >
                Check-In Date
              </label>
              <input
                id="sim-checkin"
                type="date"
                min="2025-01-01"
                max="2028-12-31"
                value={checkIn}
                onChange={(e) => setCheckIn(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-2.5 py-2 font-mono text-foreground"
              />
            </div>
            <div>
              <label
                htmlFor="sim-checkout"
                className="block font-semibold text-foreground mb-1"
              >
                Check-Out Date
              </label>
              <input
                id="sim-checkout"
                type="date"
                min="2025-01-01"
                max="2028-12-31"
                value={checkOut}
                onChange={(e) => setCheckOut(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-2.5 py-2 font-mono text-foreground"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="sim-promo-input"
              className="block font-semibold text-foreground mb-1"
            >
              Promo Code
            </label>
            <div className="flex gap-2">
              <input
                id="sim-promo-input"
                type="text"
                value={promoInput}
                onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                placeholder="Enter code (e.g. BAYFRONT15)"
                className="flex-1 rounded-lg border border-border bg-background px-3 py-2 font-mono uppercase text-foreground"
              />
              <button
                type="button"
                onClick={() => setAppliedPromoCode(promoInput.trim().toUpperCase())}
                className="px-3.5 py-2 rounded-lg bg-foreground hover:opacity-90 text-background font-semibold transition cursor-pointer"
              >
                Apply
              </button>
            </div>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {SAMPLE_PROMO_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => handleQuickPromo(chip)}
                  className="px-2 py-0.5 rounded bg-muted hover:bg-muted/80 font-mono text-[10px] font-semibold text-foreground cursor-pointer"
                >
                  {chip}
                </button>
              ))}
            </div>
          </div>

          {quote.promoResult ? (
            <div
              className={`rounded-lg p-3 text-xs font-medium border ${
                quote.promoResult.valid
                  ? "bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-300"
                  : "bg-red-50 border-red-200 text-red-700 dark:bg-red-950/40 dark:border-red-900 dark:text-red-300"
              }`}
            >
              {quote.promoResult.msg}
            </div>
          ) : null}

          <div className="rounded-lg border border-border overflow-hidden">
            <div className="px-3 py-2 bg-muted/50 border-b border-border flex items-center justify-between text-[11px] font-bold text-muted-foreground">
              <span>Night-by-Night Calculation</span>
              <span className="font-mono text-foreground">
                {quote.validDates
                  ? `${quote.nights.length} night${quote.nights.length > 1 ? "s" : ""}`
                  : "Invalid dates"}
              </span>
            </div>
            <div className="divide-y divide-border max-h-52 overflow-y-auto px-3">
              {!quote.validDates ? (
                <div className="py-3 text-red-600 dark:text-red-400 font-medium">
                  Check-out must be after check-in.
                </div>
              ) : (
                quote.nights.map((n) => (
                  <div
                    key={n.date}
                    className="py-2 flex items-center justify-between gap-2 text-[11px]"
                  >
                    <div>
                      <div className="font-mono font-semibold text-foreground">
                        {n.date} ({DAY_LABELS[parseDateUTC(n.date).getUTCDay()]})
                      </div>
                      <div className="text-[10px] text-muted-foreground">
                        {n.winningRule
                          ? `${n.winningRule.name} (P${n.winningRule.priority})`
                          : "Static Base Rate"}
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <div className="font-bold text-foreground">
                        {formatPesoShort(n.finalRate)}
                      </div>
                      {n.finalRate !== n.basePrice ? (
                        <div className="text-[10px] text-muted-foreground line-through">
                          {formatPesoShort(n.basePrice)}
                        </div>
                      ) : null}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {quote.floorActive ? (
            <div className="rounded-lg bg-amber-50 border border-amber-200 dark:bg-amber-950/40 dark:border-amber-800 p-2.5 text-[11px] text-amber-800 dark:text-amber-200 font-medium">
              Non-negative guardrail active: Flat discount capped so final room
              total never drops below ₱0.00.
            </div>
          ) : null}

          <div className="rounded-xl bg-muted/40 border border-border p-4 space-y-2 tabular-nums">
            <div className="flex justify-between text-muted-foreground">
              <span>Room Subtotal</span>
              <span className="font-mono font-semibold text-foreground">
                {formatPeso(quote.subtotal)}
              </span>
            </div>
            <div className="flex justify-between text-muted-foreground">
              <span>Promo Discount</span>
              <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                -{formatPeso(quote.effDisc)}
              </span>
            </div>
            <div className="pt-2 border-t border-border flex items-center justify-between">
              <span className="font-bold text-foreground text-sm">
                Quoted Total
              </span>
              <span className="font-mono font-extrabold text-lg text-[#2563EB] dark:text-blue-400">
                {formatPeso(quote.finalTotal)}
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={
              submitting ||
              !quote.validDates ||
              Boolean(appliedPromoCode && quote.promoResult && !quote.promoResult.valid)
            }
            onClick={() =>
              onLockQuote({
                channel,
                roomCode,
                checkIn,
                checkOut,
                promoCode: appliedPromoCode,
              })
            }
            className="w-full py-2.5 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-muted disabled:text-muted-foreground disabled:cursor-not-allowed text-white font-semibold shadow-sm transition cursor-pointer"
          >
            {submitting
              ? "Locking Quote..."
              : "Lock Quoted Rate to Reservations"}
          </button>
        </div>
      </div>

      {/* Right 7 Cols: Locked Reservations & Append-Only Audit Trail */}
      <div className="xl:col-span-7 space-y-6">
        <div className="bg-card rounded-xl border border-border shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 border-b border-border">
            <h3 className="text-sm font-bold text-foreground">
              Locked Reservations
            </h3>
            <p className="text-[11px] text-muted-foreground">
              Confirmed quotes are immune to future rate rule changes unless
              manually repriced.
            </p>
          </div>
          {lockedReservations.length === 0 ? (
            <div className="p-6 text-center text-xs text-muted-foreground">
              No quotes locked yet. Use the Live Quote Simulator to lock a
              dynamic rate.
            </div>
          ) : (
            <div className="divide-y divide-border text-xs">
              {lockedReservations.map((r) => (
                <div
                  key={r.id}
                  className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-muted/30"
                >
                  <div>
                    <div className="font-mono font-bold text-foreground">
                      {r.id}{" "}
                      <span className="font-sans font-semibold text-muted-foreground">
                        · {r.roomCode}
                      </span>
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {r.dates} · {r.channel} · Promo:{" "}
                      <span className="font-mono">{r.promo}</span>
                    </div>
                  </div>
                  <span className="font-mono font-extrabold text-sm text-[#2563EB] dark:text-blue-400 tabular-nums">
                    {r.total}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-card rounded-xl border border-border shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-foreground">
                Immutable Pricing &amp; Promo Audit Trail
              </h3>
              <p className="text-[11px] text-muted-foreground">
                Records actor, role, timestamp, previous → new value, and
                mandatory reason.
              </p>
            </div>
            <span className="px-2 py-0.5 rounded bg-muted font-mono text-[10px] font-semibold text-muted-foreground">
              Append-Only
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[600px]">
              <thead>
                <tr className="border-b border-border bg-muted/60 text-[11px] font-bold text-muted-foreground uppercase">
                  <th className="py-2.5 px-4">Timestamp</th>
                  <th className="py-2.5 px-3">Actor &amp; Role</th>
                  <th className="py-2.5 px-3">Entity &amp; Change</th>
                  <th className="py-2.5 px-4">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-xs">
                {auditLogs.map((a) => (
                  <tr key={a.id} className="hover:bg-muted/30">
                    <td className="py-2.5 px-4 font-mono text-[11px] text-muted-foreground whitespace-nowrap tabular-nums">
                      {a.ts}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-foreground">
                        {a.actor}
                      </div>
                      <div className="text-[10px] text-muted-foreground">
                        {a.role}
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-mono text-[11px] font-semibold text-foreground">
                        {a.entity}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {a.change}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 text-muted-foreground">
                      {a.reason}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
