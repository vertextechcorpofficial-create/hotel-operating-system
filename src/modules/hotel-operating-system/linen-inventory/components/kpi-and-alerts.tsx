"use client";

import {
  AlertTriangle,
  BellRing,
  Layers,
  Package,
  ShieldAlert,
} from "lucide-react";
import type { InventoryItem, LostFoundItem } from "../types";
import { getRetention } from "../lib/linen-engine";

interface KpiAndAlertsProps {
  lostAndFound: LostFoundItem[];
  inventory: InventoryItem[];
  systemDate: string;
  mode?: "lostfound" | "inventory" | "all";
}

export function KpiAndAlerts({
  lostAndFound,
  inventory,
  systemDate,
  mode = "all",
}: KpiAndAlertsProps) {
  const activeLf = lostAndFound.filter(
    (i) => !["Claimed", "Shipped", "Disposed"].includes(i.status)
  );
  const vaultCount = activeLf.filter((i) => i.highValue).length;
  const pendingVault = activeLf.filter(
    (i) => i.highValue && !i.vaultVerified
  ).length;
  const overdueCount = activeLf.filter(
    (i) => getRetention(i.foundDate, systemDate).isOverdue
  ).length;

  const belowParCount = inventory.filter(
    (i) => i.cleanStock < i.parLevel
  ).length;
  const totalSoiled = inventory
    .filter((i) => i.category === "Linens")
    .reduce((sum, i) => sum + i.soiledStock, 0);

  const showLf = mode === "all" || mode === "lostfound";
  const showInv = mode === "all" || mode === "inventory";

  return (
    <div className="space-y-4">
      <section
        className={`grid grid-cols-1 ${
          mode === "all" ? "md:grid-cols-3" : "md:grid-cols-2"
        } gap-4`}
      >
        {showLf ? (
          <>
            <div className="relative overflow-hidden rounded-2xl border border-border bg-gradient-to-br from-[#F0F7FF] via-card to-[#F8FAFC] dark:from-blue-950/30 dark:via-card dark:to-card p-5 shadow-sm flex items-center justify-between transition hover:shadow-md">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
                  <span>Active Lost &amp; Found Items</span>
                  <span className="w-2 h-2 rounded-full bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.7)]" />
                </div>
                <div className="text-3xl font-extrabold text-foreground mt-1.5 tracking-tight tabular-nums">
                  {activeLf.length}
                </div>
                <span className="text-xs text-muted-foreground mt-1 block">
                  {vaultCount} High-Value items in Vault
                </span>
              </div>
              <div className="w-12 h-12 rounded-full bg-card border border-blue-100/80 dark:border-blue-900/60 shadow-sm text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                <Package className="w-5 h-5" />
              </div>
              <div className="absolute bottom-0 inset-x-4 h-[2px] rounded-full bg-blue-200/70 dark:bg-blue-800/50" />
            </div>

            <div className="relative overflow-hidden rounded-2xl border border-amber-200/80 dark:border-amber-900/60 bg-gradient-to-br from-[#FFF7ED] via-[#FFFBF5] to-card dark:from-amber-950/30 dark:via-card dark:to-card p-5 shadow-sm flex items-center justify-between transition hover:shadow-md">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
                  <span>Vault Verification / Retention Alerts</span>
                  <BellRing className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                </div>
                <div className="text-3xl font-extrabold text-foreground mt-1.5 tracking-tight tabular-nums">
                  {pendingVault + overdueCount}
                </div>
                <span className="text-xs text-muted-foreground mt-1 block">
                  {pendingVault} awaiting Vault verify • {overdueCount} past
                  90-day retention
                </span>
              </div>
              <div className="w-12 h-12 rounded-full bg-[#FEF3C7]/90 dark:bg-amber-950/60 border border-amber-200/70 dark:border-amber-800/60 shadow-sm text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div className="absolute bottom-0 inset-x-0 h-[3px] bg-gradient-to-r from-amber-500 via-amber-400 to-amber-300" />
            </div>
          </>
        ) : null}

        {showInv ? (
          <>
            <div className="bg-card text-card-foreground border border-border rounded-xl p-4 shadow-2xs flex items-start justify-between">
              <div>
                <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  Inventory Par Health
                </span>
                <div className="text-2xl font-bold text-foreground mt-1 tabular-nums">
                  {belowParCount}{" "}
                  <span className="text-xs font-medium text-muted-foreground">
                    below par
                  </span>
                </div>
                <span className="text-[11px] text-muted-foreground mt-1 block">
                  {totalSoiled} soiled linens pending laundry
                </span>
              </div>
              <div className="w-9 h-9 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <Layers className="w-4 h-4" />
              </div>
            </div>
            {mode === "inventory" ? (
              <div className="bg-card text-card-foreground border border-border rounded-xl p-4 shadow-2xs flex items-start justify-between">
                <div>
                  <span className="text-xs font-semibold text-muted-foreground">
                    Tracked SKUs &amp; Linens
                  </span>
                  <div className="text-2xl font-bold text-foreground mt-1 tabular-nums">
                    {inventory.length}
                  </div>
                  <span className="text-[11px] text-muted-foreground mt-1 block">
                    {inventory.filter((i) => i.status === "Reorder Requested").length}{" "}
                    reorders pending procurement
                  </span>
                </div>
                <div className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-[#1a68ff] dark:text-blue-400 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-4 h-4" />
                </div>
              </div>
            ) : null}
          </>
        ) : null}
      </section>

      <section className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-2.5 text-xs text-amber-900 dark:text-amber-200">
          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5 sm:mt-0" />
          <div>
            {mode === "lostfound" ? (
              <>
                <strong>{pendingVault}</strong> high-value item(s) awaiting
                Supervisor Vault verification • <strong>{overdueCount}</strong>{" "}
                overdue unclaimed item(s) past the 90-day retention period.
              </>
            ) : mode === "inventory" ? (
              <>
                <strong>{belowParCount}</strong> inventory item(s) below par
                level • <strong>{totalSoiled}</strong> soiled linen(s) pending
                laundry return.
              </>
            ) : (
              <>
                <strong>{belowParCount}</strong> inventory item(s) below par
                level • <strong>{pendingVault}</strong> high-value item(s)
                awaiting Supervisor Vault verification •{" "}
                <strong>{overdueCount}</strong> overdue unclaimed item(s) past
                the 90-day retention period.
              </>
            )}
          </div>
        </div>
        <span className="text-[11px] font-semibold whitespace-nowrap shrink-0 text-amber-800 dark:text-amber-200 bg-amber-100 dark:bg-amber-900/60 border border-amber-300 dark:border-amber-700 px-2.5 py-0.5 rounded-full">
          Actionable Alerts
        </span>
      </section>
    </div>
  );
}
