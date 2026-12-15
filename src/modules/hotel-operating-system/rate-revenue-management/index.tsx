"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, Scale, TicketPercent } from "lucide-react";
import { calculateNightlyRate } from "./lib/rate-engine";
import { broadcastHosSync, useHosAutoSync } from "./lib/use-auto-sync";
import { ParityQuoteTab } from "./components/ParityQuoteTab";
import { PromoCodesTab } from "./components/PromoCodesTab";
import { RateCalendarTab } from "./components/RateCalendarTab";
import { RatePlansTab } from "./components/RatePlansTab";
import { YieldRulesTab } from "./components/YieldRulesTab";
import type {
  PromoDiscountType,
  RatePlanPricingMode,
  RatePlanVisibility,
  RateRevenueSnapshot,
  StayQuoteResult,
} from "./types";

interface ModuleProps {
  initialSnapshot: RateRevenueSnapshot;
}

function useRateModuleState(initialSnapshot: RateRevenueSnapshot) {
  const [snapshot, setSnapshot] =
    useState<RateRevenueSnapshot>(initialSnapshot);
  const [toast, setToast] = useState<{
    message: string;
    tone: "success" | "error" | "info";
  } | null>(null);

  const notify = useCallback(
    (message: string, tone: "success" | "error" | "info" = "success") => {
      setToast({ message, tone });
    },
    []
  );

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const fetchLatest = useCallback(async (notifySiblings = false) => {
    try {
      const res = await fetch("/api/hos/rates/plans", { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json();
      if (json.success && json.data) {
        setSnapshot(json.data as RateRevenueSnapshot);
        if (notifySiblings) {
          broadcastHosSync("rates");
        }
      }
    } catch {
      // Ignore background sync errors
    }
  }, []);

  const refreshAll = useCallback(async () => {
    await fetchLatest(true);
  }, [fetchLatest]);

  useHosAutoSync(["rates"], () => fetchLatest(false));

  return { snapshot, toast, notify, refreshAll };
}

function ToastBanner({
  toast,
}: {
  toast: { message: string; tone: "success" | "error" | "info" } | null;
}) {
  if (!toast) return null;
  return (
    <div
      role="status"
      className={`fixed bottom-5 right-5 z-50 flex items-center gap-2 px-4 py-3 rounded-xl shadow-lg border text-xs font-semibold ${
        toast.tone === "error"
          ? "bg-rose-600 text-white border-rose-500"
          : toast.tone === "info"
          ? "bg-slate-900 text-white border-slate-700"
          : "bg-emerald-600 text-white border-emerald-500"
      }`}
    >
      {toast.tone === "error" && (
        <AlertTriangle className="w-4 h-4 shrink-0" />
      )}
      <span>{toast.message}</span>
    </div>
  );
}

function OperationalAlerts({ snapshot }: { snapshot: RateRevenueSnapshot }) {
  const hotPromos = useMemo(
    () =>
      snapshot.promoCodes.filter(
        (p) => p.active && p.usedCount / Math.max(1, p.maxRedemptions) >= 0.9
      ),
    [snapshot.promoCodes]
  );

  const parityDrifts = useMemo(() => {
    const barPlan = snapshot.ratePlans[0];
    return snapshot.otaParity.filter((o) => {
      const rt = snapshot.roomTypes.find((r) => r.id === o.roomTypeId);
      if (!rt) return false;
      const directBar = calculateNightlyRate({
        roomType: rt,
        plan: barPlan,
        dateStr: snapshot.baseStartDate,
        occPct: snapshot.dailyOccupancy[snapshot.baseStartDate] ?? 65,
        override:
          snapshot.calendarOverrides[`${rt.id}_${snapshot.baseStartDate}`],
        yieldRules: snapshot.yieldRules,
      }).finalRate;
      return (
        Math.abs(o.bookingRate - directBar) > 150 ||
        Math.abs(o.agodaRate - directBar) > 150
      );
    });
  }, [snapshot]);

  if (hotPromos.length === 0 && parityDrifts.length === 0) return null;

  return (
    <div className="space-y-2">
      {hotPromos.length > 0 && (
        <div className="rounded-2xl border border-amber-200 dark:border-amber-900 bg-amber-50/80 dark:bg-amber-950/30 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950 dark:text-amber-200">
          <div className="flex items-center gap-2">
            <TicketPercent className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>
              <strong>Promo Exhaustion Alert:</strong>{" "}
              <code className="font-mono font-bold">{hotPromos[0].code}</code>{" "}
              has reached{" "}
              {Math.round(
                (hotPromos[0].usedCount / hotPromos[0].maxRedemptions) * 100
              )}
              % ({hotPromos[0].usedCount}/{hotPromos[0].maxRedemptions}) of its
              redemption cap.
            </span>
          </div>
          <Link
            href="/hos/promo-codes"
            className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold"
          >
            Manage Promos
          </Link>
        </div>
      )}

      {parityDrifts.length > 0 && (
        <div className="rounded-2xl border border-rose-200 dark:border-rose-900 bg-rose-50/80 dark:bg-rose-950/30 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-900 dark:text-rose-200">
          <div className="flex items-center gap-2">
            <Scale className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
            <span>
              <strong>Parity Drift Alert:</strong> {parityDrifts.length} room
              type(s) differ from Direct BAR beyond ±₱150 tolerance.
            </span>
          </div>
          <Link
            href="/hos/rate-parity"
            className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold"
          >
            Resolve Parity
          </Link>
        </div>
      )}
    </div>
  );
}

/**
 * Sub-Module 1: Rate Calendar Matrix (/hos/rate-revenue-management)
 */
export function RateCalendarModule({ initialSnapshot }: ModuleProps) {
  const { snapshot, toast, notify, refreshAll } =
    useRateModuleState(initialSnapshot);

  async function handleSaveSingleCell(payload: {
    roomTypeId: number;
    dateStr: string;
    overrideRate: number | null;
    minLos: number | null;
    cta: boolean;
    ctd: boolean;
    stopSell: boolean;
  }): Promise<boolean> {
    const res = await fetch("/api/hos/rates/calendar", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "single_cell", ...payload }),
    });
    const json = await res.json();
    if (!res.ok) {
      notify(json.error || "Failed to update cell.", "error");
      return false;
    }
    await refreshAll();
    notify(`Saved override for ${payload.dateStr}.`);
    return true;
  }

  async function handleBulkUpdate(payload: {
    roomTypeId: number;
    startDate: string;
    endDate: string;
    weekdays: number[];
    overrideRate: number | null;
    minLos: number | null;
    cta: boolean;
    ctd: boolean;
    stopSell: boolean;
  }): Promise<boolean> {
    const res = await fetch("/api/hos/rates/calendar", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "bulk_update", ...payload }),
    });
    const json = await res.json();
    if (!res.ok) {
      notify(json.error || "Failed to apply bulk update.", "error");
      return false;
    }
    await refreshAll();
    notify(`Bulk update applied to ${json.data.updatedCount} night(s).`);
    return true;
  }

  return (
    <div className="max-w-[1600px] w-full mx-auto space-y-6 pb-8">
      <OperationalAlerts snapshot={snapshot} />
      <RateCalendarTab
        baseStartDate={snapshot.baseStartDate}
        roomTypes={snapshot.roomTypes}
        ratePlans={snapshot.ratePlans}
        yieldRules={snapshot.yieldRules}
        dailyOccupancy={snapshot.dailyOccupancy}
        calendarOverrides={snapshot.calendarOverrides}
        canEditPricing={snapshot.canEditPricingRules}
        onSaveSingleCell={handleSaveSingleCell}
        onBulkUpdate={handleBulkUpdate}
      />
      <ToastBanner toast={toast} />
    </div>
  );
}

