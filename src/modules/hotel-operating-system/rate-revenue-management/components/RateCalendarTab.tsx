"use client";

import { useMemo, useState } from "react";
import {
  Activity,
  Ban,
  Banknote,
  CalendarRange,
  SlidersHorizontal,
  TrendingUp,
  X,
} from "lucide-react";
import {
  addDaysIso,
  calculateNightlyRate,
  formatPhp,
  formatShortDateParts,
  getDateWindow,
} from "../lib/rate-engine";
import type {
  CalendarOverride,
  NightlyRateCalculation,
  RatePlan,
  RoomTypeGuardrail,
  YieldRule,
} from "../types";

interface RateCalendarTabProps {
  baseStartDate: string;
  roomTypes: RoomTypeGuardrail[];
  ratePlans: RatePlan[];
  yieldRules: YieldRule[];
  dailyOccupancy: Record<string, number>;
  calendarOverrides: Record<string, CalendarOverride>;
  canEditPricing: boolean;
  onSaveSingleCell: (payload: {
    roomTypeId: number;
    dateStr: string;
    overrideRate: number | null;
    minLos: number | null;
    cta: boolean;
    ctd: boolean;
    stopSell: boolean;
  }) => Promise<boolean>;
  onBulkUpdate: (payload: {
    roomTypeId: number;
    startDate: string;
    endDate: string;
    weekdays: number[];
    overrideRate: number | null;
    minLos: number | null;
    cta: boolean;
    ctd: boolean;
    stopSell: boolean;
  }) => Promise<boolean>;
}

const WEEKDAYS = [
  { label: "Mon", val: 1 },
  { label: "Tue", val: 2 },
  { label: "Wed", val: 3 },
  { label: "Thu", val: 4 },
  { label: "Fri", val: 5 },
  { label: "Sat", val: 6 },
  { label: "Sun", val: 0 },
];

