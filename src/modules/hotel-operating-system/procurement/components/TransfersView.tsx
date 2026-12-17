"use client";

import { useMemo, useState } from "react";
import {
  ArrowRightLeft,
  Boxes,
  Building,
  PackageMinus,
  Plus,
  X,
} from "lucide-react";
import type { StockTransferRecord, StoreroomStockItem } from "../types";
import { formatPhp } from "../lib/procurement-engine";

interface TransfersViewProps {
  storeroomStock: StoreroomStockItem[];
  stockTransfers: StockTransferRecord[];
  onIssueTransfer: (payload: {
    stockId: number;
    destination: string;
    qtyIssued: number;
  }) => Promise<boolean>;
}

export function TransfersView({
  storeroomStock,
  stockTransfers,
  onIssueTransfer,
}: TransfersViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [selectedStockId, setSelectedStockId] = useState<number>(
    storeroomStock[0]?.id ?? 0
  );
  const [destination, setDestination] = useState("Housekeeping Floor 3");
  const [qtyIssued, setQtyIssued] = useState<number | "">(10);

  const selectedItem = useMemo(
    () => storeroomStock.find((s) => s.id === selectedStockId) ?? storeroomStock[0],
    [storeroomStock, selectedStockId]
  );

  const totalInventoryValue = useMemo(
    () =>
      storeroomStock.reduce(
        (acc, item) => acc + item.unitsOnHand * item.unitCost,
        0
      ),
    [storeroomStock]
  );

  const totalUnitsOnHand = useMemo(
    () => storeroomStock.reduce((acc, item) => acc + item.unitsOnHand, 0),
    [storeroomStock]
  );

  const departmentSpend = useMemo(() => {
    const map = new Map<string, number>();
    const costBySku = new Map(storeroomStock.map((s) => [s.sku, s.unitCost]));
    for (const tr of stockTransfers) {
      const unitCost = costBySku.get(tr.sku) ?? 0;
      const prev = map.get(tr.targetModule) ?? 0;
      map.set(tr.targetModule, prev + tr.qtyIssued * unitCost);
    }
    for (const item of storeroomStock) {
      if (!map.has(item.targetModule)) {
        map.set(item.targetModule, item.unitsOnHand * item.unitCost * 0.25);
      }
    }
    const entries = Array.from(map.entries()).map(([department, amount]) => ({
      department,
      amount: Math.round(amount),
    }));
    const maxAmount = Math.max(1, ...entries.map((e) => e.amount));
    return entries
      .sort((a, b) => b.amount - a.amount)
      .map((e) => ({
        ...e,
        pct: Math.round((e.amount / maxAmount) * 100),
      }));
  }, [storeroomStock, stockTransfers]);

  function openModalForStock(stockId?: number) {
    const targetId = stockId ?? storeroomStock[0]?.id ?? 0;
    setSelectedStockId(targetId);
    const found = storeroomStock.find((s) => s.id === targetId);
    if (found) {
      setDestination(`${found.targetModule} Sub-Store`);
      setQtyIssued(Math.min(10, Math.max(1, found.unitsOnHand)));
    }
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const qtyNum = typeof qtyIssued === "number" ? qtyIssued : 0;
    if (!selectedItem || qtyNum < 1 || !destination.trim()) return;
    setSubmitting(true);
    const ok = await onIssueTransfer({
      stockId: selectedItem.id,
      destination: destination.trim(),
      qtyIssued: qtyNum,
    });
    setSubmitting(false);
    if (ok) {
      setModalOpen(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-card border border-border rounded-xl p-4 shadow-xs">
          <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Central Storeroom Valuation
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-foreground tabular-nums">
              {formatPhp(totalInventoryValue)}
            </span>
            <span className="text-xs text-muted-foreground">
              {storeroomStock.length} Active SKUs
            </span>
          </div>
        </div>

        <div className="bg-card border border-border rounded-xl p-4 shadow-xs">
          <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Total Units On Hand
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-foreground tabular-nums">
              {totalUnitsOnHand.toLocaleString()}
            </span>
            <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
              Ready for Issue
            </span>
          </div>
        </div>

        <div className="bg-card border border-border rounded-xl p-4 shadow-xs">
          <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Completed Transfers
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-foreground tabular-nums">
              {stockTransfers.length}
            </span>
            <button
              type="button"
              onClick={() => openModalForStock()}
              disabled={storeroomStock.length === 0}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Issue Stock
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-8 bg-card border border-border rounded-xl overflow-hidden shadow-xs">
          <div className="px-5 py-4 border-b border-border flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Boxes className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <div>
                <h2 className="text-sm font-semibold text-foreground">
                  Central Storeroom Balances
                </h2>
                <p className="text-xs text-muted-foreground">
                  Live unit balances updated automatically from Goods Receiving
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => openModalForStock()}
              disabled={storeroomStock.length === 0}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-medium transition-colors cursor-pointer"
            >
              <PackageMinus className="w-3.5 h-3.5" />
              New Issue Transfer
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <th className="py-2.5 px-4">SKU &amp; Item</th>
                  <th className="py-2.5 px-4">Target Department</th>
                  <th className="py-2.5 px-4 text-right">Units On Hand</th>
                  <th className="py-2.5 px-4 text-right">Unit Value</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-sm">
                {storeroomStock.map((item) => (
                  <tr key={item.id} className="hover:bg-muted/30">
                    <td className="py-3 px-4">
                      <div className="font-medium text-foreground">
                        {item.itemName}
                      </div>
                      <div className="text-xs font-mono text-muted-foreground">
                        {item.sku}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-muted-foreground">
                      {item.targetModule}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold tabular-nums text-foreground">
                      {item.unitsOnHand.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right text-xs tabular-nums text-muted-foreground">
                      {formatPhp(item.unitCost)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        disabled={item.unitsOnHand <= 0}
                        onClick={() => openModalForStock(item.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-border text-xs font-medium text-foreground hover:bg-muted disabled:opacity-40 cursor-pointer"
                      >
                        <ArrowRightLeft className="w-3 h-3" />
                        Issue
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="xl:col-span-4 bg-card border border-border rounded-xl p-5 shadow-xs space-y-4">
          <div className="flex items-center gap-2">
            <Building className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Department Spend Attribution
              </h2>
              <p className="text-xs text-muted-foreground">
                Value allocated by receiving cost center
              </p>
            </div>
          </div>

          <div className="space-y-3 pt-1">
            {departmentSpend.map((entry) => (
              <div key={entry.department} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-foreground">
                    {entry.department}
                  </span>
                  <span className="font-semibold tabular-nums text-muted-foreground">
                    {formatPhp(entry.amount)}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-muted overflow-hidden">
                  <div
                    className="h-full rounded-full bg-blue-600 dark:bg-blue-500"
                    style={{ width: `${entry.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="bg-card border border-border rounded-xl overflow-hidden shadow-xs">
        <div className="px-5 py-4 border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ArrowRightLeft className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <h2 className="text-sm font-semibold text-foreground">
              Stock Issue Transfer Log
            </h2>
          </div>
          <span className="text-xs text-muted-foreground">
            {stockTransfers.length} transfers recorded
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                <th className="py-2.5 px-4">Transfer Code</th>
                <th className="py-2.5 px-4">Item &amp; SKU</th>
                <th className="py-2.5 px-4">Destination</th>
                <th className="py-2.5 px-4 text-right">Qty Issued</th>
                <th className="py-2.5 px-4">Issued By</th>
                <th className="py-2.5 px-4 text-right">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-sm">
              {stockTransfers.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-8 text-center text-xs text-muted-foreground"
                  >
                    No stock transfers issued yet.
                  </td>
                </tr>
              ) : (
                stockTransfers.map((tr) => (
                  <tr key={tr.id} className="hover:bg-muted/30">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-foreground">
                      {tr.code}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-foreground">
                        {tr.itemName}
                      </div>
                      <div className="text-xs font-mono text-muted-foreground">
                        {tr.sku}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-foreground">
                      <div>{tr.destination}</div>
                      <div className="text-muted-foreground">
                        {tr.targetModule}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-semibold tabular-nums text-foreground">
                      -{tr.qtyIssued}
                    </td>
                    <td className="py-3 px-4 text-xs text-muted-foreground">
                      {tr.issuedBy}
                    </td>
                    <td className="py-3 px-4 text-right text-xs text-muted-foreground tabular-nums">
                      {tr.issuedAt}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && selectedItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="bg-card border border-border rounded-xl shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-200 ease-out">
            <div className="px-5 py-4 border-b border-border flex items-center justify-between">
              <div className="flex items-center gap-2">
                <PackageMinus className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <h3 className="text-sm font-semibold text-foreground">
                  Issue Stock from Central Storeroom
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-muted-foreground hover:text-foreground p-1 rounded-md cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-foreground mb-1">
                  Storeroom Item
                </label>
                <select
                  value={selectedItem.id}
                  onChange={(e) => {
                    const nextId = Number(e.target.value);
                    setSelectedStockId(nextId);
                    const nextItem = storeroomStock.find((s) => s.id === nextId);
                    if (nextItem) {
                      setDestination(`${nextItem.targetModule} Sub-Store`);
                    }
                  }}
                  className="w-full h-9 px-3 rounded-lg border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                >
                  {storeroomStock.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.itemName} ({item.unitsOnHand} units)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-foreground mb-1">
                  Destination Sub-Store / Floor
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  placeholder="e.g. Housekeeping Floor 3"
                  className="w-full h-9 px-3 rounded-lg border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-foreground">
                    Quantity to Issue (Units)
                  </label>
                  <span className="text-[11px] text-muted-foreground">
                    Available: {selectedItem.unitsOnHand}
                  </span>
                </div>
                <input
                  type="number"
                  required
                  min={1}
                  max={Math.max(1, selectedItem.unitsOnHand)}
                  value={qtyIssued}
                  onChange={(e) => {
                    const raw = e.target.value.replace(/\D/g, "").slice(0, 5);
                    setQtyIssued(
                      raw === ""
                        ? ""
                        : Math.min(Math.max(1, selectedItem.unitsOnHand), Number(raw))
                    );
                  }}
                  onBlur={() => {
                    if (qtyIssued === "" || qtyIssued < 1) setQtyIssued(1);
                  }}
                  className="w-full h-9 px-3 rounded-lg border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="h-9 px-3.5 rounded-lg border border-border text-sm font-medium text-foreground hover:bg-muted cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || selectedItem.unitsOnHand < 1}
                  className="h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-medium cursor-pointer"
                >
                  {submitting ? "Issuing..." : "Confirm Issue"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