/**
 * Sub-Module 2: Rate Plans & Guardrails (/hos/rate-plans)
 */
export function RatePlansModule({ initialSnapshot }: ModuleProps) {
  const { snapshot, toast, notify, refreshAll } =
    useRateModuleState(initialSnapshot);

  async function handleCreatePlan(payload: {
    code: string;
    name: string;
    pricingMode: RatePlanPricingMode;
    adjustmentValue: number;
    isRefundable: boolean;
    visibility: RatePlanVisibility;
  }): Promise<boolean> {
    const res = await fetch("/api/hos/rates/plans", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "create_plan", ...payload }),
    });
    const json = await res.json();
    if (!res.ok) {
      notify(json.error || "Failed to create rate plan.", "error");
      return false;
    }
    await refreshAll();
    notify(`Rate plan ${payload.code} created.`);
    return true;
  }

  async function handleTogglePlan(planId: number) {
    const res = await fetch("/api/hos/rates/plans", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "toggle_plan", planId }),
    });
    const json = await res.json();
    if (!res.ok) {
      notify(json.error || "Failed to toggle rate plan.", "error");
      return;
    }
    await refreshAll();
    notify("Rate plan status updated.", "info");
  }

  async function handleSaveGuardrails(payload: {
    roomTypeId: number;
    basePrice: number;
    minFloor: number;
    maxCeiling: number;
  }) {
    const res = await fetch("/api/hos/rates/plans", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "save_guardrails", ...payload }),
    });
    const json = await res.json();
    if (!res.ok) {
      notify(json.error || "Failed to update guardrails.", "error");
      return;
    }
    await refreshAll();
    notify("Room type floor/ceiling guardrails updated.");
  }

  return (
    <div className="max-w-[1600px] w-full mx-auto space-y-6 pb-8">
      <OperationalAlerts snapshot={snapshot} />
      <RatePlansTab
        ratePlans={snapshot.ratePlans}
        roomTypes={snapshot.roomTypes}
        canEditPricing={snapshot.canEditPricingRules}
        onCreatePlan={handleCreatePlan}
        onTogglePlan={handleTogglePlan}
        onSaveGuardrails={handleSaveGuardrails}
      />
      <ToastBanner toast={toast} />
    </div>
  );
}

