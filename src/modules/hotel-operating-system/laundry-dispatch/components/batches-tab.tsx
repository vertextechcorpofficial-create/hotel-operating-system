"use client";

import Link from "next/link";
import { BedDouble, Plus, RefreshCw, Truck } from "lucide-react";
import type { LinenStockItem, VendorBatch } from "../types";

interface BatchesTabProps {
  view: "vendors" | "linen";
  vendorBatches: VendorBatch[];
  linenStock: LinenStockItem[];
  mutating: boolean;
  onDispatchVendorBatch: () => void;
  onSyncCounts: () => void;
}

export function BatchesTab({
  view,
  vendorBatches,
  linenStock,
  mutating,
  onDispatchVendorBatch,
  onSyncCounts,
}: BatchesTabProps) {
  if (view === "vendors") {
    return (
      <div className="bg-card text-card-foreground rounded-2xl border border-border shadow-2xs p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
              <Truck className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>Outsourced Vendor Batch Logs</span>
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Track off-site dry-cleaning manifests and vendor return ETAs
            </p>
          </div>
          <button
            type="button"
            disabled={mutating}
            onClick={onDispatchVendorBatch}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs transition self-start sm:self-center disabled:opacity-50 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Log Vendor Manifest</span>
          </button>
        </div>

        <div className="space-y-3">
          {vendorBatches.length === 0 ? (
            <p className="py-8 text-center text-xs text-muted-foreground">
              No vendor manifests logged yet.
            </p>
          ) : (
            vendorBatches.map((b) => (
              <div
                key={b.id}
                className="rounded-xl border border-border bg-muted/35 hover:bg-muted/60 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition"
              >
                <div>
                  <div className="text-xs sm:text-sm font-bold text-foreground">
                    {b.id} <span className="text-muted-foreground mx-1">•</span> {b.vendor}
                  </div>
                  <div className="text-[11px] text-muted-foreground mt-0.5">
                    Dispatched: {b.dispatchedAt} • {b.itemCount} Garments • ETA: {b.eta}
                  </div>
                </div>
                <span className="px-3 py-1 rounded-full whitespace-nowrap shrink-0 text-[11px] font-semibold bg-purple-50 dark:bg-purple-950/50 text-purple-800 dark:text-purple-300 border border-purple-200 dark:border-purple-800 self-start sm:self-center">
                  {b.status}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="bg-card text-card-foreground rounded-2xl border border-border shadow-2xs p-5 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
            <BedDouble className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>Housekeeping Linen Inventory Sync</span>
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Live par counts across Clean Ready, Wash Cycle, and Soiled Queues
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
          <Link
            href="/hos/housekeeping-inventory"
            className="px-3 py-1.5 rounded-xl bg-card border border-border hover:bg-muted text-xs font-semibold text-foreground transition"
          >
            View Linen Inventory
          </Link>
          <button
            type="button"
            disabled={mutating}
            onClick={onSyncCounts}
            className="px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-950/50 hover:bg-blue-100 dark:hover:bg-blue-900/50 text-xs font-semibold text-blue-700 dark:text-blue-300 flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Sync Counts</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {linenStock.map((l) => (
          <div
            key={l.item}
            className="rounded-xl border border-border bg-muted/35 p-4 space-y-3 text-xs"
          >
            <div className="font-bold text-foreground">{l.item}</div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground font-medium">Clean Ready:</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400">
                  {l.clean}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground font-medium">In Wash Cycle:</span>
                <span className="font-bold text-blue-600 dark:text-blue-400">
                  {l.inWash}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground font-medium">Soiled Queue:</span>
                <span className="font-bold text-amber-600 dark:text-amber-400">
                  {l.soiled}
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
