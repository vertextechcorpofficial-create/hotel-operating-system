"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  BedDouble,
  ClipboardCheck,
  Eye,
  PackageSearch,
  Plus,
  RefreshCw,
  Search,
  Shirt,
} from "lucide-react";
import { toast } from "sonner";
import { DetailInspector } from "./components/detail-inspector";
import { LINEN_ROLE_EVENT } from "./components/header-role-switcher";
import { KpiAndAlerts } from "./components/kpi-and-alerts";
import {
  ClaimModal,
  LaundryReturnModal,
  LogFoundItemModal,
  ReceiptModal,
  StockAuditModal,
  TurnoverSyncModal,
} from "./components/modals";
import {
  canAuditStock,
  getRetention,
  getStatusBadgeClasses,
} from "./lib/linen-engine";
import type {
  LinenInventoryPayload,
  LinenRole,
  LostFoundItem,
} from "./types";

export default function LinenInventoryModule({
  mode = "all",
}: {
  mode?: "lostfound" | "inventory" | "all";
} = {}) {
  const [data, setData] = useState<LinenInventoryPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mutating, setMutating] = useState(false);

  const [activeRole, setActiveRole] = useState<LinenRole>("Manager / QA");
  const [activeTab, setActiveTab] = useState<"lostfound" | "inventory">(
    mode === "inventory" ? "inventory" : "lostfound"
  );
  const [selectedLfId, setSelectedLfId] = useState<string | null>(null);
  const [selectedInvSku, setSelectedInvSku] = useState<string | null>(null);
  const [managerOverrideEnabled, setManagerOverrideEnabled] = useState(false);

  // Filters
  const [lfSearch, setLfSearch] = useState("");
  const [lfStatusFilter, setLfStatusFilter] = useState("All");
  const [lfHighValueOnly, setLfHighValueOnly] = useState(false);
  const [lfOverdueOnly, setLfOverdueOnly] = useState(false);

  const [invSearch, setInvSearch] = useState("");
  const [invCategoryFilter, setInvCategoryFilter] = useState("All");
  const [invStatusFilter, setInvStatusFilter] = useState("All");
  const [invLowParOnly, setInvLowParOnly] = useState(false);

  // Modals
  const [logModalOpen, setLogModalOpen] = useState(false);
  const [lfModalOpen, setLfModalOpen] = useState(false);
  const [claimItem, setClaimItem] = useState<LostFoundItem | null>(null);
  const [receiptItem, setReceiptItem] = useState<LostFoundItem | null>(null);
  const [stockAuditSku, setStockAuditSku] = useState<string | null>(null);
  const [stockAuditOpen, setStockAuditOpen] = useState(false);
  const [turnoverOpen, setTurnoverOpen] = useState(false);
  const [laundryOpen, setLaundryOpen] = useState(false);

  useEffect(() => {
    const handler = (ev: Event) => {
      const next = (ev as CustomEvent<LinenRole>).detail;
      if (next) {
        setActiveRole(next);
        setManagerOverrideEnabled(false);
      }
    };
    window.addEventListener(LINEN_ROLE_EVENT, handler);
    return () => window.removeEventListener(LINEN_ROLE_EVENT, handler);
  }, []);

  const fetchSnapshot = useCallback(async (showToastMsg = false) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/hos/linen-inventory", {
        cache: "no-store",
      });
      const json = (await res.json()) as {
        success?: boolean;
        data?: LinenInventoryPayload;
        error?: string;
      };
      if (!res.ok || !json.success || !json.data) {
        throw new Error(
          json.error || "Failed to load Lost & Found and Inventory."
        );
      }
      setData(json.data);
      setSelectedLfId((prev) => {
        if (prev && json.data!.lostAndFound.some((i) => i.id === prev)) {
          return prev;
        }
        return json.data!.lostAndFound[0]?.id ?? null;
      });
      setSelectedInvSku((prev) => {
        if (prev && json.data!.inventory.some((i) => i.sku === prev)) {
          return prev;
        }
        return json.data!.inventory[0]?.sku ?? null;
      });
      if (showToastMsg) {
        toast.info("Synced latest Lost & Found and Inventory records.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchSnapshot(false);
  }, [fetchSnapshot]);

  const runPostAction = async (body: Record<string, unknown>) => {
    setMutating(true);
    try {
      const res = await fetch("/api/hos/linen-inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, role: activeRole }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        message?: string;
        error?: string;
        idempotentGuard?: boolean;
        returnedCount?: number;
        data?: { id?: string };
      };
      if (!res.ok || !json.success) {
        toast.error(json.error || "Action failed.");
        return null;
      }
      if (json.idempotentGuard) {
        toast.info(json.message || "Double-deduction prevented.");
      } else if (body.action === "process_laundry_return" && json.returnedCount === 0) {
        toast.info(json.message || "No soiled linens pending return.");
      } else {
        toast.success(json.message || "Updated.");
      }
      await fetchSnapshot(false);
      return json;
    } catch {
      toast.error("Network error while saving changes.");
      return null;
    } finally {
      setMutating(false);
    }
  };

  const runPatchItem = async (
    id: string,
    body: Record<string, unknown>
  ): Promise<boolean> => {
    setMutating(true);
    try {
      const res = await fetch(
        `/api/hos/linen-inventory/${encodeURIComponent(id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...body, role: activeRole }),
        }
      );
      const json = (await res.json()) as {
        success?: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok || !json.success) {
        toast.error(json.error || "Update failed.");
        return false;
      }
      toast.success(json.message || "Updated.");
      await fetchSnapshot(false);
      return true;
    } catch {
      toast.error("Network error while updating item.");
      return false;
    } finally {
      setMutating(false);
    }
  };

  const resetFilters = () => {
    setLfSearch("");
    setLfStatusFilter("All");
    setLfHighValueOnly(false);
    setLfOverdueOnly(false);
    setInvSearch("");
    setInvCategoryFilter("All");
    setInvStatusFilter("All");
    setInvLowParOnly(false);
  };

  const filteredLf = useMemo(() => {
    if (!data) return [];
    const q = lfSearch.toLowerCase().trim();
    return data.lostAndFound.filter((item) => {
      if (lfStatusFilter !== "All" && item.status !== lfStatusFilter) {
        return false;
      }
      if (lfHighValueOnly && !item.highValue) return false;
      if (lfOverdueOnly) {
        const closed = ["Claimed", "Shipped", "Disposed"].includes(item.status);
        if (
          closed ||
          !getRetention(item.foundDate, data.systemDate).isOverdue
        ) {
          return false;
        }
      }
      if (q) {
        const hay =
          `${item.id} ${item.description} ${item.location} ${item.guestName || ""} ${item.storageBin}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data, lfSearch, lfStatusFilter, lfHighValueOnly, lfOverdueOnly]);

  const filteredInv = useMemo(() => {
    if (!data) return [];
    const q = invSearch.toLowerCase().trim();
    return data.inventory.filter((item) => {
      if (invCategoryFilter !== "All" && item.category !== invCategoryFilter) {
        return false;
      }
      if (invStatusFilter !== "All" && item.status !== invStatusFilter) {
        return false;
      }
      if (invLowParOnly && item.cleanStock >= item.parLevel) return false;
      if (q && !`${item.sku} ${item.name}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [data, invSearch, invCategoryFilter, invStatusFilter, invLowParOnly]);

  const selectedLf = useMemo(
    () => data?.lostAndFound.find((i) => i.id === selectedLfId) ?? null,
    [data, selectedLfId]
  );

  const selectedInv = useMemo(
    () => data?.inventory.find((i) => i.sku === selectedInvSku) ?? null,
    [data, selectedInvSku]
  );

  return (
    <div className="max-w-[1440px] w-full mx-auto px-2 sm:px-4 py-2 space-y-5">
      {/* Upper Heading + 5-Button Action Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 no-print">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-100 dark:border-blue-900 text-[#1a68ff] dark:text-blue-400 flex items-center justify-center shrink-0">
              <PackageSearch className="w-4 h-4" />
            </span>
            <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
              {mode === "lostfound"
                ? "Lost & Found"
                : mode === "inventory"
                ? "Housekeeping Inventory"
                : "Lost & Found + Housekeeping Inventory"}
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1">
            {mode === "lostfound"
              ? "Track found guest items with 90-day retention, Vault custody, and identity-verified claim receipts."
              : mode === "inventory"
              ? "Manage amenity consumables, clean vs. soiled linen par levels, room turnovers, and laundry returns."
              : "Track found guest items with 90-day retention & Vault custody, and manage amenity consumables and clean vs. soiled linen par levels."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={loading}
            onClick={() => void fetchSnapshot(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-card text-foreground border border-border hover:bg-muted transition shadow-2xs"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 text-muted-foreground ${
                loading ? "animate-spin" : ""
              }`}
            />
            <span>Refresh</span>
          </button>
          {mode === "lostfound" ? (
            <Link
              href="/hos/housekeeping-inventory"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-card text-foreground border border-border hover:bg-muted transition shadow-2xs"
            >
              <BedDouble className="w-3.5 h-3.5 text-muted-foreground" />
              <span>Housekeeping Inventory</span>
            </Link>
          ) : null}
          {mode === "inventory" ? (
            <>
              <Link
                href="/hos/procurement-requisitions"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-card text-foreground border border-border hover:bg-muted transition shadow-2xs"
                title="Create a Purchase Requisition when stock falls below Par Level"
              >
                <span>Request Restock (PR)</span>
              </Link>
              <Link
                href="/hos/laundry-dispatch"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-card text-foreground border border-border hover:bg-muted transition shadow-2xs"
              >
                <Shirt className="w-3.5 h-3.5 text-muted-foreground" />
                <span>Laundry Dispatch</span>
              </Link>
              <Link
                href="/hos/lost-found"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-card text-foreground border border-border hover:bg-muted transition shadow-2xs"
              >
                <PackageSearch className="w-3.5 h-3.5 text-muted-foreground" />
                <span>Lost &amp; Found</span>
              </Link>
            </>
          ) : null}
          {mode !== "lostfound" ? (
            <>
              <button
                type="button"
                onClick={() => setTurnoverOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-card text-foreground border border-border hover:bg-muted transition shadow-2xs"
              >
                <BedDouble className="w-3.5 h-3.5 text-muted-foreground" />
                <span>Room Turnover Sync</span>
              </button>
              <button
                type="button"
                onClick={() => setLaundryOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-card text-foreground border border-border hover:bg-muted transition shadow-2xs"
              >
                <Shirt className="w-3.5 h-3.5 text-muted-foreground" />
                <span>Laundry Return</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!canAuditStock(activeRole)) {
                    toast.error(
                      "Stock Audit requires Housekeeping Supervisor or Manager / QA role."
                    );
                    return;
                  }
                  setStockAuditSku(selectedInvSku);
                  setStockAuditOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-card text-foreground border border-border hover:bg-muted transition shadow-2xs"
              >
                <ClipboardCheck className="w-3.5 h-3.5 text-muted-foreground" />
                <span>Stock Audit</span>
              </button>
            </>
          ) : null}
          {mode !== "inventory" ? (
            <button
              type="button"
              onClick={() => setLogModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#1a68ff] text-white hover:bg-[#1557d6] transition shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Log Found Item</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Error State */}
      {error ? (
        <div className="flex items-center justify-between gap-4 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-xs text-rose-800 dark:text-rose-200 no-print">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void fetchSnapshot(false)}
            className="px-3 py-1.5 rounded-lg bg-card border border-border font-semibold hover:bg-muted"
          >
            Retry
          </button>
        </div>
      ) : null}

      {/* KPI Row & Alerts Banner */}
      {data ? (
        <KpiAndAlerts
          lostAndFound={data.lostAndFound}
          inventory={data.inventory}
          systemDate={data.systemDate}
          mode={mode}
        />
      ) : null}

      {/* Main Workspace */}
      <section className="bg-card text-card-foreground border border-border rounded-xl shadow-2xs overflow-hidden no-print">
        <div className="px-5 pt-3 border-b border-border flex flex-wrap items-center justify-between gap-4">
          <nav className="flex space-x-6 overflow-x-auto" aria-label="Workspace Tabs">
            {mode !== "inventory" ? (
              <button
                type="button"
                onClick={() => setActiveTab("lostfound")}
                className={`pb-3 border-b-2 text-xs flex items-center gap-2 whitespace-nowrap shrink-0 transition ${
                  activeTab === "lostfound"
                    ? "border-[#1a68ff] font-semibold text-[#1a68ff] dark:text-blue-400"
                    : "border-transparent font-medium text-muted-foreground hover:text-foreground"
                }`}
              >
                <span>Lost &amp; Found Registry</span>
                <span className="bg-muted text-muted-foreground text-[11px] px-2 py-0.5 rounded-full font-semibold tabular-nums whitespace-nowrap shrink-0">
                  {data?.lostAndFound.length ?? 0}
                </span>
              </button>
            ) : null}
            {mode !== "lostfound" ? (
              <button
                type="button"
                onClick={() => setActiveTab("inventory")}
                className={`pb-3 border-b-2 text-xs flex items-center gap-2 whitespace-nowrap shrink-0 transition ${
                  activeTab === "inventory"
                    ? "border-[#1a68ff] font-semibold text-[#1a68ff] dark:text-blue-400"
                    : "border-transparent font-medium text-muted-foreground hover:text-foreground"
                }`}
              >
                <span>Amenity &amp; Linen Stock</span>
                <span className="bg-muted text-muted-foreground text-[11px] px-2 py-0.5 rounded-full font-semibold tabular-nums whitespace-nowrap shrink-0">
                  {data?.inventory.length ?? 0}
                </span>
              </button>
            ) : null}
          </nav>
          {activeTab === "lostfound" ? (
            <span className="text-[11px] text-muted-foreground pb-3 hidden sm:inline whitespace-nowrap">
              Click any item row to pop open Custody Details &amp; Audit Log
            </span>
          ) : null}
        </div>

        <div className="p-5 space-y-4">
          {/* Filters */}
          {activeTab === "lostfound" ? (
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={lfSearch}
                  onChange={(e) => setLfSearch(e.target.value)}
                  placeholder="Search ID, description, room, or guest..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-background border border-border rounded-lg text-foreground focus:outline-none focus:border-[#1a68ff]"
                />
              </div>
              <select
                value={lfStatusFilter}
                onChange={(e) => setLfStatusFilter(e.target.value)}
                className="px-3 py-1.5 text-xs bg-background border border-border rounded-lg text-foreground focus:outline-none focus:border-[#1a68ff] dark:[&>option]:bg-card dark:[&>option]:text-foreground"
              >
                <option value="All">Status: All</option>
                <option value="Logged / Stored">Logged / Stored</option>
                <option value="Guest Notified">Guest Notified</option>
                <option value="Claimed">Claimed</option>
                <option value="Shipped">Shipped</option>
                <option value="Disposed">Disposed</option>
              </select>
              <label className="inline-flex items-center gap-1.5 text-xs text-foreground bg-muted/50 border border-border px-3 py-1.5 rounded-lg cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={lfHighValueOnly}
                  onChange={(e) => setLfHighValueOnly(e.target.checked)}
                  className="rounded text-[#1a68ff]"
                />
                <span>High-Value Only</span>
              </label>
              <label className="inline-flex items-center gap-1.5 text-xs text-foreground bg-muted/50 border border-border px-3 py-1.5 rounded-lg cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={lfOverdueOnly}
                  onChange={(e) => setLfOverdueOnly(e.target.checked)}
                  className="rounded text-rose-600"
                />
                <span>Overdue Retention</span>
              </label>
              <button
                type="button"
                onClick={resetFilters}
                className="text-xs font-medium text-[#1a68ff] dark:text-blue-400 hover:underline px-2"
              >
                Reset
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={invSearch}
                  onChange={(e) => setInvSearch(e.target.value)}
                  placeholder="Search SKU or item name..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-background border border-border rounded-lg text-foreground focus:outline-none focus:border-[#1a68ff]"
                />
              </div>
              <select
                value={invCategoryFilter}
                onChange={(e) => setInvCategoryFilter(e.target.value)}
                className="px-3 py-1.5 text-xs bg-background border border-border rounded-lg text-foreground focus:outline-none focus:border-[#1a68ff] dark:[&>option]:bg-card dark:[&>option]:text-foreground"
              >
                <option value="All">Category: All</option>
                <option value="Consumables">Consumables</option>
                <option value="Linens">Linens</option>
              </select>
              <select
                value={invStatusFilter}
                onChange={(e) => setInvStatusFilter(e.target.value)}
                className="px-3 py-1.5 text-xs bg-background border border-border rounded-lg text-foreground focus:outline-none focus:border-[#1a68ff] dark:[&>option]:bg-card dark:[&>option]:text-foreground"
              >
                <option value="All">Status: All</option>
                <option value="In Stock">In Stock</option>
                <option value="Low Par Alert">Low Par Alert</option>
                <option value="Reorder Requested">Reorder Requested</option>
                <option value="Replenished">Replenished</option>
              </select>
              <label className="inline-flex items-center gap-1.5 text-xs text-foreground bg-muted/50 border border-border px-3 py-1.5 rounded-lg cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={invLowParOnly}
                  onChange={(e) => setInvLowParOnly(e.target.checked)}
                  className="rounded text-amber-600"
                />
                <span>Low Par Only</span>
              </label>
              <button
                type="button"
                onClick={resetFilters}
                className="text-xs font-medium text-[#1a68ff] dark:text-blue-400 hover:underline px-2"
              >
                Reset
              </button>
            </div>
          )}

          {/* Workspace (Full-width for Lost & Found pop-out modal, 8/4 Split for Inventory) */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            <div
              className={`${
                activeTab === "lostfound" ? "xl:col-span-12" : "xl:col-span-8"
              } border border-border rounded-xl overflow-hidden bg-card`}
            >
              {loading && !data ? (
                <div className="p-12 text-center space-y-2">
                  <div className="inline-block w-6 h-6 border-2 border-[#1a68ff] border-t-transparent rounded-full animate-spin" />
                  <p className="text-xs font-medium text-muted-foreground">
                    Loading Lost &amp; Found and Housekeeping Inventory...
                  </p>
                </div>
              ) : activeTab === "lostfound" ? (
                <div className="overflow-x-auto">
                  {filteredLf.length === 0 ? (
                    <div className="p-10 text-center space-y-2">
                      <p className="text-xs font-medium text-muted-foreground">
                        No Lost &amp; Found items match your current filters.
                      </p>
                      <button
                        type="button"
                        onClick={resetFilters}
                        className="px-3 py-1.5 text-xs font-medium text-[#1a68ff] dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 rounded-lg hover:bg-blue-100"
                      >
                        Clear Filters
                      </button>
                    </div>
                  ) : (
                    <table className="w-full min-w-[740px] text-left border-collapse">
                      <thead>
                        <tr className="bg-muted/60 border-b border-border text-xs font-semibold text-muted-foreground whitespace-nowrap">
                          <th className="py-3 px-4">Item / ID</th>
                          <th className="py-3 px-4">Location &amp; Guest</th>
                          <th className="py-3 px-4">Storage / Vault</th>
                          <th className="py-3 px-4">Retention</th>
                          <th className="py-3 px-4 text-left">Status</th>
                          <th className="py-3 px-4 text-right">Details</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border text-xs">
                        {filteredLf.map((item) => {
                          const isSelected = item.id === selectedLfId;
                          const ret = getRetention(
                            item.foundDate,
                            data?.systemDate
                          );
                          const isClosed = [
                            "Claimed",
                            "Shipped",
                            "Disposed",
                          ].includes(item.status);
                          return (
                            <tr
                              key={item.id}
                              onClick={() => {
                                setSelectedLfId(item.id);
                                setManagerOverrideEnabled(false);
                                setLfModalOpen(true);
                              }}
                              className={`cursor-pointer transition ${
                                isSelected
                                  ? "bg-blue-50/60 dark:bg-blue-950/30"
                                  : "hover:bg-muted/40"
                              }`}
                            >
                              <td className="py-3 px-4 align-top">
                                <div className="font-semibold text-foreground">
                                  {item.description}
                                </div>
                                <div className="font-mono text-[11px] text-muted-foreground mt-0.5 whitespace-nowrap">
                                  {item.id} • Found{" "}
                                  {/^\d{4}-\d{2}-\d{2}/.test(item.foundDate)
                                    ? new Date(
                                        `${item.foundDate.slice(0, 10)}T00:00:00Z`
                                      ).toLocaleDateString("en-US", {
                                        month: "short",
                                        day: "numeric",
                                        year: "numeric",
                                        timeZone: "UTC",
                                      })
                                    : item.foundDate}
                                </div>
                              </td>
                              <td className="py-3 px-4 align-top">
                                <div className="font-medium text-foreground">
                                  {item.location}
                                </div>
                                <div className="text-[11px] text-muted-foreground mt-0.5">
                                  {item.guestName
                                    ? `${item.guestName} (${item.guestId})`
                                    : "Public Area (No Guest Link)"}
                                </div>
                              </td>
                              <td className="py-3 px-4 align-top">
                                <div className="font-medium text-foreground">
                                  {item.storageBin}
                                </div>
                                {item.highValue ? (
                                  <span
                                    className={`inline-block mt-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded whitespace-nowrap ${
                                      item.vaultVerified
                                        ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                        : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                                    }`}
                                  >
                                    {item.vaultVerified
                                      ? "Vault Verified"
                                      : "Needs Vault Verify"}
                                  </span>
                                ) : (
                                  <span className="text-[11px] text-muted-foreground">
                                    Standard
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-4 text-left align-top whitespace-nowrap">
                                {isClosed ? (
                                  <span className="text-muted-foreground">
                                    —
                                  </span>
                                ) : (
                                  <>
                                    <span
                                      className={`font-medium tabular-nums ${
                                        ret.isOverdue
                                          ? "text-rose-600 dark:text-rose-400 font-semibold"
                                          : "text-muted-foreground"
                                      }`}
                                    >
                                      {ret.daysHeld}d / 90d
                                    </span>
                                    {ret.isOverdue ? (
                                      <div className="text-[10px] text-rose-600 dark:text-rose-400 font-semibold">
                                        Overdue
                                      </div>
                                    ) : null}
                                  </>
                                )}
                              </td>
                              <td className="py-3 px-4 text-left align-top whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap shrink-0 ${getStatusBadgeClasses(
                                    item.status
                                  )}`}
                                >
                                  {item.status}
                                </span>
                              </td>
                              <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedLfId(item.id);
                                    setManagerOverrideEnabled(false);
                                    setLfModalOpen(true);
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border bg-card text-[11px] font-semibold text-foreground hover:border-blue-400 hover:text-blue-600 dark:hover:text-blue-400 transition cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  View
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  {filteredInv.length === 0 ? (
                    <div className="p-10 text-center space-y-2">
                      <p className="text-xs font-medium text-muted-foreground">
                        No inventory items match your current filters.
                      </p>
                      <button
                        type="button"
                        onClick={resetFilters}
                        className="px-3 py-1.5 text-xs font-medium text-[#1a68ff] dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 rounded-lg hover:bg-blue-100"
                      >
                        Clear Filters
                      </button>
                    </div>
                  ) : (
                    <table className="w-full min-w-[700px] text-left border-collapse">
                      <thead>
                        <tr className="bg-muted/60 border-b border-border text-xs font-semibold text-muted-foreground whitespace-nowrap">
                          <th className="py-3 px-4">SKU / Item</th>
                          <th className="py-3 px-4">Category</th>
                          <th className="py-3 px-4 text-right">
                            Clean / In-Stock
                          </th>
                          <th className="py-3 px-4 text-right">Soiled</th>
                          <th
                            title="Minimum clean stock threshold before an automatic reorder alert is triggered"
                            className="py-3 px-4 text-right cursor-help underline decoration-dotted decoration-muted-foreground/60 underline-offset-2"
                          >
                            Par Level
                          </th>
                          <th className="py-3 px-4 text-left">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border text-xs">
                        {filteredInv.map((item) => {
                          const isSelected = item.sku === selectedInvSku;
                          return (
                            <tr
                              key={item.sku}
                              onClick={() => setSelectedInvSku(item.sku)}
                              className={`cursor-pointer transition ${
                                isSelected
                                  ? "bg-blue-50/60 dark:bg-blue-950/30"
                                  : "hover:bg-muted/40"
                              }`}
                            >
                              <td className="py-3 px-4">
                                <div className="font-semibold text-foreground">
                                  {item.name}
                                </div>
                                <div className="font-mono text-[11px] text-muted-foreground">
                                  {item.sku}
                                </div>
                              </td>
                              <td className="py-3 px-4 text-muted-foreground whitespace-nowrap">
                                {item.category}
                              </td>
                              <td
                                className={`py-3 px-4 text-right font-semibold tabular-nums whitespace-nowrap ${
                                  item.cleanStock < item.parLevel
                                    ? "text-amber-700 dark:text-amber-400"
                                    : "text-foreground"
                                }`}
                              >
                                {item.cleanStock}
                              </td>
                              <td className="py-3 px-4 text-right font-medium text-muted-foreground tabular-nums whitespace-nowrap">
                                {item.category === "Linens"
                                  ? item.soiledStock
                                  : "—"}
                              </td>
                              <td className="py-3 px-4 text-right font-medium text-muted-foreground tabular-nums whitespace-nowrap">
                                {item.parLevel}
                              </td>
                              <td className="py-3 px-4 text-left whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap shrink-0 ${getStatusBadgeClasses(
                                    item.status
                                  )}`}
                                >
                                  {item.status}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              )}
            </div>

            <DetailInspector
              activeTab={activeTab}
              activeRole={activeRole}
              systemDate={data?.systemDate || "2026-12-01"}
              selectedLf={selectedLf}
              selectedInv={selectedInv}
              lfModalOpen={lfModalOpen}
              onCloseLfModal={() => setLfModalOpen(false)}
              managerOverrideEnabled={managerOverrideEnabled}
              mutating={mutating}
              onToggleManagerOverride={setManagerOverrideEnabled}
              onVerifyVault={(id) => void runPatchItem(id, { action: "verify_vault" })}
              onMarkNotified={(id) =>
                void runPatchItem(id, { action: "notify_guest" })
              }
              onOpenClaim={(id) => {
                const found =
                  data?.lostAndFound.find((i) => i.id === id) || null;
                setClaimItem(found);
              }}
              onMarkShipped={(id) => void runPatchItem(id, { action: "ship" })}
              onDisposeItem={(id) =>
                void runPatchItem(id, {
                  action: "dispose",
                  managerOverride: managerOverrideEnabled,
                })
              }
              onOpenReceipt={(id) => {
                const found =
                  data?.lostAndFound.find((i) => i.id === id) || null;
                setReceiptItem(found);
              }}
              onOpenStockAudit={(sku) => {
                if (!canAuditStock(activeRole)) {
                  toast.error(
                    "Stock Audit requires Housekeeping Supervisor or Manager / QA role."
                  );
                  return;
                }
                setStockAuditSku(sku);
                setStockAuditOpen(true);
              }}
              onTriggerReorder={(sku) =>
                void runPostAction({ action: "trigger_reorder", sku })
              }
              onReceiveRestock={(sku) =>
                void runPostAction({ action: "receive_restock", sku })
              }
            />
          </div>
        </div>
      </section>

      {/* Modals */}
      <LogFoundItemModal
        open={logModalOpen}
        systemDate={data?.systemDate || "2026-12-01"}
        guests={data?.guests || []}
        staffList={data?.staffList || []}
        submitting={mutating}
        onClose={() => setLogModalOpen(false)}
        onSubmit={async (payload) => {
          const res = await runPostAction({
            action: "log_found_item",
            ...payload,
          });
          if (res?.data?.id) {
            setActiveTab("lostfound");
            setSelectedLfId(res.data.id);
            setLogModalOpen(false);
          }
        }}
      />

      <ClaimModal
        item={claimItem}
        submitting={mutating}
        onClose={() => setClaimItem(null)}
        onConfirm={async (id, claimantName, claimantGovId, notes) => {
          const ok = await runPatchItem(id, {
            action: "claim",
            claimantName,
            claimantGovId,
            notes,
          });
          if (ok) setClaimItem(null);
        }}
      />

      <ReceiptModal
        item={receiptItem}
        onClose={() => setReceiptItem(null)}
      />

      <StockAuditModal
        key={stockAuditSku || "audit"}
        open={stockAuditOpen}
        inventory={data?.inventory || []}
        initialSku={stockAuditSku}
        submitting={mutating}
        onClose={() => setStockAuditOpen(false)}
        onSave={async (sku, cleanStock, soiledStock, reason) => {
          const res = await runPostAction({
            action: "stock_audit",
            sku,
            cleanStock,
            soiledStock,
            reason,
          });
          if (res) setStockAuditOpen(false);
        }}
      />

      <TurnoverSyncModal
        open={turnoverOpen}
        tasks={data?.turnoverTasks || []}
        submitting={mutating}
        onClose={() => setTurnoverOpen(false)}
        onComplete={(taskId) =>
          void runPostAction({ action: "complete_turnover", taskId })
        }
        onReopenQa={(taskId) =>
          void runPostAction({ action: "reopen_turnover_qa", taskId })
        }
      />

      <LaundryReturnModal
        open={laundryOpen}
        inventory={data?.inventory || []}
        submitting={mutating}
        onClose={() => setLaundryOpen(false)}
        onProcess={async () => {
          const res = await runPostAction({
            action: "process_laundry_return",
          });
          if (res) setLaundryOpen(false);
        }}
      />
    </div>
  );
}

export function LostFoundModule() {
  return <LinenInventoryModule mode="lostfound" />;
}

export function HousekeepingInventoryModule() {
  return <LinenInventoryModule mode="inventory" />;
}
