"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Info, PhilippinePeso, Plus, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { RATE_MANAGEMENT_ROLE_EVENT } from "./components/header-role-switcher";
import { QuoteSimulatorTab } from "./components/quote-simulator-tab";
import {
  PrecedenceModal,
  PromoCodeModal,
  RateRuleModal,
  StatusAuditModal,
} from "./components/rate-modals";
import {
  DAY_LABELS,
  addDaysISO,
  computeNightlyRate,
  formatPesoShort,
  formatShortDate,
  parseDateUTC,
} from "./lib/rate-engine";
import type {
  PromoCode,
  RateRole,
  RateRule,
  RateWorkspaceState,
  RoomTypeRate,
  RuleLifecycleStatus,
} from "./types";

type ActiveTab = "rules" | "promos" | "calendar" | "simulator";

function statusPill(status: RuleLifecycleStatus) {
  const styles: Record<RuleLifecycleStatus, string> = {
    Active:
      "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800",
    Scheduled:
      "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800",
    Draft: "bg-muted text-muted-foreground border-border",
    Expired:
      "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800",
    Deactivated:
      "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800",
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${styles[status]}`}
    >
      {status}
    </span>
  );
}

export default function RateManagementModule() {
  const [workspace, setWorkspace] = useState<RateWorkspaceState | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [activeRole, setActiveRole] = useState<RateRole>(
    "Revenue/Hotel Manager"
  );
  const [activeTab, setActiveTab] = useState<ActiveTab>("rules");

  // Filters
  const [ruleSearch, setRuleSearch] = useState("");
  const [ruleStatusFilter, setRuleStatusFilter] = useState<
    "ALL" | RuleLifecycleStatus
  >("ALL");
  const [ruleRoomFilter, setRuleRoomFilter] = useState("ALL");

  const [promoSearch, setPromoSearch] = useState("");
  const [promoStatusFilter, setPromoStatusFilter] = useState<
    "ALL" | RuleLifecycleStatus
  >("ALL");
  const [promoRoomFilter, setPromoRoomFilter] = useState("ALL");

  // Calendar
  const [calendarStartDate, setCalendarStartDate] = useState("2026-12-09");
  const [calendarRoomFilter, setCalendarRoomFilter] = useState("ALL");

  // Modals
  const [ruleModalState, setRuleModalState] = useState<{
    open: boolean;
    existing: RateRule | null;
  }>({ open: false, existing: null });
  const [promoModalState, setPromoModalState] = useState<{
    open: boolean;
    existing: PromoCode | null;
  }>({ open: false, existing: null });
  const [statusModalState, setStatusModalState] = useState<{
    entityType: "rule" | "promo";
    id: string;
    title: string;
    description: string;
    nextStatus: RuleLifecycleStatus;
  } | null>(null);
  const [precedenceCell, setPrecedenceCell] = useState<{
    room: RoomTypeRate;
    dateStr: string;
  } | null>(null);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch("/api/hos/rate-management", {
        cache: "no-store",
      });
      if (!res.ok) {
        const errBody = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(
          errBody?.error || `Failed to load rate workspace (${res.status})`
        );
      }
      const data = (await res.json()) as RateWorkspaceState;
      setWorkspace(data);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : "Failed to load rate workspace."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  useEffect(() => {
    const onRole = (e: Event) => {
      const custom = e as CustomEvent<RateRole>;
      if (custom.detail) setActiveRole(custom.detail);
    };
    window.addEventListener(RATE_MANAGEMENT_ROLE_EVENT, onRole);
    return () => window.removeEventListener(RATE_MANAGEMENT_ROLE_EVENT, onRole);
  }, []);

  const postAction = async (payload: Record<string, unknown>) => {
    setSubmitting(true);
    try {
      const res = await fetch("/api/hos/rate-management", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, role: activeRole }),
      });
      const json = (await res.json().catch(() => null)) as {
        error?: string;
        message?: string;
        workspace?: RateWorkspaceState;
      } | null;
      if (!res.ok) {
        throw new Error(json?.error || `Request failed (${res.status})`);
      }
      if (json?.workspace) setWorkspace(json.workspace);
      if (json?.message) toast.success(json.message);
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action failed.");
      return false;
    } finally {
      setSubmitting(false);
    }
  };

  const patchEntity = async (id: string, payload: Record<string, unknown>) => {
    setSubmitting(true);
    try {
      const res = await fetch(
        `/api/hos/rate-management/${encodeURIComponent(id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...payload, role: activeRole }),
        }
      );
      const json = (await res.json().catch(() => null)) as {
        error?: string;
        message?: string;
        workspace?: RateWorkspaceState;
      } | null;
      if (!res.ok) {
        throw new Error(json?.error || `Update failed (${res.status})`);
      }
      if (json?.workspace) setWorkspace(json.workspace);
      if (json?.message) toast.success(json.message);
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed.");
      return false;
    } finally {
      setSubmitting(false);
    }
  };

  const isManager = activeRole === "Revenue/Hotel Manager";

  const kpis = useMemo(() => {
    if (!workspace || workspace.roomTypes.length === 0) {
      return {
        activeRules: 0,
        activePromos: 0,
        totalRedemptions: 0,
        baseAdr: 0,
        dynAdr: 0,
        liftPct: 0,
      };
    }
    const activeRules = workspace.rateRules.filter(
      (r) => r.status === "Active"
    ).length;
    const activePromos = workspace.promoCodes.filter(
      (p) => p.status === "Active"
    ).length;
    const totalRedemptions = workspace.promoCodes.reduce(
      (s, p) => s + p.usedCount,
      0
    );
    const baseAdr =
      workspace.roomTypes.reduce((s, r) => s + r.basePrice, 0) /
      workspace.roomTypes.length;
    let dynSum = 0;
    let cnt = 0;
    for (let i = 0; i < 14; i++) {
      const dStr = addDaysISO("2026-12-09", i);
      for (const rt of workspace.roomTypes) {
        dynSum += computeNightlyRate(
          rt.code,
          dStr,
          workspace.roomTypes,
          workspace.rateRules
        ).finalRate;
        cnt++;
      }
    }
    const dynAdr = cnt > 0 ? dynSum / cnt : baseAdr;
    const liftPct = baseAdr > 0 ? ((dynAdr - baseAdr) / baseAdr) * 100 : 0;

    return {
      activeRules,
      activePromos,
      totalRedemptions,
      baseAdr,
      dynAdr,
      liftPct,
    };
  }, [workspace]);

  const filteredRules = useMemo(() => {
    if (!workspace) return [];
    const q = ruleSearch.toLowerCase().trim();
    return workspace.rateRules
      .filter(
        (r) =>
          (r.name.toLowerCase().includes(q) ||
            r.id.toLowerCase().includes(q)) &&
          (ruleStatusFilter === "ALL" || r.status === ruleStatusFilter) &&
          (ruleRoomFilter === "ALL" || r.roomTypes.includes(ruleRoomFilter))
      )
      .sort((a, b) => a.priority - b.priority);
  }, [workspace, ruleSearch, ruleStatusFilter, ruleRoomFilter]);

  const filteredPromos = useMemo(() => {
    if (!workspace) return [];
    const q = promoSearch.toLowerCase().trim();
    return workspace.promoCodes.filter(
      (p) =>
        (p.code.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q)) &&
        (promoStatusFilter === "ALL" || p.status === promoStatusFilter) &&
        (promoRoomFilter === "ALL" || p.roomTypes.includes(promoRoomFilter))
    );
  }, [workspace, promoSearch, promoStatusFilter, promoRoomFilter]);

  const calendarDates = useMemo(
    () => Array.from({ length: 14 }, (_, i) => addDaysISO(calendarStartDate, i)),
    [calendarStartDate]
  );

  if (loading && !workspace) {
    return (
      <div className="max-w-[1440px] w-full mx-auto p-4 sm:p-6 space-y-4">
        <div className="h-20 rounded-2xl bg-card border border-border animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-28 rounded-xl bg-card border border-border animate-pulse"
            />
          ))}
        </div>
        <div className="h-96 rounded-2xl bg-card border border-border animate-pulse" />
      </div>
    );
  }

  if (loadError && !workspace) {
    return (
      <div className="max-w-[1440px] w-full mx-auto p-6">
        <div className="rounded-2xl border border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/30 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-bold text-red-800 dark:text-red-300">
              Unable to load Rate Management workspace
            </h2>
            <p className="text-xs text-red-700 dark:text-red-400">{loadError}</p>
          </div>
          <button
            type="button"
            onClick={() => void loadWorkspace()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!workspace) return null;

  return (
    <div className="max-w-[1440px] w-full mx-auto p-2 sm:p-4 lg:p-6 space-y-6">
      {/* Upper Heading & Primary Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-100 text-[#2563EB] dark:bg-blue-950/50 dark:border-blue-800 flex items-center justify-center shrink-0">
              <PhilippinePeso className="w-4 h-4" />
            </span>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-foreground">
              Dynamic Rates, Promos &amp; Seasonal Pricing
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1">
            Configure seasonal multipliers, holiday overrides, and promotional
            voucher codes across the public booking engine and Front Desk.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={!isManager}
            onClick={() => setRuleModalState({ open: true, existing: null })}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-muted disabled:text-muted-foreground disabled:cursor-not-allowed text-white text-xs font-semibold shadow-sm transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            New Rate Rule
          </button>
          <button
            type="button"
            disabled={!isManager}
            onClick={() => setPromoModalState({ open: true, existing: null })}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-border bg-card hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed text-foreground text-xs font-semibold transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Create Promo Code
          </button>
        </div>
      </div>

      {/* RBAC Notice Banner */}
      {!isManager ? (
        <div className="rounded-xl bg-amber-50 border border-amber-200 dark:bg-amber-950/40 dark:border-amber-800 px-4 py-3 text-xs text-amber-800 dark:text-amber-200 flex items-center justify-between gap-3">
          <span className="font-medium">
            {activeRole === "Front Desk Agent"
              ? "Front Desk Agent Role: Rate rules and promo creation are restricted to Revenue/Hotel Managers. You can generate quotes and apply promos in Tab 4."
              : "Public Guest Preview: Configuration controls are disabled. Use Tab 4 to test public booking quotes."}
          </span>
          <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-900/60 font-semibold shrink-0">
            Read-Only Config
          </span>
        </div>
      ) : null}

      {/* 4-Card KPI Summary Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-card rounded-xl border border-border p-4 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">
              Active Rate Rules
            </span>
            <span className="w-7 h-7 rounded-lg bg-blue-50 text-[#2563EB] dark:bg-blue-950/50 dark:text-blue-300 flex items-center justify-center text-xs font-bold">
              R
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-foreground font-mono tabular-nums">
              {kpis.activeRules}
            </span>
            <span className="text-xs text-muted-foreground tabular-nums">
              of {workspace.rateRules.length} rules
            </span>
          </div>
          <div className="mt-2 text-[11px] text-muted-foreground">
            Priority: Holiday (1) &gt; Seasonal (2) &gt; Weekend (3)
          </div>
        </div>

        <div className="bg-card rounded-xl border border-border p-4 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">
              Active Promo Codes
            </span>
            <span className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-300 flex items-center justify-center text-xs font-bold">
              %
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-foreground font-mono tabular-nums">
              {kpis.activePromos}
            </span>
            <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
              {kpis.totalRedemptions} redemptions
            </span>
          </div>
          <div className="mt-2 text-[11px] text-muted-foreground">
            Atomic usage cap &amp; ₱0 floor enforced
          </div>
        </div>

        <div className="bg-card rounded-xl border border-border p-4 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">
              Avg 14-Day Dynamic ADR
            </span>
            <span className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-300 flex items-center justify-center text-xs font-bold">
              ₱
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-foreground font-mono tabular-nums">
              {formatPesoShort(kpis.dynAdr)}
            </span>
            <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
              {kpis.liftPct >= 0 ? "+" : ""}
              {kpis.liftPct.toFixed(1)}%
            </span>
          </div>
          <div className="mt-2 text-[11px] text-muted-foreground tabular-nums">
            Base ADR:{" "}
            <span className="font-mono font-semibold text-foreground">
              {formatPesoShort(kpis.baseAdr)}
            </span>{" "}
            (Dec 9–22)
          </div>
        </div>

        <div className="bg-card rounded-xl border border-border p-4 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">
              Connected Sync Status
            </span>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void postAction({ action: "sync_channels" })}
              className="text-[11px] font-semibold text-[#2563EB] dark:text-blue-400 hover:underline cursor-pointer"
            >
              {submitting ? "Syncing..." : "Sync Now"}
            </button>
          </div>
          <div className="mt-2.5 space-y-1.5 text-[11px]">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Booking Engine</span>
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Live
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Locked Quotes</span>
              <span className="font-mono font-semibold text-foreground tabular-nums">
                {workspace.lockedReservations.length} locked
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">OTA Channel Manager</span>
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Synced
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Primary 4-Tab Segmented Navigation */}
      <div className="bg-card rounded-xl border border-border p-1.5 shadow-sm flex flex-wrap items-center gap-1">
        <button
          type="button"
          onClick={() => setActiveTab("rules")}
          className={`px-4 py-2 rounded-lg text-xs transition shrink-0 whitespace-nowrap cursor-pointer ${
            activeTab === "rules"
              ? "font-semibold bg-[#2563EB] text-white shadow-sm"
              : "font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
          }`}
        >
          1. Rate Rules
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("promos")}
          className={`px-4 py-2 rounded-lg text-xs transition shrink-0 whitespace-nowrap cursor-pointer ${
            activeTab === "promos"
              ? "font-semibold bg-[#2563EB] text-white shadow-sm"
              : "font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
          }`}
        >
          2. Promo Codes
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("calendar")}
          className={`px-4 py-2 rounded-lg text-xs transition shrink-0 whitespace-nowrap cursor-pointer ${
            activeTab === "calendar"
              ? "font-semibold bg-[#2563EB] text-white shadow-sm"
              : "font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
          }`}
        >
          3. Rate Calendar Preview
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("simulator")}
          className={`px-4 py-2 rounded-lg text-xs transition flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer ${
            activeTab === "simulator"
              ? "font-semibold bg-[#2563EB] text-white shadow-sm"
              : "font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
          }`}
        >
          <span>4. Live Quote Simulator &amp; Audit Trail</span>
          <span className="px-1.5 py-0.5 rounded-full bg-muted text-foreground font-mono text-[10px] font-bold leading-none">
            {workspace.auditLogs.length}
          </span>
        </button>
      </div>

      {/* TAB 1: RATE RULES */}
      {activeTab === "rules" ? (
        <section className="space-y-4">
          <div className="rounded-xl bg-blue-50 border border-blue-200 dark:bg-blue-950/30 dark:border-blue-900 px-4 py-3 text-xs text-blue-900 dark:text-blue-200 flex items-start gap-2.5">
            <Info className="w-4 h-4 text-[#2563EB] dark:text-blue-400 shrink-0 mt-0.5" />
            <div>
              <strong>Pricing Policy Notice:</strong> Rate rule activations and
              adjustments apply strictly to <strong>new bookings</strong> and do
              not retroactively alter confirmed reservations unless manually
              repriced.
            </div>
          </div>

          <div className="bg-card rounded-xl border border-border shadow-sm overflow-hidden">
            <div className="p-4 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5 flex-1">
                <input
                  type="text"
                  aria-label="Search rate rules"
                  value={ruleSearch}
                  onChange={(e) => setRuleSearch(e.target.value)}
                  placeholder="Search rule name or ID..."
                  className="w-full sm:w-56 rounded-lg border border-border bg-background px-3 py-1.5 text-xs text-foreground focus:outline-none focus:border-[#2563EB]"
                />
                <select
                  aria-label="Filter rule status"
                  value={ruleStatusFilter}
                  onChange={(e) =>
                    setRuleStatusFilter(
                      e.target.value as "ALL" | RuleLifecycleStatus
                    )
                  }
                  className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-foreground dark:[&>option]:bg-card dark:[&>option]:text-foreground"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="Active">Active</option>
                  <option value="Scheduled">Scheduled</option>
                  <option value="Draft">Draft</option>
                  <option value="Expired">Expired</option>
                  <option value="Deactivated">Deactivated</option>
                </select>
                <select
                  aria-label="Filter rule room type"
                  value={ruleRoomFilter}
                  onChange={(e) => setRuleRoomFilter(e.target.value)}
                  className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-foreground dark:[&>option]:bg-card dark:[&>option]:text-foreground"
                >
                  <option value="ALL">All Room Types</option>
                  {workspace.roomTypes.map((rt) => (
                    <option key={rt.code} value={rt.code}>
                      {rt.name} ({formatPesoShort(rt.basePrice)})
                    </option>
                  ))}
                </select>
              </div>
              <div className="text-[11px] text-muted-foreground font-medium">
                Precedence:{" "}
                <span className="font-semibold text-foreground">P1 Holiday</span>{" "}
                &gt;{" "}
                <span className="font-semibold text-foreground">
                  P2 Seasonal
                </span>{" "}
                &gt;{" "}
                <span className="font-semibold text-foreground">
                  P3 Weekend
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[760px]">
                <thead>
                  <tr className="border-b border-border bg-muted/60 text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                    <th className="py-3 px-4">Rule Name &amp; Type</th>
                    <th className="py-3 px-3 text-center">Priority</th>
                    <th className="py-3 px-3">Adjustment</th>
                    <th className="py-3 px-3">Date Range &amp; Days</th>
                    <th className="py-3 px-3">Room Types</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-xs">
                  {filteredRules.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="py-10 text-center text-muted-foreground"
                      >
                        No rate rules match your filters.{" "}
                        <button
                          type="button"
                          onClick={() => {
                            setRuleSearch("");
                            setRuleStatusFilter("ALL");
                            setRuleRoomFilter("ALL");
                          }}
                          className="text-[#2563EB] dark:text-blue-400 font-semibold underline ml-1 cursor-pointer"
                        >
                          Reset
                        </button>
                      </td>
                    </tr>
                  ) : (
                    filteredRules.map((r) => {
                      const days =
                        r.daysOfWeek.length === 7
                          ? "Mon–Sun"
                          : r.daysOfWeek.map((d) => DAY_LABELS[d]).join(", ");
                      const rooms =
                        r.roomTypes.length === workspace.roomTypes.length
                          ? "All Rooms"
                          : r.roomTypes.join(", ");

                      return (
                        <tr
                          key={r.id}
                          className="hover:bg-muted/30 transition"
                        >
                          <td className="py-3 px-4">
                            <div className="font-bold text-foreground">
                              {r.name}
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              {r.category} ·{" "}
                              <span className="font-mono">{r.id}</span>
                            </div>
                          </td>
                          <td className="py-3 px-3 text-center">
                            <span className="px-2 py-0.5 rounded bg-muted border border-border font-mono font-bold text-foreground">
                              P{r.priority}
                            </span>
                          </td>
                          <td className="py-3 px-3 tabular-nums">
                            {r.adjType === "fixed" ? (
                              <>
                                <span className="font-mono font-bold text-foreground">
                                  {formatPesoShort(r.adjValue)}
                                </span>{" "}
                                <span className="text-muted-foreground">
                                  Fixed
                                </span>
                              </>
                            ) : (
                              <>
                                <span className="font-mono font-bold text-foreground">
                                  {r.adjValue.toFixed(2)}x
                                </span>{" "}
                                <span className="text-muted-foreground">
                                  Mult
                                </span>
                              </>
                            )}
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-mono text-[11px] text-foreground tabular-nums">
                              {r.startDate} → {r.endDate}
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              {days}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-muted-foreground">
                            {rooms}
                          </td>
                          <td className="py-3 px-3">{statusPill(r.status)}</td>
                          <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                            {isManager ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRuleModalState({
                                      open: true,
                                      existing: r,
                                    })
                                  }
                                  className="text-[#2563EB] dark:text-blue-400 hover:underline font-semibold cursor-pointer"
                                >
                                  Edit
                                </button>
                                {r.status !== "Active" ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setStatusModalState({
                                        entityType: "rule",
                                        id: r.id,
                                        title: `Set ${r.id} to Active`,
                                        description: `Transitioning "${r.name}" from ${r.status} → Active.`,
                                        nextStatus: "Active",
                                      })
                                    }
                                    className="text-emerald-600 dark:text-emerald-400 hover:underline font-semibold cursor-pointer"
                                  >
                                    Activate
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setStatusModalState({
                                        entityType: "rule",
                                        id: r.id,
                                        title: `Set ${r.id} to Deactivated`,
                                        description: `Transitioning "${r.name}" from ${r.status} → Deactivated.`,
                                        nextStatus: "Deactivated",
                                      })
                                    }
                                    className="text-red-600 dark:text-red-400 hover:underline font-semibold cursor-pointer"
                                  >
                                    Deactivate
                                  </button>
                                )}
                                {r.status !== "Expired" ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setStatusModalState({
                                        entityType: "rule",
                                        id: r.id,
                                        title: `Set ${r.id} to Expired`,
                                        description: `Transitioning "${r.name}" from ${r.status} → Expired.`,
                                        nextStatus: "Expired",
                                      })
                                    }
                                    className="text-amber-600 dark:text-amber-400 hover:underline font-semibold cursor-pointer"
                                  >
                                    Expire
                                  </button>
                                ) : null}
                              </>
                            ) : (
                              <span className="text-muted-foreground text-[11px]">
                                Manager Only
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      ) : null}

      {/* TAB 2: PROMO CODES */}
      {activeTab === "promos" ? (
        <section className="space-y-4">
          <div className="bg-card rounded-xl border border-border shadow-sm overflow-hidden">
            <div className="p-4 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5 flex-1">
                <input
                  type="text"
                  aria-label="Search promo codes"
                  value={promoSearch}
                  onChange={(e) => setPromoSearch(e.target.value)}
                  placeholder="Search promo code or description..."
                  className="w-full sm:w-60 rounded-lg border border-border bg-background px-3 py-1.5 text-xs text-foreground focus:outline-none focus:border-[#2563EB]"
                />
                <select
                  aria-label="Filter promo status"
                  value={promoStatusFilter}
                  onChange={(e) =>
                    setPromoStatusFilter(
                      e.target.value as "ALL" | RuleLifecycleStatus
                    )
                  }
                  className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-foreground dark:[&>option]:bg-card dark:[&>option]:text-foreground"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="Active">Active</option>
                  <option value="Scheduled">Scheduled</option>
                  <option value="Draft">Draft</option>
                  <option value="Expired">Expired</option>
                  <option value="Deactivated">Deactivated</option>
                </select>
                <select
                  aria-label="Filter promo room type"
                  value={promoRoomFilter}
                  onChange={(e) => setPromoRoomFilter(e.target.value)}
                  className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-foreground dark:[&>option]:bg-card dark:[&>option]:text-foreground"
                >
                  <option value="ALL">All Room Types</option>
                  {workspace.roomTypes.map((rt) => (
                    <option key={rt.code} value={rt.code}>
                      {rt.name}
                    </option>
                  ))}
                </select>
              </div>
              <span className="text-[11px] text-muted-foreground">
                Atomic counter lock prevents oversubscription on last
                redemption.
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[820px]">
                <thead>
                  <tr className="border-b border-border bg-muted/60 text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                    <th className="py-3 px-4">Promo Code</th>
                    <th className="py-3 px-3">Discount</th>
                    <th className="py-3 px-3">Validity &amp; Constraints</th>
                    <th className="py-3 px-3">Usage Cap</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-xs">
                  {filteredPromos.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="py-10 text-center text-muted-foreground"
                      >
                        No promo codes match your filters.{" "}
                        <button
                          type="button"
                          onClick={() => {
                            setPromoSearch("");
                            setPromoStatusFilter("ALL");
                            setPromoRoomFilter("ALL");
                          }}
                          className="text-[#2563EB] dark:text-blue-400 font-semibold underline ml-1 cursor-pointer"
                        >
                          Reset
                        </button>
                      </td>
                    </tr>
                  ) : (
                    filteredPromos.map((p) => {
                      const disc =
                        p.discType === "percent"
                          ? `${p.discValue}% Off`
                          : `${formatPesoShort(p.discValue)} Flat`;
                      const pct = Math.min(
                        100,
                        Math.round((p.usedCount / p.totalCap) * 100)
                      );
                      const rooms =
                        p.roomTypes.length === workspace.roomTypes.length
                          ? "All Rooms"
                          : p.roomTypes.join(", ");
                      const showRaceBtn =
                        p.code === "HOLIDAY1500" &&
                        p.status === "Active" &&
                        p.usedCount < p.totalCap;

                      return (
                        <tr
                          key={p.id}
                          className="hover:bg-muted/30 transition"
                        >
                          <td className="py-3 px-4">
                            <div className="font-mono font-bold text-foreground">
                              {p.code}
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              {p.description}
                            </div>
                          </td>
                          <td className="py-3 px-3 font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                            {disc}
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-mono text-[11px] text-foreground tabular-nums">
                              {p.validFrom} → {p.validUntil}
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              {rooms} · Min {p.minNights}n
                              {p.minSpend > 0
                                ? ` · Min ${formatPesoShort(p.minSpend)}`
                                : ""}
                            </div>
                          </td>
                          <td className="py-3 px-3 w-40">
                            <div className="flex justify-between font-mono text-[11px] tabular-nums">
                              <span
                                className={
                                  p.usedCount >= p.totalCap
                                    ? "text-red-600 dark:text-red-400 font-bold"
                                    : "text-foreground font-semibold"
                                }
                              >
                                {p.usedCount} / {p.totalCap}
                              </span>
                              <span className="text-muted-foreground">
                                {pct}%
                              </span>
                            </div>
                            <div className="w-full h-1.5 bg-muted rounded-full overflow-hidden mt-1">
                              <div
                                className={`h-full ${
                                  p.usedCount >= p.totalCap
                                    ? "bg-red-500"
                                    : "bg-[#2563EB]"
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </td>
                          <td className="py-3 px-3">{statusPill(p.status)}</td>
                          <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                            {showRaceBtn ? (
                              <button
                                type="button"
                                disabled={submitting}
                                onClick={() =>
                                  void postAction({
                                    action: "simulate_race",
                                    promoId: p.id,
                                  })
                                }
                                className="px-2.5 py-1 rounded-md bg-amber-50 border border-amber-300 text-amber-800 hover:bg-amber-100 dark:bg-amber-950/50 dark:border-amber-700 dark:text-amber-300 text-[11px] font-semibold cursor-pointer"
                              >
                                Simulate Concurrent Race
                              </button>
                            ) : null}
                            {isManager ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPromoModalState({
                                      open: true,
                                      existing: p,
                                    })
                                  }
                                  className="text-[#2563EB] dark:text-blue-400 hover:underline font-semibold cursor-pointer"
                                >
                                  Edit
                                </button>
                                {p.status !== "Active" ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setStatusModalState({
                                        entityType: "promo",
                                        id: p.id,
                                        title: `Set ${p.code} to Active`,
                                        description: `Transitioning "${p.code}" from ${p.status} → Active.`,
                                        nextStatus: "Active",
                                      })
                                    }
                                    className="text-emerald-600 dark:text-emerald-400 hover:underline font-semibold cursor-pointer"
                                  >
                                    Activate
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setStatusModalState({
                                        entityType: "promo",
                                        id: p.id,
                                        title: `Set ${p.code} to Deactivated`,
                                        description: `Transitioning "${p.code}" from ${p.status} → Deactivated.`,
                                        nextStatus: "Deactivated",
                                      })
                                    }
                                    className="text-red-600 dark:text-red-400 hover:underline font-semibold cursor-pointer"
                                  >
                                    Deactivate
                                  </button>
                                )}
                              </>
                            ) : (
                              <span className="text-muted-foreground text-[11px]">
                                Read-Only
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      ) : null}

      {/* TAB 3: 14-DAY RATE CALENDAR PREVIEW */}
      {activeTab === "calendar" ? (
        <section className="space-y-4">
          <div className="bg-card rounded-xl border border-border shadow-sm overflow-hidden">
            <div className="p-4 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setCalendarStartDate((d) => addDaysISO(d, -14))
                  }
                  className="px-3 py-1.5 rounded-lg border border-border hover:bg-muted text-xs font-semibold text-foreground transition cursor-pointer"
                >
                  ← Prev 14d
                </button>
                <span className="font-mono text-xs font-bold text-foreground px-2 tabular-nums">
                  {formatShortDate(calendarDates[0])} –{" "}
                  {formatShortDate(calendarDates[13])},{" "}
                  {calendarDates[13].slice(0, 4)}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setCalendarStartDate((d) => addDaysISO(d, 14))
                  }
                  className="px-3 py-1.5 rounded-lg border border-border hover:bg-muted text-xs font-semibold text-foreground transition cursor-pointer"
                >
                  Next 14d →
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 text-xs">
                <select
                  aria-label="Filter calendar room type"
                  value={calendarRoomFilter}
                  onChange={(e) => setCalendarRoomFilter(e.target.value)}
                  className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-foreground dark:[&>option]:bg-card dark:[&>option]:text-foreground"
                >
                  <option value="ALL">All Room Types</option>
                  {workspace.roomTypes.map((rt) => (
                    <option key={rt.code} value={rt.code}>
                      {rt.name}
                    </option>
                  ))}
                </select>
                <span className="text-[11px] text-muted-foreground">
                  Click any cell to inspect rule precedence
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[960px]">
                <thead>
                  <tr className="border-b border-border bg-muted/60 text-[11px] font-bold text-muted-foreground">
                    <th className="py-3 px-4 sticky left-0 bg-muted z-10 border-r border-border w-48">
                      Room Type
                    </th>
                    {calendarDates.map((d) => {
                      const dow = parseDateUTC(d).getUTCDay();
                      const isWknd = dow === 0 || dow === 5 || dow === 6;
                      return (
                        <th
                          key={d}
                          className={`py-2.5 px-1.5 text-center ${
                            isWknd
                              ? "bg-blue-50/50 text-[#2563EB] dark:bg-blue-950/30 dark:text-blue-300"
                              : ""
                          }`}
                        >
                          <div>{DAY_LABELS[dow]}</div>
                          <div className="font-mono text-[10px]">
                            {d.slice(8)}
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-xs">
                  {workspace.roomTypes
                    .filter(
                      (r) =>
                        calendarRoomFilter === "ALL" ||
                        r.code === calendarRoomFilter
                    )
                    .map((rt) => (
                      <tr key={rt.code}>
                        <td className="py-2.5 px-4 sticky left-0 bg-card z-10 border-r border-border">
                          <div className="font-bold text-foreground text-xs">
                            {rt.name}
                          </div>
                          <div className="font-mono text-[10px] text-muted-foreground">
                            Base {formatPesoShort(rt.basePrice)}
                          </div>
                        </td>
                        {calendarDates.map((d) => {
                          const calc = computeNightlyRate(
                            rt.code,
                            d,
                            workspace.roomTypes,
                            workspace.rateRules
                          );
                          const pct = Math.round(
                            ((calc.finalRate - rt.basePrice) / rt.basePrice) *
                              100
                          );
                          const tag = calc.winningRule
                            ? `P${calc.winningRule.priority}`
                            : "Base";
                          const cellColor = !calc.winningRule
                            ? "bg-card hover:bg-muted/40"
                            : calc.winningRule.priority === 1
                            ? "bg-blue-50/80 hover:bg-blue-100/70 dark:bg-blue-950/40 dark:hover:bg-blue-950/60"
                            : "bg-emerald-50/50 hover:bg-emerald-100/50 dark:bg-emerald-950/30 dark:hover:bg-emerald-950/50";

                          return (
                            <td
                              key={d}
                              className="p-1 text-center border-r border-border last:border-r-0"
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  setPrecedenceCell({ room: rt, dateStr: d })
                                }
                                className={`w-full py-2 px-1 rounded-lg ${cellColor} transition flex flex-col items-center leading-tight cursor-pointer`}
                              >
                                <span className="font-mono text-[11px] font-bold text-foreground tabular-nums">
                                  {formatPesoShort(calc.finalRate)}
                                </span>
                                <span
                                  className={`text-[10px] font-semibold tabular-nums ${
                                    pct > 0
                                      ? "text-emerald-700 dark:text-emerald-400"
                                      : "text-muted-foreground"
                                  }`}
                                >
                                  {pct > 0 ? `+${pct}%` : "Base"} · {tag}
                                </span>
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      ) : null}

      {/* TAB 4: LIVE QUOTE SIMULATOR & AUDIT TRAIL */}
      {activeTab === "simulator" ? (
        <QuoteSimulatorTab
          activeRole={activeRole}
          roomTypes={workspace.roomTypes}
          rateRules={workspace.rateRules}
          promoCodes={workspace.promoCodes}
          lockedReservations={workspace.lockedReservations}
          auditLogs={workspace.auditLogs}
          submitting={submitting}
          onLockQuote={(payload) =>
            void postAction({ action: "lock_quote", ...payload })
          }
        />
      ) : null}

      {/* Modals */}
      {ruleModalState.open ? (
        <RateRuleModal
          existing={ruleModalState.existing}
          roomTypes={workspace.roomTypes}
          submitting={submitting}
          onClose={() => setRuleModalState({ open: false, existing: null })}
          onSave={async (payload) => {
            const ok = payload.id
              ? await patchEntity(payload.id, {
                  entityType: "rule",
                  action: "update",
                  ...payload,
                })
              : await postAction({ action: "create_rule", ...payload });
            if (ok) setRuleModalState({ open: false, existing: null });
          }}
        />
      ) : null}

      {promoModalState.open ? (
        <PromoCodeModal
          existing={promoModalState.existing}
          roomTypes={workspace.roomTypes}
          submitting={submitting}
          onClose={() => setPromoModalState({ open: false, existing: null })}
          onSave={async (payload) => {
            const ok = payload.id
              ? await patchEntity(payload.id, {
                  entityType: "promo",
                  action: "update",
                  ...payload,
                })
              : await postAction({ action: "create_promo", ...payload });
            if (ok) setPromoModalState({ open: false, existing: null });
          }}
        />
      ) : null}

      {statusModalState ? (
        <StatusAuditModal
          title={statusModalState.title}
          description={statusModalState.description}
          nextStatus={statusModalState.nextStatus}
          submitting={submitting}
          onClose={() => setStatusModalState(null)}
          onConfirm={async (reason) => {
            const ok = await patchEntity(statusModalState.id, {
              entityType: statusModalState.entityType,
              action: "status",
              nextStatus: statusModalState.nextStatus,
              reason,
            });
            if (ok) setStatusModalState(null);
          }}
        />
      ) : null}

      {precedenceCell ? (
        <PrecedenceModal
          room={precedenceCell.room}
          dateStr={precedenceCell.dateStr}
          rateRules={workspace.rateRules}
          roomTypes={workspace.roomTypes}
          onClose={() => setPrecedenceCell(null)}
        />
      ) : null}
    </div>
  );
}
