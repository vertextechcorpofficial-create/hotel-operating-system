"use client";

import { useState } from "react";
import { Layers, Plus, X } from "lucide-react";
import { formatPhp } from "../lib/rate-engine";
import type {
  RatePlan,
  RatePlanPricingMode,
  RatePlanVisibility,
  RoomTypeGuardrail,
} from "../types";

interface RatePlansTabProps {
  ratePlans: RatePlan[];
  roomTypes: RoomTypeGuardrail[];
  canEditPricing: boolean;
  onCreatePlan: (payload: {
    code: string;
    name: string;
    pricingMode: RatePlanPricingMode;
    adjustmentValue: number;
    isRefundable: boolean;
    visibility: RatePlanVisibility;
  }) => Promise<boolean>;
  onTogglePlan: (planId: number) => Promise<void>;
  onSaveGuardrails: (payload: {
    roomTypeId: number;
    basePrice: number;
    minFloor: number;
    maxCeiling: number;
  }) => Promise<void>;
}

export function RatePlansTab({
  ratePlans,
  roomTypes,
  canEditPricing,
  onCreatePlan,
  onTogglePlan,
  onSaveGuardrails,
}: RatePlansTabProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [pricingMode, setPricingMode] =
    useState<RatePlanPricingMode>("derived_pct");
  const [adjustmentValue, setAdjustmentValue] = useState("-20");
  const [visibility, setVisibility] = useState<RatePlanVisibility>("public");
  const [isRefundable, setIsRefundable] = useState(true);

  const [draftBounds, setDraftBounds] = useState<
    Record<number, { basePrice: string; minFloor: string; maxCeiling: string }>
  >({});

  function getBounds(rt: RoomTypeGuardrail) {
    return (
      draftBounds[rt.id] ?? {
        basePrice: String(rt.basePrice),
        minFloor: String(rt.minFloor),
        maxCeiling: String(rt.maxCeiling),
      }
    );
  }

  async function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    const ok = await onCreatePlan({
      code,
      name,
      pricingMode,
      adjustmentValue: Number(adjustmentValue),
      isRefundable,
      visibility,
    });
    setSubmitting(false);
    if (ok) {
      setModalOpen(false);
      setCode("");
      setName("");
      setAdjustmentValue("-20");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <Layers className="w-4 h-4" />
            </div>
            <h1 className="text-2xl font-extrabold text-foreground tracking-tight">
              Rate Plans &amp; Guardrails
            </h1>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Configure base/derived rate plans and hard floor/ceiling price limits per room type.
          </p>
        </div>

        {canEditPricing && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-xs transition cursor-pointer self-start sm:self-auto"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Rate Plan</span>
          </button>
        )}
      </div>

      {/* Rate Plans Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {ratePlans.map((p) => {
          const adjLabel =
            p.pricingMode === "base"
              ? "Anchor BAR (0%)"
              : p.pricingMode === "derived_pct"
              ? `${p.adjustmentValue > 0 ? "+" : ""}${p.adjustmentValue}% vs BAR`
              : `${p.adjustmentValue > 0 ? "+" : ""}${formatPhp(
                  p.adjustmentValue
                )} vs BAR`;

          return (
            <div
              key={p.id}
              className={`bg-card rounded-2xl border border-border p-5 shadow-xs flex flex-col justify-between space-y-4 ${
                p.active ? "" : "opacity-60"
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2.5 py-0.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-mono text-xs font-bold">
                    {p.code}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                      p.visibility === "public"
                        ? "bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300"
                        : "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                    }`}
                  >
                    {p.visibility.replace("_", " ")}
                  </span>
                </div>
                <h3 className="text-sm font-extrabold text-foreground mt-2.5">
                  {p.name}
                </h3>
                <div className="mt-2 text-xs font-bold text-blue-600 dark:text-blue-400">
                  {adjLabel}
                </div>
                <div className="mt-1.5 text-[11px] text-muted-foreground">
                  {p.isRefundable
                    ? "Refundable policy"
                    : "Non-refundable policy"}
                </div>
              </div>

              <div className="pt-3 border-t border-border flex items-center justify-between">
                <span
                  className={`text-[11px] font-semibold ${
                    p.active
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-muted-foreground"
                  }`}
                >
                  {p.active ? "Active" : "Disabled"}
                </span>
                <button
                  type="button"
                  disabled={!canEditPricing || p.code === "BAR"}
                  onClick={() => onTogglePlan(p.id)}
                  className="px-3 py-1 rounded-lg border border-border hover:bg-muted disabled:opacity-40 text-[11px] font-semibold cursor-pointer"
                >
                  {p.active ? "Disable" : "Enable"}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Room Type Floor & Ceiling Guardrails */}
      <div className="bg-card rounded-2xl border border-border shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-border flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-foreground">
              Room Type Price Guardrails
            </h2>
            <p className="text-[11px] text-muted-foreground">
              Computed nightly rates are strictly clamped between Minimum Floor Price and Maximum Ceiling Price.
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
            Revenue Mgr / GM Only
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-muted/50 border-b border-border text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                <th className="px-4 py-3">Room Type</th>
                <th className="px-4 py-3">Inventory</th>
                <th className="px-4 py-3">Base Price (PHP)</th>
                <th className="px-4 py-3">Min Floor Price</th>
                <th className="px-4 py-3">Max Ceiling Price</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70 text-xs">
              {roomTypes.map((rt) => {
                const b = getBounds(rt);
                return (
                  <tr key={rt.id}>
                    <td className="px-4 py-3.5 font-bold text-foreground">
                      {rt.name}
                      <span className="text-[10px] font-mono text-muted-foreground ml-1.5">
                        {rt.code}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-muted-foreground">
                      {rt.inventory} rooms
                    </td>
                    <td className="px-4 py-3.5">
                      <input
                        type="number"
                        disabled={!canEditPricing}
                        value={b.basePrice}
                        onChange={(e) =>
                          setDraftBounds((prev) => ({
                            ...prev,
                            [rt.id]: { ...b, basePrice: e.target.value },
                          }))
                        }
                        className="w-28 px-2.5 py-1.5 border border-border rounded-lg bg-background font-mono"
                      />
                    </td>
                    <td className="px-4 py-3.5">
                      <input
                        type="number"
                        disabled={!canEditPricing}
                        value={b.minFloor}
                        onChange={(e) =>
                          setDraftBounds((prev) => ({
                            ...prev,
                            [rt.id]: { ...b, minFloor: e.target.value },
                          }))
                        }
                        className="w-28 px-2.5 py-1.5 border border-amber-300 dark:border-amber-800 bg-amber-50/40 dark:bg-amber-950/20 rounded-lg font-mono"
                      />
                    </td>
                    <td className="px-4 py-3.5">
                      <input
                        type="number"
                        disabled={!canEditPricing}
                        value={b.maxCeiling}
                        onChange={(e) =>
                          setDraftBounds((prev) => ({
                            ...prev,
                            [rt.id]: { ...b, maxCeiling: e.target.value },
                          }))
                        }
                        className="w-28 px-2.5 py-1.5 border border-blue-300 dark:border-blue-800 bg-blue-50/40 dark:bg-blue-950/20 rounded-lg font-mono"
                      />
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <button
                        type="button"
                        disabled={!canEditPricing}
                        onClick={() =>
                          onSaveGuardrails({
                            roomTypeId: rt.id,
                            basePrice: Number(b.basePrice),
                            minFloor: Number(b.minFloor),
                            maxCeiling: Number(b.maxCeiling),
                          })
                        }
                        className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 font-semibold text-[11px] disabled:opacity-40 cursor-pointer"
                      >
                        Save Bounds
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Rate Plan Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Create Rate Plan"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 backdrop-blur-sm p-4 animate-in fade-in duration-200"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false);
          }}
        >
          <div className="bg-card border border-border rounded-2xl shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-200 ease-out">
            <div className="px-6 py-4 border-b border-border flex items-center justify-between">
              <h3 className="text-base font-extrabold text-foreground">
                Create Rate Plan
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={handleCreateSubmit}
              className="p-6 space-y-3.5 text-xs"
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-foreground mb-1">
                    Short Code <span className="text-red-500 dark:text-red-400">*</span>
                  </label>
                  <input
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    placeholder="e.g., EARLY20"
                    className="w-full px-3 py-2 border border-border rounded-xl bg-background uppercase font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-foreground mb-1">
                    Visibility
                  </label>
                  <select
                    value={visibility}
                    onChange={(e) =>
                      setVisibility(e.target.value as RatePlanVisibility)
                    }
                    className="w-full px-3 py-2 border border-border rounded-xl bg-background"
                  >
                    <option value="public">Public Portal</option>
                    <option value="front_desk_only">Front Desk Only</option>
                    <option value="corporate">Corporate</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-foreground mb-1">
                  Display Name <span className="text-red-500 dark:text-red-400">*</span>
                </label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Early Bird 20% Off"
                  className="w-full px-3 py-2 border border-border rounded-xl bg-background"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-foreground mb-1">
                    Pricing Mode
                  </label>
                  <select
                    value={pricingMode}
                    onChange={(e) =>
                      setPricingMode(e.target.value as RatePlanPricingMode)
                    }
                    className="w-full px-3 py-2 border border-border rounded-xl bg-background"
                  >
                    <option value="derived_pct">Derived % from BAR</option>
                    <option value="derived_fixed">Derived Fixed (PHP)</option>
                    <option value="base">Base Rate</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-foreground mb-1">
                    Adjustment Value <span className="text-red-500 dark:text-red-400">*</span>
                  </label>
                  <input
                    required
                    type="number"
                    value={adjustmentValue}
                    onChange={(e) => setAdjustmentValue(e.target.value)}
                    placeholder="-20 or +800"
                    className="w-full px-3 py-2 border border-border rounded-xl bg-background font-mono"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 font-semibold text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={isRefundable}
                  onChange={(e) => setIsRefundable(e.target.checked)}
                  className="accent-blue-600"
                />
                Refundable Cancellation Policy
              </label>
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
                  {submitting ? "Saving..." : "Save Plan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