/**
 * Sub-Module 3: Occupancy Yield Rules (/hos/yield-rules)
 */
export function YieldRulesModule({ initialSnapshot }: ModuleProps) {
  const { snapshot, toast, notify, refreshAll } =
    useRateModuleState(initialSnapshot);

  async function handleCreateYieldRule(payload: {
    name: string;
    minOcc: number;
    maxOcc: number;
    adjustmentPct: number;
    priority: number;
  }): Promise<boolean> {
    const res = await fetch("/api/hos/rates/plans", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "create_yield_rule", ...payload }),
    });
    const json = await res.json();
    if (!res.ok) {
      notify(json.error || "Failed to create yield rule.", "error");
      return false;
    }
    await refreshAll();
    notify("Occupancy yield rule added.");
    return true;
  }

  async function handleToggleYieldRule(ruleId: number) {
    const res = await fetch("/api/hos/rates/plans", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "toggle_yield_rule", ruleId }),
    });
    const json = await res.json();
    if (!res.ok) {
      notify(json.error || "Failed to toggle yield rule.", "error");
      return;
    }
    await refreshAll();
    notify("Yield rule status updated.", "info");
  }

  return (
    <div className="max-w-[1600px] w-full mx-auto space-y-6 pb-8">
      <OperationalAlerts snapshot={snapshot} />
      <YieldRulesTab
        yieldRules={snapshot.yieldRules}
        roomTypes={snapshot.roomTypes}
        canEditPricing={snapshot.canEditPricingRules}
        onCreateYieldRule={handleCreateYieldRule}
        onToggleYieldRule={handleToggleYieldRule}
      />
      <ToastBanner toast={toast} />
    </div>
  );
}

