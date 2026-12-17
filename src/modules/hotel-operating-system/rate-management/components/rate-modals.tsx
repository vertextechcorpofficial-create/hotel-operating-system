"use client";

import { useState, type FormEvent } from "react";
import { X } from "lucide-react";
import {
  ALL_DAYS,
  DAY_LABELS,
  computeNightlyRate,
  formatPeso,
  formatPesoShort,
} from "../lib/rate-engine";
import type {
  PromoCode,
  PromoDiscountType,
  RateAdjustmentType,
  RateRule,
  RateRuleCategory,
  RoomTypeRate,
  RuleLifecycleStatus,
} from "../types";

/* -------------------------------------------------------------------------- */
/* 1. NEW / EDIT RATE RULE MODAL                                              */
/* -------------------------------------------------------------------------- */

interface RuleModalProps {
  existing: RateRule | null;
  roomTypes: RoomTypeRate[];
  submitting: boolean;
  onClose: () => void;
  onSave: (payload: {
    id?: string;
    name: string;
    category: RateRuleCategory;
    adjType: RateAdjustmentType;
    adjValue: number;
    status: "Draft" | "Scheduled" | "Active";
    startDate: string;
    endDate: string;
    roomTypes: string[];
    daysOfWeek: number[];
    reason: string;
  }) => void;
}

