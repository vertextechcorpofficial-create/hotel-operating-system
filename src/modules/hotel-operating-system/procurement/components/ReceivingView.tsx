"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeftRight, Truck, X } from "lucide-react";
import type {
  GoodsReceiptRecord,
  PurchaseOrder,
  VendorRecord,
} from "../types";

function fmtDate(iso: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return iso || "—";
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

interface ReceivingViewProps {
  purchaseOrders: PurchaseOrder[];
  goodsReceipts: GoodsReceiptRecord[];
  vendors: VendorRecord[];
  initialGrnPoId?: number | null;
  onCommitGrn: (
    poId: number,
    payload: {
      supplierInvoiceNo: string;
      qtyAccepted: number;
      qtyRejected: number;
    }
  ) => Promise<boolean>;
}

export function ReceivingView({
  purchaseOrders,
  goodsReceipts,
  vendors,
  initialGrnPoId = null,
  onCommitGrn,
}: ReceivingViewProps) {
  const openDeliveries = useMemo(
    () =>
      purchaseOrders.filter(
        (p) => p.status === "sent" || p.status === "partially_received"
      ),
    [purchaseOrders]
  );

  const [drawerPoId, setDrawerPoId] = useState<number | null>(initialGrnPoId);
  const activePo = openDeliveries.find((p) => p.id === drawerPoId) ?? null;

  const [invoiceNo, setInvoiceNo] = useState("");
  const [qtyAccepted, setQtyAccepted] = useState("1");
  const [qtyRejected, setQtyRejected] = useState("0");
  const [submitting, setSubmitting] = useState(false);

  function openDrawer(po: PurchaseOrder) {
    setDrawerPoId(po.id);
    setInvoiceNo("");
    setQtyAccepted(String(po.qtyOrdered - po.qtyReceived));
    setQtyRejected("0");
  }

  async function handleCommit(e: React.FormEvent) {
    e.preventDefault();
    if (!activePo) return;
    setSubmitting(true);
    const ok = await onCommitGrn(activePo.id, {
      supplierInvoiceNo: invoiceNo.trim(),
      qtyAccepted: Number(qtyAccepted),
      qtyRejected: Number(qtyRejected || 0),
    });
    setSubmitting(false);
    if (ok) setDrawerPoId(null);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <Truck className="w-4 h-4" />
            </div>
            <h1
              title="Goods Receipt Note — log delivered vendor stock into the central storeroom before transferring to departments"
              className="text-2xl font-extrabold text-foreground tracking-tight cursor-help"
            >
              Goods Receiving (GRN)
            </h1>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Record physical deliveries, convert bulk cases to individual units, and sync target inventory.
          </p>
        </div>

        <Link
          href="/hos/procurement-transfers"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-card hover:bg-muted border border-border text-foreground text-xs font-semibold rounded-xl transition self-start sm:self-auto"
        >
          <ArrowLeftRight className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
          <span>Issue Received Stock</span>
        </Link>
      </div>

      {/* Awaiting Delivery Cards */}
      <div className="space-y-3">
        <h2 className="text-sm font-bold text-foreground">
          Open Deliveries Awaiting GRN Inspection
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
          {openDeliveries.length === 0 ? (
            <div className="col-span-full p-6 rounded-2xl bg-card border border-border text-center text-muted-foreground">
              No open deliveries awaiting inspection.
            </div>
          ) : (
            openDeliveries.map((po) => {
              const vendor = vendors.find((v) => v.id === po.vendorId);
              const rem = po.qtyOrdered - po.qtyReceived;
              const pct = Math.round((po.qtyReceived / po.qtyOrdered) * 100);
              return (
                <div
                  key={po.id}
                  className="bg-card rounded-2xl border border-border p-5 shadow-xs flex flex-col justify-between space-y-4"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-extrabold text-foreground">
                        {po.code}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          po.status === "partially_received"
                            ? "bg-cyan-50 dark:bg-cyan-900/40 text-cyan-700 dark:text-cyan-300"
                            : "bg-blue-50 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300"
                        }`}
                      >
                        {po.status.replace("_", " ")}
                      </span>
                    </div>
                    <div className="font-bold text-foreground mt-1.5">
                      {po.itemName}
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-0.5 whitespace-nowrap">
                      {vendor?.name ?? ""} • ETA {fmtDate(po.expectedDeliveryDate)}
                    </div>
                    <div className="mt-3">
                      <div className="flex justify-between text-[11px] font-semibold mb-1">
                        <span>
                          Received {po.qtyReceived} / {po.qtyOrdered} Cases
                        </span>
                        <span>{rem} remaining</span>
                      </div>
                      <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
                        <div
                          className="h-full bg-emerald-500 rounded-full"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openDrawer(po)}
                    className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                  >
                    Open GRN Receiving Drawer
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Immutable GRN Ledger */}
      <div className="bg-card rounded-2xl border border-border shadow-xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Immutable Goods Receipt Ledger
          </h2>
          <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">
            Synced with Linen &amp; POS Inventory
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-muted/50 border-b border-border text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                <th className="px-4 py-3">GRN Number</th>
                <th className="px-4 py-3">PO &amp; Supplier Invoice</th>
                <th className="px-4 py-3">Accepted / Rejected</th>
                <th className="px-4 py-3">Converted Stock Added</th>
                <th className="px-4 py-3">Received By &amp; Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70 text-xs">
              {goodsReceipts.map((g) => (
                <tr key={g.id} className="hover:bg-muted/40">
                  <td className="px-4 py-3.5 font-mono font-bold text-emerald-700 dark:text-emerald-400">
                    {g.code}
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="font-bold font-mono">{g.poCode}</div>
                    <div className="text-[11px] text-muted-foreground">
                      Invoice: {g.supplierInvoiceNo}
                    </div>
                  </td>
                  <td className="px-4 py-3.5">
                    <span className="font-bold text-emerald-700 dark:text-emerald-400">
                      {g.qtyAccepted} Accepted
                    </span>
                    {g.qtyRejected > 0 && (
                      <span className="ml-1.5 text-rose-600 dark:text-rose-400 font-semibold">
                        ({g.qtyRejected} Rejected)
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="font-mono font-bold text-blue-600 dark:text-blue-400">
                      +{g.unitsAdded} Units
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      Synced → {g.targetModule}
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-muted-foreground">
                    {g.receivedBy} • {g.receivedAt}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* GRN Receiving Slide-Over Drawer */}
      {activePo && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Receive ${activePo.code}`}
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/45 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerPoId(null);
          }}
        >
          <div className="bg-card border-l border-border w-full max-w-lg h-full flex flex-col shadow-2xl animate-in slide-in-from-right duration-200 ease-out">
            <div className="px-6 py-4 border-b border-border flex items-start justify-between">
              <div>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300">
                  GRN RECEIVING DRAWER
                </span>
                <h3 className="text-lg font-extrabold text-foreground mt-1">
                  Receive {activePo.code}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {activePo.itemName} • Target Sync: {activePo.targetModule}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerPoId(null)}
                className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleCommit}
              className="flex-1 overflow-y-auto p-6 space-y-4 text-xs"
            >
              <div className="p-4 rounded-xl bg-muted/40 border border-border space-y-1.5">
                <div className="flex justify-between">
                  <span>Qty Ordered</span>
                  <strong className="font-mono">
                    {activePo.qtyOrdered} Case(s)
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span>Already Received</span>
                  <strong className="font-mono">
                    {activePo.qtyReceived} Case(s)
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span>Remaining Balance</span>
                  <strong className="font-mono text-blue-600 dark:text-blue-400">
                    {activePo.qtyOrdered - activePo.qtyReceived} Case(s)
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span>Pack Conversion Factor</span>
                  <strong className="font-mono">
                    1 Case = {activePo.conversionFactor} Units
                  </strong>
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">
                  Supplier Delivery Receipt / Invoice # *
                </label>
                <input
                  required
                  value={invoiceNo}
                  onChange={(e) => setInvoiceNo(e.target.value)}
                  placeholder="e.g., DR-2026-9912"
                  className="w-full px-3 py-2 border border-border rounded-xl bg-background font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">
                    Receiving Now (Accepted) <span className="text-red-500 dark:text-red-400">*</span>
                  </label>
                  <input
                    required
                    type="number"
                    min={1}
                    max={activePo.qtyOrdered - activePo.qtyReceived}
                    value={qtyAccepted}
                    onChange={(e) => setQtyAccepted(e.target.value)}
                    className="w-full px-3 py-2 border border-border rounded-xl bg-background font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">
                    Damaged / Rejected
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={qtyRejected}
                    onChange={(e) => setQtyRejected(e.target.value)}
                    className="w-full px-3 py-2 border border-border rounded-xl bg-background font-mono"
                  />
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between">
                <span className="font-semibold text-emerald-900 dark:text-emerald-200">
                  Auto-Sync to {activePo.targetModule}
                </span>
                <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                  {(Number(qtyAccepted) || 0) * activePo.conversionFactor} Units
                </strong>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDrawerPoId(null)}
                  className="px-4 py-2 rounded-xl border border-border font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? "Committing..." : "Commit Immutable GRN"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
