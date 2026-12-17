"use client";

import { useMemo, useState } from "react";
import { Gauge, Plus, X } from "lucide-react";
import { findMatchingYieldRule, formatPhp } from "../lib/rate-engine";
import type { RoomTypeGuardrail, YieldRule } from "../types";

interface YieldRulesTabProps {
  yieldRules: YieldRule[];
  roomTypes: RoomTypeGuardrail[];
  canEditPricing: boolean;
  onCreateYieldRule: (payload: {
    name: string;
    minOcc: number;
    maxOcc: number;
    adjustmentPct: number;
    priority: number;
  }) => Promise<boolean>;
  onToggleYieldRule: (ruleId: number) => Promise<void>;
}

export function YieldRulesTab({
  yieldRules,
  roomTypes,
  canEditPricing,
  onCreateYieldRule,
  onToggleYieldRule,
}: YieldRulesTabProps) {
  const [simOcc, setSimOcc] = useState(84);
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [name, setName] = useState("");
  const [minOcc, setMinOcc] = useState("90");
  const [maxOcc, setMaxOcc] = useState("100");
  const [adjPct, setAdjPct] = useState("25");
  const [priority, setPriority] = useState("1");

  const sortedRules = useMemo(
    () => [...yieldRules].sort((a, b) => a.priority - b.priority),
    [yieldRules]
  );

  const sampleRoom = roomTypes[0] ?? {
    id: 1,
    code: "DLX-OCN",
    name: "Deluxe Ocean Room",
    inventory: 12,
    basePrice: 5500,
    minFloor: 4200,
    maxCeiling: 8800,
  };

  const simRule = findMatchingYieldRule(yieldRules, sampleRoom.id, simOcc);
  const simAdj = simRule
    ? Math.round(sampleRoom.basePrice * (simRule.adjustmentPct / 100))
    : 0;
  const simBar = Math.max(
    sampleRoom.minFloor,
    Math.min(sampleRoom.maxCeiling, sampleRoom.basePrice + simAdj)
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    const ok = await onCreateYieldRule({
      name,
      minOcc: Number(minOcc),
      maxOcc: Number(maxOcc),
      adjustmentPct: Number(adjPct),
      priority: Number(priority),
    });
    setSubmitting(false);
    if (ok) {
      setModalOpen(false);
      setName("");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <Gauge className="w-4 h-4" />
            </div>
            <h1 className="text-2xl font-extrabold text-foreground tracking-tight">
              Occupancy Yield Rules
            </h1>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Automated BAR uplift and discount tiers evaluated by priority when occupancy crosses a band.
          </p>
        </div>

        {canEditPricing && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-xs transition cursor-pointer self-start sm:self-auto"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Yield Rule</span>
          </button>
        )}
      </div>

      {/* Occupancy Yield Curve Simulator */}
      <div className="bg-card rounded-2xl border border-border p-5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-foreground">
              Occupancy Yield Curve Simulator ({sampleRoom.name} • Base{" "}
              {formatPhp(sampleRoom.basePrice)})
            </h2>
            <p className="text-[11px] text-muted-foreground">
              Drag the occupancy slider to see which active yield rule triggers in real time.
            </p>
          </div>
          <div className="flex items-center gap-2 bg-muted/60 border border-border rounded-xl px-3 py-1.5 text-xs">
            <span className="text-muted-foreground font-semibold">
              Simulated Occ:
            </span>
            <span className="font-extrabold text-blue-600 dark:text-blue-400">
              {simOcc}%
            </span>
            <span className="text-border">|</span>
            <span className="text-muted-foreground font-semibold">
              Quoted BAR:
            </span>
            <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
              {formatPhp(simBar)}
            </span>
          </div>
        </div>

        <input
          type="range"
          min={0}
          max={100}
          value={simOcc}
          onChange={(e) => setSimOcc(Number(e.target.value))}
          className="w-full accent-blue-600 cursor-pointer"
        />

        <div className="text-xs font-semibold">
          {simRule ? (
            <span className="text-emerald-600 dark:text-emerald-400">
              Triggered Rule: <strong>{simRule.name}</strong> (
              {simRule.adjustmentPct > 0 ? "+" : ""}
              {simRule.adjustmentPct}% → {simAdj >= 0 ? "+" : ""}
              {formatPhp(simAdj)})
            </span>
          ) : (
            <span className="text-muted-foreground">
              No yield rule band matched — Standard Base BAR (
              {formatPhp(sampleRoom.basePrice)}) applies.
            </span>
          )}
        </div>
      </div>

      {/* Yield Rules Table */}
      <div className="bg-card rounded-2xl border border-border shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-muted/50 border-b border-border text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3">Rule Label</th>
                <th className="px-4 py-3">Scope</th>
                <th className="px-4 py-3">Occupancy Band</th>
                <th className="px-4 py-3">Price Adjustment</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70 text-xs">
              {sortedRules.map((r) => (
                <tr
                  key={r.id}
                  className={`${r.active ? "" : "opacity-50"} hover:bg-muted/40`}
                >
                  <td className="px-4 py-3.5 font-mono font-bold text-foreground">
                    #{r.priority}
                  </td>
                  <td className="px-4 py-3.5 font-bold text-foreground">
                    {r.name}
                  </td>
                  <td className="px-4 py-3.5 text-muted-foreground">
                    {r.roomTypeId
                      ? roomTypes.find((x) => x.id === r.roomTypeId)?.name ??
                        "Room Type"
                      : "Property-Wide"}
                  </td>
                  <td className="px-4 py-3.5 font-mono font-semibold text-foreground">
                    {r.minOcc}% – {r.maxOcc}%
                  </td>
                  <td className="px-4 py-3.5">
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-bold ${
                        r.adjustmentPct >= 0
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800"
                          : "bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800"
                      }`}
                    >
                      {r.adjustmentPct >= 0 ? "+" : ""}
                      {r.adjustmentPct}%
                    </span>
                  </td>
                  <td className="px-4 py-3.5">
                    {r.active ? (
                      <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                        Active
                      </span>
                    ) : (
                      <span className="text-muted-foreground">Paused</span>
                    )}
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    <button
                      type="button"
                      disabled={!canEditPricing}
                      onClick={() => onToggleYieldRule(r.id)}
                      className="px-3 py-1 rounded-lg border border-border hover:bg-muted disabled:opacity-40 text-[11px] font-semibold cursor-pointer"
                    >
                      {r.active ? "Pause" : "Activate"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Yield Rule Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Add Occupancy Yield Rule"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 backdrop-blur-sm p-4 animate-in fade-in duration-200"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false);
          }}
        >
          <div className="bg-card border border-border rounded-2xl shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-200 ease-out">
            <div className="px-6 py-4 border-b border-border flex items-center justify-between">
              <h3 className="text-base font-extrabold text-foreground">
                Add Occupancy Yield Rule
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
              <div>
                <label className="block font-semibold text-foreground mb-1">
                  Rule Label <span className="text-red-500 dark:text-red-400">*</span>
                </label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Last-Room Surge >92%"
                  className="w-full px-3 py-2 border border-border rounded-xl bg-background"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-foreground mb-1">
                    Min Occupancy % *
                  </label>
                  <input
                    required
                    type="number"
                    min={0}
                    max={100}
                    value={minOcc}
                    onChange={(e) => setMinOcc(e.target.value)}
                    className="w-full px-3 py-2 border border-border rounded-xl bg-background font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-foreground mb-1">
                    Max Occupancy % *
                  </label>
                  <input
                    required
                    type="number"
                    min={0}
                    max={100}
                    value={maxOcc}
                    onChange={(e) => setMaxOcc(e.target.value)}
                    className="w-full px-3 py-2 border border-border rounded-xl bg-background font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-foreground mb-1">
                    Adjustment % *
                  </label>
                  <input
                    required
                    type="number"
                    value={adjPct}
                    onChange={(e) => setAdjPct(e.target.value)}
                    placeholder="+25 or -10"
                    className="w-full px-3 py-2 border border-border rounded-xl bg-background font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-foreground mb-1">
                    Priority (1 = Highest)
                  </label>
                  <input
                    required
                    type="number"
                    min={1}
                    value={priority}
                    onChange={(e) => setPriority(e.target.value)}
                    className="w-full px-3 py-2 border border-border rounded-xl bg-background font-mono"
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
                  {submitting ? "Saving..." : "Save Rule"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