export function RateCalendarTab({
  baseStartDate,
  roomTypes,
  ratePlans,
  yieldRules,
  dailyOccupancy,
  calendarOverrides,
  canEditPricing,
  onSaveSingleCell,
  onBulkUpdate,
}: RateCalendarTabProps) {
  const activePlans = useMemo(
    () => ratePlans.filter((p) => p.active),
    [ratePlans]
  );
  const [horizon, setHorizon] = useState<7 | 14 | 30>(7);
  const [windowOffset, setWindowOffset] = useState(0);
  const [planId, setPlanId] = useState<number>(activePlans[0]?.id ?? 1);
  const [roomFilter, setRoomFilter] = useState<string>("all");

  // Cell breakdown modal state
  const [selectedCell, setSelectedCell] =
    useState<NightlyRateCalculation | null>(null);
  const [scRate, setScRate] = useState("");
  const [scMinLos, setScMinLos] = useState("");
  const [scCta, setScCta] = useState(false);
  const [scCtd, setScCtd] = useState(false);
  const [scStop, setScStop] = useState(false);

  // Bulk update modal state
  const [bulkOpen, setBulkOpen] = useState(false);
  const [buRoomId, setBuRoomId] = useState<string>(
    String(roomTypes[0]?.id ?? 1)
  );
  const [buStart, setBuStart] = useState(baseStartDate);
  const [buEnd, setBuEnd] = useState(addDaysIso(baseStartDate, 5));
  const [buDows, setBuDows] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [buRate, setBuRate] = useState("");
  const [buMinLos, setBuMinLos] = useState("");
  const [buCta, setBuCta] = useState(false);
  const [buCtd, setBuCtd] = useState(false);
  const [buStop, setBuStop] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const selectedPlan =
    activePlans.find((p) => p.id === planId) ?? activePlans[0];

  const dates = useMemo(
    () => getDateWindow(addDaysIso(baseStartDate, windowOffset), horizon),
    [baseStartDate, windowOffset, horizon]
  );

  const visibleRooms = useMemo(
    () =>
      roomFilter === "all"
        ? roomTypes
        : roomTypes.filter((r) => String(r.id) === roomFilter),
    [roomTypes, roomFilter]
  );

  const matrix = useMemo(() => {
    const rows = visibleRooms.map((rt) => {
      const cells = dates.map((d) =>
        calculateNightlyRate({
          roomType: rt,
          plan: selectedPlan,
          dateStr: d,
          occPct: dailyOccupancy[d] ?? 65,
          override: calendarOverrides[`${rt.id}_${d}`],
          yieldRules,
        })
      );
      return { rt, cells };
    });

    const allCells = rows.flatMap((row) => row.cells);
    const rateSum = allCells.reduce((sum, cell) => sum + cell.finalRate, 0);
    const yieldNights = allCells.filter((cell) => Boolean(cell.yieldRule)).length;
    const restrictedNights = allCells.filter((cell) => {
      const r = cell.restrictions;
      return r.stopSell || r.cta || r.ctd || Boolean(r.minLos);
    }).length;

    const avgOcc = Math.round(
      dates.reduce((s, d) => s + (dailyOccupancy[d] ?? 65), 0) /
        Math.max(1, dates.length)
    );

    return {
      rows,
      avgAdr: Math.round(rateSum / Math.max(1, allCells.length)),
      avgOcc,
      yieldNights,
      restrictedNights,
    };
  }, [
    visibleRooms,
    dates,
    selectedPlan,
    dailyOccupancy,
    calendarOverrides,
    yieldRules,
  ]);

  function openCellModal(calc: NightlyRateCalculation) {
    setSelectedCell(calc);
    setScRate(calc.overrideRate !== null ? String(calc.overrideRate) : "");
    setScMinLos(
      calc.restrictions.minLos !== null ? String(calc.restrictions.minLos) : ""
    );
    setScCta(calc.restrictions.cta);
    setScCtd(calc.restrictions.ctd);
    setScStop(calc.restrictions.stopSell);
  }

  async function handleSingleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCell) return;
    setSubmitting(true);
    const ok = await onSaveSingleCell({
      roomTypeId: selectedCell.roomType.id,
      dateStr: selectedCell.dateStr,
      overrideRate: scRate.trim() !== "" ? Number(scRate) : null,
      minLos: scMinLos.trim() !== "" ? Number(scMinLos) : null,
      cta: scCta,
      ctd: scCtd,
      stopSell: scStop,
    });
    setSubmitting(false);
    if (ok) setSelectedCell(null);
  }

  async function handleBulkSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    const ok = await onBulkUpdate({
      roomTypeId: Number(buRoomId),
      startDate: buStart,
      endDate: buEnd,
      weekdays: buDows,
      overrideRate: buRate.trim() !== "" ? Number(buRate) : null,
      minLos: buMinLos.trim() !== "" ? Number(buMinLos) : null,
      cta: buCta,
      ctd: buCtd,
      stopSell: buStop,
    });
    setSubmitting(false);
    if (ok) setBulkOpen(false);
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <CalendarRange className="w-4 h-4" />
            </div>
            <h1 className="text-2xl font-extrabold text-foreground tracking-tight">
              Rate Calendar Matrix
            </h1>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Interactive Date × Room Type pricing grid. Click any cell to inspect the full rate formula breakdown or apply overrides.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setBulkOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-xs transition cursor-pointer self-start sm:self-auto"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>Bulk Update Rates &amp; Restrictions</span>
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-border bg-card p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">
              Avg Quoted ADR
            </span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Banknote className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-foreground tabular-nums mt-2">
            {formatPhp(matrix.avgAdr)}
          </div>
          <div className="text-[11px] text-muted-foreground mt-1">
            Across visible horizon &amp; plan
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">
              Projected Occupancy
            </span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <Activity className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-foreground tabular-nums mt-2">
            {matrix.avgOcc}%
          </div>
          <div className="text-[11px] text-muted-foreground mt-1">
            Drives automatic yield uplift
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">
              Active Yield Nights
            </span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-foreground tabular-nums mt-2">
            {matrix.yieldNights}
          </div>
          <div className="text-[11px] text-muted-foreground mt-1">
            Cells adjusted by yield rules
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">
              Restricted / Stop-Sell
            </span>
            <div className="w-8 h-8 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center">
              <Ban className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-foreground tabular-nums mt-2">
            {matrix.restrictedNights}
          </div>
          <div className="text-[11px] text-muted-foreground mt-1">
            Cells with MinLOS, CTA, or STOP
          </div>
        </div>
      </div>

      {/* Filters & Legend */}
      <div className="bg-card rounded-xl border border-border p-3.5 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold text-muted-foreground uppercase">
              Horizon:
            </span>
            <select
              value={horizon}
              onChange={(e) =>
                setHorizon(Number(e.target.value) as 7 | 14 | 30)
              }
              className="px-3 py-1.5 text-xs font-semibold bg-background border border-border rounded-lg text-foreground cursor-pointer"
            >
              <option value={7}>7-Day Week</option>
              <option value={14}>14-Day Window</option>
              <option value={30}>30-Day Window</option>
            </select>
          </div>
          <div className="inline-flex items-center rounded-lg border border-border bg-background overflow-hidden">
            <button
              type="button"
              onClick={() =>
                setWindowOffset((prev) => Math.max(0, prev - horizon))
              }
              disabled={windowOffset <= 0}
              className="px-2.5 py-1.5 text-xs font-semibold text-foreground hover:bg-muted transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              title={`Previous ${horizon} days`}
            >
              ‹ Prev
            </button>
            <button
              type="button"
              onClick={() => setWindowOffset(0)}
              disabled={windowOffset === 0}
              className="px-2.5 py-1.5 text-xs font-semibold border-x border-border text-foreground hover:bg-muted transition cursor-pointer disabled:opacity-45 disabled:cursor-default"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() =>
                setWindowOffset((prev) =>
                  Math.min(548 - horizon, prev + horizon)
                )
              }
              disabled={windowOffset + horizon >= 548}
              className="px-2.5 py-1.5 text-xs font-semibold text-foreground hover:bg-muted transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              title={`Next ${horizon} days`}
            >
              Next ›
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold text-muted-foreground uppercase">
              Rate Plan:
            </span>
            <select
              value={planId}
              onChange={(e) => setPlanId(Number(e.target.value))}
              className="px-3 py-1.5 text-xs font-semibold bg-background border border-border rounded-xl text-foreground cursor-pointer"
            >
              {activePlans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} — {p.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold text-muted-foreground uppercase">
              Room Type:
            </span>
            <select
              value={roomFilter}
              onChange={(e) => setRoomFilter(e.target.value)}
              className="px-3 py-1.5 text-xs font-semibold bg-background border border-border rounded-xl text-foreground cursor-pointer"
            >
              <option value="all">All Room Types</option>
              {roomTypes.map((r) => (
                <option key={r.id} value={String(r.id)}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-muted-foreground">
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
            Yield Uplift
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
            Floor Clamped
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
            Stop-Sell
          </span>
        </div>
      </div>

      {/* Date x Room Type Matrix */}
      <div className="bg-card rounded-2xl border border-border shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-muted/60 border-b border-border">
                <th className="sticky left-0 z-10 bg-muted/95 backdrop-blur-xs px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-muted-foreground min-w-[190px] border-r border-border">
                  Room Type / Occ %
                </th>
                {dates.map((d) => {
                  const info = formatShortDateParts(d);
                  const occ = dailyOccupancy[d] ?? 65;
                  const isWknd = info.dowNum === 5 || info.dowNum === 6;
                  const occBadge =
                    occ >= 85
                      ? "text-rose-600 bg-rose-50 dark:bg-rose-950/60 dark:text-rose-300"
                      : occ >= 70
                      ? "text-amber-700 bg-amber-50 dark:bg-amber-950/60 dark:text-amber-300"
                      : "text-muted-foreground bg-muted";
                  return (
                    <th
                      key={d}
                      className={`px-2.5 py-2.5 text-center min-w-[104px] border-r border-border/60 ${
                        isWknd ? "bg-blue-50/40 dark:bg-blue-950/20" : ""
                      }`}
                    >
                      <div
                        className={`text-[10px] font-bold uppercase ${
                          isWknd
                            ? "text-blue-600 dark:text-blue-400"
                            : "text-muted-foreground"
                        }`}
                      >
                        {info.dow}
                      </div>
                      <div className="text-xs font-extrabold text-foreground">
                        {info.month} {info.day}
                      </div>
                      <div
                        className={`mt-1 inline-block px-1.5 py-0.5 rounded-md text-[10px] font-bold ${occBadge}`}
                      >
                        {occ}% occ
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70 text-xs">
              {matrix.rows.map(({ rt, cells }) => (
                <tr key={rt.id}>
                  <td className="sticky left-0 z-10 bg-card px-4 py-3 border-r border-border">
                    <div className="font-bold text-foreground">{rt.name}</div>
                    <div className="text-[10px] text-muted-foreground font-mono mt-0.5">
                      Base {formatPhp(rt.basePrice)} • Floor{" "}
                      {formatPhp(rt.minFloor)}
                    </div>
                  </td>
                  {cells.map((calc) => {
                    const r = calc.restrictions;
                    const cellTone = r.stopSell
                      ? "bg-rose-50/80 dark:bg-rose-950/25 hover:bg-rose-100/70 dark:hover:bg-rose-950/40"
                      : calc.clampStatus === "floor"
                      ? "bg-amber-50/70 dark:bg-amber-950/20 hover:bg-amber-100/60"
                      : calc.yieldRule && calc.yieldRule.adjustmentPct > 0
                      ? "bg-emerald-50/40 dark:bg-emerald-950/15 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
                      : "hover:bg-muted/50";

                    const compactTag = r.stopSell ? (
                      <span className="inline-block px-1.5 py-0.5 rounded bg-rose-600 text-white text-[9px] font-bold">
                        STOP
                      </span>
                    ) : calc.clampStatus === "floor" ? (
                      <span className="inline-block text-[10px] font-bold text-amber-700 dark:text-amber-400">
                        FLOOR
                      </span>
                    ) : r.minLos || r.cta || r.ctd ? (
                      <span className="inline-block px-1.5 py-0.5 rounded bg-slate-800 dark:bg-slate-200 text-white dark:text-slate-900 text-[9px] font-bold">
                        {r.minLos ? `Min${r.minLos}` : r.cta ? "CTA" : "CTD"}
                      </span>
                    ) : calc.yieldRule ? (
                      <span
                        className={`inline-block text-[10px] font-bold ${
                          calc.yieldRule.adjustmentPct > 0
                            ? "text-emerald-700 dark:text-emerald-400"
                            : "text-blue-600 dark:text-blue-400"
                        }`}
                      >
                        {calc.yieldRule.adjustmentPct > 0 ? "+" : ""}
                        {calc.yieldRule.adjustmentPct}%
                      </span>
                    ) : calc.overrideRate !== null ? (
                      <span className="inline-block text-[10px] font-semibold text-blue-600 dark:text-blue-400">
                        Override
                      </span>
                    ) : null;

                    return (
                      <td
                        key={calc.dateStr}
                        onClick={() => openCellModal(calc)}
                        className={`px-2.5 py-3 text-center border-r border-border/60 cursor-pointer transition align-middle ${cellTone}`}
                      >
                        <div
                          className={`font-extrabold text-xs tabular-nums ${
                            r.stopSell
                              ? "line-through text-rose-600 dark:text-rose-400"
                              : "text-foreground"
                          }`}
                        >
                          {formatPhp(calc.finalRate)}
                        </div>
                        <div className="mt-1 min-h-[16px] flex items-center justify-center">
                          {compactTag}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal 1: Cell Breakdown & Quick Override */}
      {selectedCell && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Cell Rate Breakdown"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 backdrop-blur-sm p-4 animate-in fade-in duration-200"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedCell(null);
          }}
        >
          <div className="bg-card border border-border rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-200 ease-out">
            <div className="px-6 py-4 border-b border-border flex items-start justify-between">
              <div>
                <h3 className="text-base font-extrabold text-foreground">
                  {selectedCell.roomType.name} — {selectedCell.dateStr}
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Plan: {selectedCell.plan.code} ({selectedCell.plan.name}) •
                  Occupancy: {selectedCell.occPct}%
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCell(null)}
                className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div className="rounded-2xl border border-border bg-muted/40 p-4 space-y-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Deterministic Pricing Pipeline
                </div>
                <div className="flex justify-between">
                  <span>1. Room Base Price</span>
                  <span className="font-mono font-semibold">
                    {formatPhp(selectedCell.basePrice)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>2. Seasonal Override</span>
                  <span className="font-mono font-semibold">
                    {selectedCell.overrideRate !== null
                      ? formatPhp(selectedCell.overrideRate)
                      : "None (Using Base)"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>
                    3. Occupancy Yield (
                    {selectedCell.yieldRule
                      ? selectedCell.yieldRule.name
                      : "No Band"}
                    )
                  </span>
                  <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                    {selectedCell.yieldAdjAmt >= 0 ? "+" : ""}
                    {formatPhp(selectedCell.yieldAdjAmt)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>
                    4. Rate Plan Modifier ({selectedCell.plan.code})
                  </span>
                  <span className="font-mono font-semibold">
                    {selectedCell.planAdjAmt >= 0 ? "+" : ""}
                    {formatPhp(selectedCell.planAdjAmt)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-border pt-2">
                  <span>
                    5. Guardrail Bounds [
                    {formatPhp(selectedCell.roomType.minFloor)} –{" "}
                    {formatPhp(selectedCell.roomType.maxCeiling)}]
                  </span>
                  <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
                    {selectedCell.clampStatus
                      ? `CLAMPED (${selectedCell.clampStatus.toUpperCase()})`
                      : "Within Bounds"}
                  </span>
                </div>
                <div className="flex justify-between border-t border-border pt-2 text-sm font-extrabold text-foreground">
                  <span>Final Effective Nightly Rate</span>
                  <span className="text-blue-600 dark:text-blue-400">
                    {formatPhp(selectedCell.finalRate)}
                  </span>
                </div>
              </div>

              <form
                onSubmit={handleSingleSave}
                className="space-y-3 border-t border-border pt-3"
              >
                <h4 className="font-bold text-foreground">
                  Quick Single-Night Override
                </h4>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-foreground mb-1">
                      Override Rate (PHP)
                    </label>
                    <input
                      type="number"
                      value={scRate}
                      disabled={!canEditPricing}
                      onChange={(e) => setScRate(e.target.value)}
                      placeholder="Empty = Base"
                      className="w-full px-3 py-1.5 border border-border rounded-xl bg-background font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-foreground mb-1">
                      MinLOS (Nights)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={scMinLos}
                      disabled={!canEditPricing}
                      onChange={(e) => setScMinLos(e.target.value)}
                      placeholder="None"
                      className="w-full px-3 py-1.5 border border-border rounded-xl bg-background font-mono"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-4">
                  <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={scCta}
                      disabled={!canEditPricing}
                      onChange={(e) => setScCta(e.target.checked)}
                      className="accent-amber-600"
                    />
                    CTA
                  </label>
                  <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={scCtd}
                      disabled={!canEditPricing}
                      onChange={(e) => setScCtd(e.target.checked)}
                      className="accent-amber-600"
                    />
                    CTD
                  </label>
                  <label className="inline-flex items-center gap-1.5 font-semibold text-rose-600 dark:text-rose-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={scStop}
                      disabled={!canEditPricing}
                      onChange={(e) => setScStop(e.target.checked)}
                      className="accent-rose-600"
                    />
                    Stop-Sell
                  </label>
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setSelectedCell(null)}
                    className="px-3.5 py-1.5 rounded-xl border border-border font-semibold text-foreground cursor-pointer"
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    disabled={!canEditPricing || submitting}
                    className="px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold cursor-pointer"
                  >
                    {submitting ? "Saving..." : "Save Cell"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Modal 2: Bulk Calendar Update */}
      {bulkOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Bulk Calendar Update"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 backdrop-blur-sm p-4 animate-in fade-in duration-200"
          onClick={(e) => {
            if (e.target === e.currentTarget) setBulkOpen(false);
          }}
        >
          <div className="bg-card border border-border rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-200 ease-out">
            <div className="px-6 py-4 border-b border-border flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-foreground">
                  Bulk Calendar Update
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Apply seasonal rates &amp; restrictions across date ranges and weekdays.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBulkOpen(false)}
                className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleBulkSubmit} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-foreground mb-1">
                  Target Room Type
                </label>
                <select
                  value={buRoomId}
                  onChange={(e) => setBuRoomId(e.target.value)}
                  className="w-full px-3 py-2 border border-border rounded-xl bg-background text-foreground"
                >
                  {roomTypes.map((r) => (
                    <option key={r.id} value={String(r.id)}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-foreground mb-1">
                    Start Date
                  </label>
                  <input
                    type="date"
                    required
                    min={baseStartDate}
                    max={addDaysIso(baseStartDate, 548)}
                    value={buStart}
                    onChange={(e) => {
                      const nextStart = e.target.value;
                      setBuStart(nextStart);
                      if (nextStart && buEnd && buEnd < nextStart) {
                        setBuEnd(nextStart);
                      }
                    }}
                    className="w-full px-3 py-2 border border-border rounded-xl bg-background text-foreground"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-foreground mb-1">
                    End Date
                  </label>
                  <input
                    type="date"
                    required
                    min={buStart || baseStartDate}
                    max={addDaysIso(baseStartDate, 548)}
                    value={buEnd}
                    onChange={(e) => setBuEnd(e.target.value)}
                    className="w-full px-3 py-2 border border-border rounded-xl bg-background text-foreground"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-foreground mb-1.5">
                  Apply on Weekdays
                </label>
                <div className="flex flex-wrap gap-2">
                  {WEEKDAYS.map((w) => {
                    const checked = buDows.includes(w.val);
                    return (
                      <label
                        key={w.val}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-muted border border-border cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setBuDows((prev) =>
                              checked
                                ? prev.filter((x) => x !== w.val)
                                : [...prev, w.val]
                            )
                          }
                          className="accent-blue-600"
                        />
                        {w.label}
                      </label>
                    );
                  })}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-foreground mb-1">
                    Seasonal Override Rate (PHP)
                  </label>
                  <input
                    type="number"
                    value={buRate}
                    onChange={(e) => setBuRate(e.target.value)}
                    placeholder="Leave blank to keep"
                    className="w-full px-3 py-2 border border-border rounded-xl bg-background font-mono"
                  />
                </div>
                <div>
                  <label
                    title="Minimum Length of Stay — required consecutive nights"
                    className="block font-semibold text-foreground mb-1 cursor-help underline decoration-dotted decoration-muted-foreground/60 underline-offset-2"
                  >
                    MinLOS (Nights)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={buMinLos}
                    onChange={(e) => setBuMinLos(e.target.value)}
                    placeholder="e.g., 2"
                    className="w-full px-3 py-2 border border-border rounded-xl bg-background font-mono"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-4 pt-1">
                <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={buCta}
                    onChange={(e) => setBuCta(e.target.checked)}
                    className="accent-amber-600"
                  />
                  CTA (Closed to Arrival)
                </label>
                <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={buCtd}
                    onChange={(e) => setBuCtd(e.target.checked)}
                    className="accent-amber-600"
                  />
                  CTD (Closed to Departure)
                </label>
                <label className="inline-flex items-center gap-1.5 font-semibold text-rose-600 dark:text-rose-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={buStop}
                    onChange={(e) => setBuStop(e.target.checked)}
                    className="accent-rose-600"
                  />
                  Stop-Sell
                </label>
              </div>
              <div className="pt-2 flex justify-end gap-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setBulkOpen(false)}
                  className="px-4 py-2 rounded-xl border border-border font-semibold text-foreground cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!canEditPricing || submitting}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? "Applying..." : "Apply Bulk Update"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
