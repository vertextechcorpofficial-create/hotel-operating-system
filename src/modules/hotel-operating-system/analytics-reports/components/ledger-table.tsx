"use client";

import { useMemo, useState } from "react";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Clock,
  CreditCard,
  Search,
  SlidersHorizontal,
  Smartphone,
  Wallet,
} from "lucide-react";
import type { ReconciliationLedgerRow } from "../types";

interface LedgerTableProps {
  rows: ReconciliationLedgerRow[];
  loading: boolean;
}

function formatCurrency(val: number): string {
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
    minimumFractionDigits: 2,
  }).format(val);
}

export function LedgerTable({ rows, loading }: LedgerTableProps) {
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [methodFilter, setMethodFilter] = useState("all");
  const [pageSize, setPageSize] = useState(10);
  const [pageIndex, setPageIndex] = useState(0);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (categoryFilter !== "all" && row.category !== categoryFilter) return false;
      if (methodFilter !== "all" && row.paymentMethod !== methodFilter) return false;
      if (!q) return true;
      return (
        row.roomNumber.toLowerCase().includes(q) ||
        row.guestName.toLowerCase().includes(q) ||
        row.folioId.toLowerCase().includes(q) ||
        row.chargeTitle.toLowerCase().includes(q)
      );
    });
  }, [rows, search, categoryFilter, methodFilter]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePageIndex = Math.min(pageIndex, pageCount - 1);
  const pagedRows = useMemo(() => {
    const start = safePageIndex * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, safePageIndex, pageSize]);

  return (
    <div className="space-y-3">
      {/* Section Banner Bar */}
      <div className="bg-card rounded-xl border border-border px-4 py-3 flex flex-wrap items-center justify-between gap-2 shadow-sm">
        <div className="flex items-center gap-2 text-xs font-bold text-foreground">
          <Clock className="w-4 h-4 text-[#2563EB] dark:text-blue-400" />
          <span>Night Audit Folio &amp; Payment Reconciliation Ledger</span>
        </div>
        <span className="text-[11px] text-muted-foreground">
          Showing verified folio charges and settled payments
        </span>
      </div>

      {/* Search & Category Filters Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPageIndex(0);
            }}
            placeholder="Search room #, guest, or folio ID..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-background dark:bg-card border border-border rounded-lg focus:outline-none focus:border-blue-500 text-foreground placeholder:text-muted-foreground"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPageIndex(0);
            }}
            className="px-3 py-2 text-xs bg-background dark:bg-card border border-border rounded-lg text-foreground focus:outline-none focus:border-blue-500 dark:[&>option]:bg-card dark:[&>option]:text-foreground"
          >
            <option value="all">All Charge Categories</option>
            <option value="Room Charge">Room Charges Only</option>
            <option value="Incidental / Service">Incidental / Service Charges</option>
          </select>

          <select
            value={methodFilter}
            onChange={(e) => {
              setMethodFilter(e.target.value);
              setPageIndex(0);
            }}
            className="px-3 py-2 text-xs bg-background dark:bg-card border border-border rounded-lg text-foreground focus:outline-none focus:border-blue-500 dark:[&>option]:bg-card dark:[&>option]:text-foreground"
          >
            <option value="all">All Payment Methods</option>
            <option value="PayMongo">PayMongo</option>
            <option value="Card">POS Card</option>
            <option value="Cash">Cash</option>
          </select>

          <button
            type="button"
            onClick={() => {
              setCategoryFilter("all");
              setMethodFilter("all");
              setSearch("");
              setPageIndex(0);
            }}
            className="px-3 py-2 text-xs bg-card border border-border rounded-lg text-foreground hover:bg-muted flex items-center gap-1.5 font-medium"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-muted-foreground" />
            Reset View
          </button>
        </div>
      </div>

      {/* Clean Ledger Data Table */}
      <div className="bg-card rounded-xl border border-border overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-border text-[11px] font-bold text-muted-foreground bg-muted/40">
                <th className="py-3.5 px-4">Room #</th>
                <th className="py-3.5 px-4">Folio Charge &amp; Guest</th>
                <th className="py-3.5 px-4">Charge Category</th>
                <th className="py-3.5 px-4">Payment Method</th>
                <th className="py-3.5 px-4">Audit Status</th>
                <th className="py-3.5 px-4 text-right">Billed Amount</th>
                <th className="py-3.5 px-4 text-right">Settled Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-xs">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-muted-foreground">
                    Loading folio reconciliation records...
                  </td>
                </tr>
              ) : pagedRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-muted-foreground">
                    No folio transactions match your active filter criteria.
                  </td>
                </tr>
              ) : (
                pagedRows.map((row) => (
                  <tr key={row.id} className="hover:bg-muted/40 transition-colors">
                    <td className="py-3.5 px-4 font-bold text-foreground whitespace-nowrap">
                      Room {row.roomNumber}
                      <div className="text-[10px] font-normal text-muted-foreground">{row.folioId}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-foreground">{row.chargeTitle}</div>
                      <div className="text-[11px] text-muted-foreground">
                        Guest: {row.guestName} • {row.timeLabel}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={`px-2.5 py-0.5 rounded-full whitespace-nowrap text-[11px] font-semibold ${row.category === "Room Charge"
                          ? "bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300"
                          : "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                          }`}
                      >
                        {row.category}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 text-foreground font-medium">
                        {row.paymentMethod === "PayMongo" && (
                          <Smartphone className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                        )}
                        {row.paymentMethod === "Card" && (
                          <CreditCard className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        )}
                        {row.paymentMethod === "Cash" && (
                          <Wallet className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                        )}
                        {row.paymentMethod}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 font-semibold ${row.auditStatus === "Settled"
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-amber-600 dark:text-amber-400"
                          }`}
                      >
                        {row.auditStatus === "Settled" ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <Clock className="w-3.5 h-3.5" />
                        )}
                        {row.auditStatus}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right font-semibold text-muted-foreground whitespace-nowrap tabular-nums">
                      {formatCurrency(row.amount)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-bold text-foreground whitespace-nowrap tabular-nums">
                      {formatCurrency(row.settledAmount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Table Pagination Footer */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 text-xs text-muted-foreground">
        <div>
          Showing {filtered.length === 0 ? 0 : safePageIndex * pageSize + 1} to{" "}
          {Math.min((safePageIndex + 1) * pageSize, filtered.length)} of {filtered.length} entries
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <span>Rows per page</span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPageIndex(0);
              }}
              className="px-2 py-1 bg-background dark:bg-card border border-border rounded-md text-foreground font-medium dark:[&>option]:bg-card dark:[&>option]:text-foreground"
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
            </select>
          </div>

          <span className="font-medium text-foreground">
            Page {safePageIndex + 1} of {pageCount}
          </span>

          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={safePageIndex === 0}
              onClick={() => setPageIndex(0)}
              className="p-1.5 rounded-md border border-border bg-card text-foreground disabled:text-muted-foreground disabled:opacity-50"
            >
              <ChevronsLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={safePageIndex === 0}
              onClick={() => setPageIndex((p) => Math.max(0, p - 1))}
              className="p-1.5 rounded-md border border-border bg-card text-foreground disabled:text-muted-foreground disabled:opacity-50"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={safePageIndex >= pageCount - 1}
              onClick={() => setPageIndex((p) => Math.min(pageCount - 1, p + 1))}
              className="p-1.5 rounded-md border border-border bg-card text-foreground disabled:text-muted-foreground disabled:opacity-50"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={safePageIndex >= pageCount - 1}
              onClick={() => setPageIndex(pageCount - 1)}
              className="p-1.5 rounded-md border border-border bg-card text-foreground disabled:text-muted-foreground disabled:opacity-50"
            >
              <ChevronsRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