export function RateRuleModal({
  existing,
  roomTypes,
  submitting,
  onClose,
  onSave,
}: RuleModalProps) {
  const [name, setName] = useState(existing?.name || "");
  const [category, setCategory] = useState<RateRuleCategory>(
    existing?.category || "Seasonal Rule"
  );
  const [adjType, setAdjType] = useState<RateAdjustmentType>(
    existing?.adjType || "multiplier"
  );
  const [adjValue, setAdjValue] = useState<number>(existing?.adjValue ?? 1.25);
  const [status, setStatus] = useState<"Draft" | "Scheduled" | "Active">(
    existing && ["Draft", "Scheduled", "Active"].includes(existing.status)
      ? (existing.status as "Draft" | "Scheduled" | "Active")
      : "Active"
  );
  const [startDate, setStartDate] = useState(existing?.startDate || "2026-12-15");
  const [endDate, setEndDate] = useState(existing?.endDate || "2026-12-22");
  const [selectedRooms, setSelectedRooms] = useState<string[]>(
    existing?.roomTypes || roomTypes.map((r) => r.code)
  );
  const [selectedDays, setSelectedDays] = useState<number[]>(
    existing?.daysOfWeek || [...ALL_DAYS]
  );
  const [reason, setReason] = useState("");

  const errors: string[] = [];
  if (!name.trim()) errors.push("Rule name is required.");
  if (adjType === "multiplier" && (adjValue <= 0 || adjValue > 5 || Number.isNaN(adjValue))) {
    errors.push("Multiplier must be > 0 and <= 5.00x.");
  }
  if (adjType === "fixed" && (adjValue <= 0 || Number.isNaN(adjValue))) {
    errors.push("Fixed override must be > ₱0.");
  }
  if (!startDate || !endDate || endDate < startDate) {
    errors.push("End date must be on or after start date.");
  }
  if (selectedRooms.length === 0) errors.push("Select at least one room type.");
  if (selectedDays.length === 0) errors.push("Select at least one day of week.");
  if (!reason.trim()) errors.push("Audit reason is mandatory.");

  const toggleRoom = (code: string) => {
    setSelectedRooms((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

  const toggleDay = (dayIdx: number) => {
    setSelectedDays((prev) =>
      prev.includes(dayIdx)
        ? prev.filter((d) => d !== dayIdx)
        : [...prev, dayIdx].sort((a, b) => a - b)
    );
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (errors.length > 0) return;
    onSave({
      id: existing?.id,
      name: name.trim(),
      category,
      adjType,
      adjValue,
      status,
      startDate,
      endDate,
      roomTypes: selectedRooms,
      daysOfWeek: selectedDays,
      reason: reason.trim(),
    });
  };

  return (
    <div
      className="fixed inset-0 bg-slate-950/45 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-label={existing ? "Edit Rate Rule" : "New Rate Rule"}
    >
      <div className="bg-card rounded-2xl border border-border shadow-xl max-w-xl w-full max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in-95 duration-200 ease-out">
        <div className="px-5 py-4 border-b border-border flex items-center justify-between">
          <h3 className="text-base font-bold text-foreground">
            {existing ? `Edit Rate Rule (${existing.id})` : "New Rate Rule"}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="text-muted-foreground hover:text-foreground p-1 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="rm-name" className="block font-semibold text-foreground mb-1">
                Rule Name <span className="text-red-500 dark:text-red-400">*</span>
              </label>
              <input
                id="rm-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Sinulog Peak Surge"
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-foreground focus:outline-none focus:border-[#2563EB]"
              />
            </div>
            <div>
              <label htmlFor="rm-category" className="block font-semibold text-foreground mb-1">
                Rule Category &amp; Priority <span className="text-red-500 dark:text-red-400">*</span>
              </label>
              <select
                id="rm-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as RateRuleCategory)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-foreground focus:outline-none focus:border-[#2563EB] dark:[&>option]:bg-card dark:[&>option]:text-foreground"
              >
                <option value="Holiday Override">Holiday Override (Priority 1)</option>
                <option value="Seasonal Rule">Seasonal Rule (Priority 2)</option>
                <option value="Weekend Rule">Weekend Rule (Priority 3)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="rm-adj-type" className="block font-semibold text-foreground mb-1">
                Adjustment Type <span className="text-red-500 dark:text-red-400">*</span>
              </label>
              <select
                id="rm-adj-type"
                value={adjType}
                onChange={(e) => setAdjType(e.target.value as RateAdjustmentType)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-foreground dark:[&>option]:bg-card dark:[&>option]:text-foreground"
              >
                <option value="multiplier">Multiplier (x)</option>
                <option value="fixed">Fixed Override (₱)</option>
              </select>
            </div>
            <div>
              <label htmlFor="rm-adj-val" className="block font-semibold text-foreground mb-1">
                Value <span className="text-red-500 dark:text-red-400">*</span>
              </label>
              <input
                id="rm-adj-val"
                type="number"
                min="0"
                max="500000"
                step="0.01"
                value={adjValue}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === "") {
                    setAdjValue(0);
                    return;
                  }
                  const num = Number(val);
                  if (Number.isFinite(num) && val.replace(".", "").length <= 8) {
                    setAdjValue(Math.min(500000, Math.max(0, num)));
                  }
                }}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-foreground"
              />
            </div>
            <div>
              <label htmlFor="rm-status" className="block font-semibold text-foreground mb-1">
                Status <span className="text-red-500 dark:text-red-400">*</span>
              </label>
              <select
                id="rm-status"
                value={status}
                onChange={(e) =>
                  setStatus(e.target.value as "Draft" | "Scheduled" | "Active")
                }
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-foreground dark:[&>option]:bg-card dark:[&>option]:text-foreground"
              >
                <option value="Draft">Draft</option>
                <option value="Scheduled">Scheduled</option>
                <option value="Active">Active</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="rm-start" className="block font-semibold text-foreground mb-1">
                Start Date <span className="text-red-500 dark:text-red-400">*</span>
              </label>
              <input
                id="rm-start"
                type="date"
                min="2025-01-01"
                max="2028-12-31"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-foreground"
              />
            </div>
            <div>
              <label htmlFor="rm-end" className="block font-semibold text-foreground mb-1">
                End Date <span className="text-red-500 dark:text-red-400">*</span>
              </label>
              <input
                id="rm-end"
                type="date"
                min="2025-01-01"
                max="2028-12-31"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-foreground"
              />
            </div>
          </div>

          <div>
            <span className="block font-semibold text-foreground mb-1.5">
              Applicable Room Types <span className="text-red-500 dark:text-red-400">*</span>
            </span>
            <div className="grid grid-cols-2 gap-2">
              {roomTypes.map((rt) => (
                <label
                  key={rt.code}
                  className="flex items-center gap-2 border border-border rounded-lg px-2.5 py-1.5 bg-muted/40 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={selectedRooms.includes(rt.code)}
                    onChange={() => toggleRoom(rt.code)}
                    className="accent-[#2563EB]"
                  />
                  <span className="font-semibold text-foreground truncate">
                    {rt.name}
                  </span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <span className="block font-semibold text-foreground mb-1.5">
              Active Days of Week <span className="text-red-500 dark:text-red-400">*</span>
            </span>
            <div className="flex flex-wrap gap-2">
              {DAY_LABELS.map((lbl, idx) => (
                <label
                  key={lbl}
                  className="flex items-center gap-1.5 border border-border rounded-lg px-2.5 py-1 bg-muted/40 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={selectedDays.includes(idx)}
                    onChange={() => toggleDay(idx)}
                    className="accent-[#2563EB]"
                  />
                  <span className="text-foreground">{lbl}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="rm-reason" className="block font-semibold text-foreground mb-1">
              Audit Reason <span className="text-red-500 dark:text-red-400">*</span>
            </label>
            <input
              id="rm-reason"
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Enter business justification for audit log..."
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-foreground"
            />
          </div>

          {errors.length > 0 ? (
            <div className="rounded-lg bg-red-50 border border-red-200 dark:bg-red-950/40 dark:border-red-900 p-3 text-red-700 dark:text-red-300 space-y-1">
              {errors.map((err) => (
                <div key={err}>• {err}</div>
              ))}
            </div>
          ) : null}

          <div className="pt-3 border-t border-border flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-border font-semibold text-foreground hover:bg-muted cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || errors.length > 0}
              className="px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-muted disabled:text-muted-foreground disabled:cursor-not-allowed text-white font-semibold cursor-pointer"
            >
              {submitting ? "Saving..." : "Save Rate Rule"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. CREATE / EDIT PROMO CODE MODAL                                          */
/* -------------------------------------------------------------------------- */

interface PromoModalProps {
  existing: PromoCode | null;
  roomTypes: RoomTypeRate[];
  submitting: boolean;
  onClose: () => void;
  onSave: (payload: {
    id?: string;
    code: string;
    description: string;
    discType: PromoDiscountType;
    discValue: number;
    status: "Draft" | "Scheduled" | "Active";
    validFrom: string;
    validUntil: string;
    minNights: number;
    minSpend: number;
    totalCap: number;
    roomTypes: string[];
    reason: string;
  }) => void;
}

export function PromoCodeModal({
  existing,
  roomTypes,
  submitting,
  onClose,
  onSave,
}: PromoModalProps) {
  const [code, setCode] = useState(existing?.code || "");
  const [description, setDescription] = useState(existing?.description || "");
  const [discType, setDiscType] = useState<PromoDiscountType>(
    existing?.discType || "percent"
  );
  const [discValue, setDiscValue] = useState<number>(existing?.discValue ?? 15);
  const [status, setStatus] = useState<"Draft" | "Scheduled" | "Active">(
    existing && ["Draft", "Scheduled", "Active"].includes(existing.status)
      ? (existing.status as "Draft" | "Scheduled" | "Active")
      : "Active"
  );
  const [validFrom, setValidFrom] = useState(existing?.validFrom || "2026-12-09");
  const [validUntil, setValidUntil] = useState(existing?.validUntil || "2026-12-31");
  const [minNights, setMinNights] = useState<number>(existing?.minNights ?? 1);
  const [minSpend, setMinSpend] = useState<number>(existing?.minSpend ?? 0);
  const [totalCap, setTotalCap] = useState<number>(existing?.totalCap ?? 50);
  const [selectedRooms, setSelectedRooms] = useState<string[]>(
    existing?.roomTypes || roomTypes.map((r) => r.code)
  );
  const [reason, setReason] = useState("");

  const errors: string[] = [];
  if (code.trim().length < 3) errors.push("Promo code must be at least 3 characters.");
  if (!description.trim()) errors.push("Description is required.");
  if (discType === "percent" && (discValue <= 0 || discValue > 100 || Number.isNaN(discValue))) {
    errors.push("Percentage discount must be between 1% and 100%.");
  }
  if (discType === "flat" && (discValue <= 0 || Number.isNaN(discValue))) {
    errors.push("Flat discount must be > ₱0.");
  }
  if (!validFrom || !validUntil || validUntil < validFrom) {
    errors.push("Valid Until must be on or after Valid From.");
  }
  if (totalCap < 1 || Number.isNaN(totalCap)) errors.push("Usage cap must be at least 1.");
  if (selectedRooms.length === 0) errors.push("Select at least one eligible room type.");
  if (!reason.trim()) errors.push("Audit reason is mandatory.");

  const toggleRoom = (c: string) => {
    setSelectedRooms((prev) =>
      prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]
    );
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (errors.length > 0) return;
    onSave({
      id: existing?.id,
      code: code.trim().toUpperCase(),
      description: description.trim(),
      discType,
      discValue,
      status,
      validFrom,
      validUntil,
      minNights: Math.max(1, minNights),
      minSpend: Math.max(0, minSpend),
      totalCap,
      roomTypes: selectedRooms,
      reason: reason.trim(),
    });
  };

  return (
    <div
      className="fixed inset-0 bg-slate-950/45 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-label={existing ? "Edit Promo Code" : "Create Promo Code"}
    >
      <div className="bg-card rounded-2xl border border-border shadow-xl max-w-xl w-full max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in-95 duration-200 ease-out">
        <div className="px-5 py-4 border-b border-border flex items-center justify-between">
          <h3 className="text-base font-bold text-foreground">
            {existing ? `Edit Promo Code (${existing.code})` : "Create Promo Code"}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="text-muted-foreground hover:text-foreground p-1 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="pm-code" className="block font-semibold text-foreground mb-1">
                Promo Code <span className="text-red-500 dark:text-red-400">*</span>
              </label>
              <input
                id="pm-code"
                type="text"
                value={code}
                onChange={(e) =>
                  setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))
                }
                placeholder="e.g. SUMMER20"
                className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono uppercase text-foreground"
              />
            </div>
            <div>
              <label htmlFor="pm-desc" className="block font-semibold text-foreground mb-1">
                Description <span className="text-red-500 dark:text-red-400">*</span>
              </label>
              <input
                id="pm-desc"
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g. 20% off direct bookings"
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-foreground"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="pm-disc-type" className="block font-semibold text-foreground mb-1">
                Discount Type <span className="text-red-500 dark:text-red-400">*</span>
              </label>
              <select
                id="pm-disc-type"
                value={discType}
                onChange={(e) => setDiscType(e.target.value as PromoDiscountType)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-foreground dark:[&>option]:bg-card dark:[&>option]:text-foreground"
              >
                <option value="percent">Percentage (%)</option>
                <option value="flat">Flat Amount (₱)</option>
              </select>
            </div>
            <div>
              <label htmlFor="pm-disc-val" className="block font-semibold text-foreground mb-1">
                Discount Value <span className="text-red-500 dark:text-red-400">*</span>
              </label>
              <input
                id="pm-disc-val"
                type="number"
                min="0"
                max="500000"
                step="1"
                value={discValue}
                onChange={(e) => {
                  const raw = e.target.value.replace(/\D/g, "").slice(0, 6);
                  setDiscValue(raw === "" ? 0 : Math.min(500000, Number(raw)));
                }}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-foreground"
              />
            </div>
            <div>
              <label htmlFor="pm-status" className="block font-semibold text-foreground mb-1">
                Status <span className="text-red-500 dark:text-red-400">*</span>
              </label>
              <select
                id="pm-status"
                value={status}
                onChange={(e) =>
                  setStatus(e.target.value as "Draft" | "Scheduled" | "Active")
                }
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-foreground dark:[&>option]:bg-card dark:[&>option]:text-foreground"
              >
                <option value="Draft">Draft</option>
                <option value="Scheduled">Scheduled</option>
                <option value="Active">Active</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="pm-from" className="block font-semibold text-foreground mb-1">
                Valid From <span className="text-red-500 dark:text-red-400">*</span>
              </label>
              <input
                id="pm-from"
                type="date"
                min="2025-01-01"
                max="2028-12-31"
                value={validFrom}
                onChange={(e) => setValidFrom(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-foreground"
              />
            </div>
            <div>
              <label htmlFor="pm-until" className="block font-semibold text-foreground mb-1">
                Valid Until <span className="text-red-500 dark:text-red-400">*</span>
              </label>
              <input
                id="pm-until"
                type="date"
                min="2025-01-01"
                max="2028-12-31"
                value={validUntil}
                onChange={(e) => setValidUntil(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-foreground"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="pm-min-n" className="block font-semibold text-foreground mb-1">
                Min Nights
              </label>
              <input
                id="pm-min-n"
                type="number"
                min="1"
                max="365"
                value={minNights}
                onChange={(e) => {
                  const raw = e.target.value.replace(/\D/g, "").slice(0, 3);
                  setMinNights(raw === "" ? 1 : Math.min(365, Number(raw)));
                }}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-foreground"
              />
            </div>
            <div>
              <label htmlFor="pm-min-s" className="block font-semibold text-foreground mb-1">
                Min Spend (₱)
              </label>
              <input
                id="pm-min-s"
                type="number"
                min="0"
                max="500000"
                value={minSpend}
                onChange={(e) => {
                  const raw = e.target.value.replace(/\D/g, "").slice(0, 6);
                  setMinSpend(raw === "" ? 0 : Math.min(500000, Number(raw)));
                }}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-foreground"
              />
            </div>
            <div>
              <label htmlFor="pm-cap" className="block font-semibold text-foreground mb-1">
                Usage Cap <span className="text-red-500 dark:text-red-400">*</span>
              </label>
              <input
                id="pm-cap"
                type="number"
                min="1"
                max="10000"
                value={totalCap}
                onChange={(e) => {
                  const raw = e.target.value.replace(/\D/g, "").slice(0, 5);
                  setTotalCap(raw === "" ? 1 : Math.min(10000, Number(raw)));
                }}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-foreground"
              />
            </div>
          </div>

          <div>
            <span className="block font-semibold text-foreground mb-1.5">
              Eligible Room Types <span className="text-red-500 dark:text-red-400">*</span>
            </span>
            <div className="grid grid-cols-2 gap-2">
              {roomTypes.map((rt) => (
                <label
                  key={rt.code}
                  className="flex items-center gap-2 border border-border rounded-lg px-2.5 py-1.5 bg-muted/40 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={selectedRooms.includes(rt.code)}
                    onChange={() => toggleRoom(rt.code)}
                    className="accent-[#2563EB]"
                  />
                  <span className="font-semibold text-foreground truncate">
                    {rt.name}
                  </span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="pm-reason" className="block font-semibold text-foreground mb-1">
              Audit Reason <span className="text-red-500 dark:text-red-400">*</span>
            </label>
            <input
              id="pm-reason"
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Enter campaign justification..."
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-foreground"
            />
          </div>

          {errors.length > 0 ? (
            <div className="rounded-lg bg-red-50 border border-red-200 dark:bg-red-950/40 dark:border-red-900 p-3 text-red-700 dark:text-red-300 space-y-1">
              {errors.map((err) => (
                <div key={err}>• {err}</div>
              ))}
            </div>
          ) : null}

          <div className="pt-3 border-t border-border flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-border font-semibold text-foreground hover:bg-muted cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || errors.length > 0}
              className="px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-muted disabled:text-muted-foreground disabled:cursor-not-allowed text-white font-semibold cursor-pointer"
            >
              {submitting ? "Saving..." : "Save Promo Code"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. STATUS CHANGE WITH MANDATORY AUDIT REASON MODAL                         */
/* -------------------------------------------------------------------------- */

interface StatusAuditModalProps {
  title: string;
  description: string;
  nextStatus: RuleLifecycleStatus;
  submitting: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}

export function StatusAuditModal({
  title,
  description,
  submitting,
  onClose,
  onConfirm,
}: StatusAuditModalProps) {
  const [reason, setReason] = useState("");

  return (
    <div
      className="fixed inset-0 bg-slate-950/45 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="bg-card rounded-2xl border border-border shadow-xl max-w-md w-full p-5 space-y-4 animate-in fade-in zoom-in-95 duration-200 ease-out">
        <div className="flex items-center justify-between pb-2 border-b border-border">
          <h3 className="text-sm font-bold text-foreground">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="text-muted-foreground hover:text-foreground p-1 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="text-xs text-muted-foreground">{description}</p>
        <div>
          <label
            htmlFor="status-audit-reason"
            className="block text-xs font-semibold text-foreground mb-1"
          >
            Mandatory Audit Reason <span className="text-red-500 dark:text-red-400">*</span>
          </label>
          <textarea
            id="status-audit-reason"
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Provide reason for audit trail..."
            className="w-full rounded-lg border border-border bg-background p-2.5 text-xs text-foreground focus:outline-none focus:border-[#2563EB]"
          />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg border border-border text-xs font-semibold text-foreground hover:bg-muted cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={submitting || !reason.trim()}
            onClick={() => onConfirm(reason.trim())}
            className="px-3.5 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
          >
            {submitting ? "Updating..." : "Confirm & Log"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. CALENDAR CELL PRECEDENCE BREAKDOWN MODAL                                */
/* -------------------------------------------------------------------------- */

interface PrecedenceModalProps {
  room: RoomTypeRate;
  dateStr: string;
  rateRules: RateRule[];
  roomTypes: RoomTypeRate[];
  onClose: () => void;
}

export function PrecedenceModal({
  room,
  dateStr,
  rateRules,
  roomTypes,
  onClose,
}: PrecedenceModalProps) {
  const calc = computeNightlyRate(room.code, dateStr, roomTypes, rateRules);

  return (
    <div
      className="fixed inset-0 bg-slate-950/45 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-label="Nightly Rate Precedence Breakdown"
    >
      <div className="bg-card rounded-2xl border border-border shadow-xl max-w-md w-full p-5 space-y-4 animate-in fade-in zoom-in-95 duration-200 ease-out">
        <div className="flex items-center justify-between pb-2 border-b border-border">
          <div>
            <h3 className="text-sm font-bold text-foreground">
              Nightly Rate Precedence Breakdown
            </h3>
            <p className="text-xs text-muted-foreground font-mono">
              {room.name} ({room.code}) · {dateStr}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="text-muted-foreground hover:text-foreground p-1 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3 text-xs">
          <div className="p-3 rounded-lg bg-muted/50 border border-border flex justify-between items-center">
            <span className="text-muted-foreground">Static Base Price</span>
            <span className="font-mono font-bold text-foreground">
              {formatPeso(room.basePrice)}
            </span>
          </div>

          <div className="space-y-1.5">
            <div className="font-bold text-foreground">
              Matching Active Rules ({calc.matchingRules.length})
            </div>
            {calc.matchingRules.length === 0 ? (
              <div className="text-muted-foreground italic">
                No active rules matched this date. Base price applies.
              </div>
            ) : (
              calc.matchingRules.map((r, i) => (
                <div
                  key={r.id}
                  className={`p-2.5 rounded-lg border flex items-center justify-between ${
                    i === 0
                      ? "bg-blue-50 border-blue-200 dark:bg-blue-950/40 dark:border-blue-800"
                      : "bg-card border-border opacity-65"
                  }`}
                >
                  <div>
                    <div className="font-bold text-foreground">
                      {r.name}{" "}
                      {i === 0 ? (
                        <span className="ml-1 text-[10px] px-1.5 py-0.5 rounded bg-[#2563EB] text-white">
                          WINNER
                        </span>
                      ) : (
                        <span className="ml-1 text-[10px] text-muted-foreground">
                          Overridden
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      Priority {r.priority} · {r.category}
                    </div>
                  </div>
                  <span className="font-mono font-bold text-foreground">
                    {r.adjType === "fixed"
                      ? formatPesoShort(r.adjValue)
                      : `${r.adjValue.toFixed(2)}x`}
                  </span>
                </div>
              ))
            )}
          </div>

          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 dark:bg-emerald-950/40 dark:border-emerald-800 flex justify-between items-center">
            <span className="font-bold text-emerald-900 dark:text-emerald-200">
              Final Computed Nightly Rate
            </span>
            <span className="font-mono font-extrabold text-base text-emerald-700 dark:text-emerald-300">
              {formatPeso(calc.finalRate)}
            </span>
          </div>
        </div>

        <div className="flex justify-end pt-2 border-t border-border">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-foreground text-background text-xs font-semibold cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
