"use client";

import { AlertTriangle, Banknote, BedDouble, Clock } from "lucide-react";
import type {
  CatalogItem,
  FolioLedgerEntry,
  ServiceOrder,
  ShiftLedgerEntry,
  ShiftState,
} from "../types";
import { formatPhp } from "../lib/pos-engine";

interface KpiRowProps {
  orders: ServiceOrder[];
  folioItems: FolioLedgerEntry[];
  shiftEntries: ShiftLedgerEntry[];
  catalog: CatalogItem[];
  shiftState: ShiftState;
  onSelectQueueTab: () => void;
  onOpenFolios: () => void;
  onOpenShift: () => void;
  onSelectCatalogTab: () => void;
}

export function KpiRow({
  orders,
  folioItems,
  shiftEntries,
  catalog,
  shiftState,
  onSelectQueueTab,
  onOpenFolios,
  onOpenShift,
  onSelectCatalogTab,
}: KpiRowProps) {
  const activeQueueCount = orders.filter((o) =>
    ["Ordered", "Preparing", "Out for Delivery"].includes(o.status)
  ).length;
  const roomChargedTotal = folioItems.reduce((s, f) => s + f.amount, 0);
  const cashDrawerTotal = shiftEntries.reduce((s, e) => s + e.amount, 0);
  const stockAlertsCount = catalog.filter(
    (c) => !c.active || (c.tracked && c.stock === 0)
  ).length;

  return (
    <section
      aria-label="KPI Summary"
      className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 no-print"
    >
      <button
        type="button"
        onClick={onSelectQueueTab}
        className="text-left bg-card text-card-foreground border border-border rounded-xl p-4 shadow-2xs flex items-start justify-between hover:border-[#1a68ff] transition"
      >
        <div>
          <span className="text-xs font-semibold text-muted-foreground">
            Active Queue Orders
          </span>
          <div className="text-2xl font-bold text-foreground mt-1 tabular-nums">
            {activeQueueCount}
          </div>
          <span className="text-[11px] text-muted-foreground mt-0.5 block">
            Ordered / Preparing / Delivery
          </span>
        </div>
        <div className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-[#1a68ff] dark:text-blue-400 flex items-center justify-center shrink-0">
          <Clock className="w-4 h-4" />
        </div>
      </button>

      <button
        type="button"
        onClick={onOpenFolios}
        className="text-left bg-card text-card-foreground border border-border rounded-xl p-4 shadow-2xs flex items-start justify-between hover:border-[#1a68ff] transition"
      >
        <div>
          <span className="text-xs font-semibold text-[#1a68ff] dark:text-blue-400">
            Room-Charged Today
          </span>
          <div className="text-2xl font-bold text-foreground mt-1 tabular-nums">
            {formatPhp(roomChargedTotal)}
          </div>
          <span className="text-[11px] text-muted-foreground mt-0.5 block">
            Net posted to Guest Folios
          </span>
        </div>
        <div className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-[#1a68ff] dark:text-blue-400 flex items-center justify-center shrink-0">
          <BedDouble className="w-4 h-4" />
        </div>
      </button>

      <button
        type="button"
        onClick={onOpenShift}
        className="text-left bg-card text-card-foreground border border-border rounded-xl p-4 shadow-2xs flex items-start justify-between hover:border-emerald-500 transition"
      >
        <div>
          <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            Cash Drawer Today
          </span>
          <div className="text-2xl font-bold text-foreground mt-1 tabular-nums">
            {formatPhp(cashDrawerTotal)}
          </div>
          <span className="text-[11px] text-muted-foreground mt-0.5 block">
            Net in Shift Drawer ({shiftState.isOpen ? "Open" : "Closed"})
          </span>
        </div>
        <div className="w-9 h-9 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
          <Banknote className="w-4 h-4" />
        </div>
      </button>

      <button
        type="button"
        onClick={onSelectCatalogTab}
        className="text-left bg-card text-card-foreground border border-border rounded-xl p-4 shadow-2xs flex items-start justify-between hover:border-amber-500 transition"
      >
        <div>
          <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">
            Catalog &amp; Stock Alerts
          </span>
          <div className="text-2xl font-bold text-foreground mt-1 tabular-nums">
            {stockAlertsCount}
          </div>
          <span className="text-[11px] text-muted-foreground mt-0.5 block">
            Out-of-stock or inactive items
          </span>
        </div>
        <div className="w-9 h-9 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
          <AlertTriangle className="w-4 h-4" />
        </div>
      </button>
    </section>
  );
}