/**
 * Sub-Module 4: Promo Codes (/hos/promo-codes)
 */
export function PromoCodesModule({ initialSnapshot }: ModuleProps) {
  const router = useRouter();
  const { snapshot, toast, notify, refreshAll } =
    useRateModuleState(initialSnapshot);

  async function handleCreatePromo(payload: {
    code: string;
    discountType: PromoDiscountType;
    discountValue: number;
    minNights: number;
    maxRedemptions: number;
    validFrom: string;
    validUntil: string;
  }): Promise<boolean> {
    const res = await fetch("/api/hos/rates/promos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok) {
      notify(json.error || "Failed to create promo code.", "error");
      return false;
    }
    await refreshAll();
    notify(`Promo code ${payload.code} launched.`);
    return true;
  }

  async function handleTogglePromo(promoId: number) {
    const res = await fetch("/api/hos/rates/promos", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ promoId }),
    });
    const json = await res.json();
    if (!res.ok) {
      notify(json.error || "Failed to toggle promo.", "error");
      return;
    }
    await refreshAll();
    notify("Promo status updated.", "info");
  }

  return (
    <div className="max-w-[1600px] w-full mx-auto space-y-6 pb-8">
      <OperationalAlerts snapshot={snapshot} />
      <PromoCodesTab
        baseStartDate={snapshot.baseStartDate}
        promoCodes={snapshot.promoCodes}
        canEditPromos={snapshot.canEditPromos}
        onCreatePromo={handleCreatePromo}
        onTogglePromo={handleTogglePromo}
        onTestInQuote={(code) =>
          router.push(`/hos/rate-parity?promo=${encodeURIComponent(code)}`)
        }
      />
      <ToastBanner toast={toast} />
    </div>
  );
}

/**
 * Sub-Module 5: Parity & Stay Quote Engine (/hos/rate-parity)
 */
export function RateParityModule({
  initialSnapshot,
  initialPromoCode = "",
}: ModuleProps & { initialPromoCode?: string }) {
  const { snapshot, toast, notify, refreshAll } =
    useRateModuleState(initialSnapshot);

  async function handleRunQuote(payload: {
    roomTypeId: number;
    ratePlanId: number;
    checkIn: string;
    checkOut: string;
    promoCode: string;
    confirmSnapshot?: boolean;
  }): Promise<StayQuoteResult | null> {
    const res = await fetch("/api/hos/rates/quote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok) {
      notify(json.error || "Failed to calculate quote.", "error");
      return null;
    }
    if (payload.confirmSnapshot) {
      await refreshAll();
      notify(
        `Confirmed & locked stay snapshot (₱${json.data.netTotal.toLocaleString()}).`
      );
    }
    return json.data as StayQuoteResult;
  }

  async function handleSyncParity() {
    const res = await fetch("/api/hos/rates/plans", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "sync_parity" }),
    });
    const json = await res.json();
    if (!res.ok) {
      notify(json.error || "Failed to sync parity.", "error");
      return;
    }
    await refreshAll();
    notify("100% Rate Parity restored across connected OTA channels.");
  }

  return (
    <div className="max-w-[1600px] w-full mx-auto space-y-6 pb-8">
      <OperationalAlerts snapshot={snapshot} />
      <ParityQuoteTab
        baseStartDate={snapshot.baseStartDate}
        roomTypes={snapshot.roomTypes}
        ratePlans={snapshot.ratePlans}
        yieldRules={snapshot.yieldRules}
        dailyOccupancy={snapshot.dailyOccupancy}
        calendarOverrides={snapshot.calendarOverrides}
        otaParity={snapshot.otaParity}
        auditLogs={snapshot.auditLogs}
        initialPromoCode={initialPromoCode}
        canEditPricing={snapshot.canEditPricingRules}
        onRunQuote={handleRunQuote}
        onSyncParity={handleSyncParity}
      />
      <ToastBanner toast={toast} />
    </div>
  );
}
