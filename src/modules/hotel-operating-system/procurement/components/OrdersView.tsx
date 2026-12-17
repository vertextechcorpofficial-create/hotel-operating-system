"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Building2, FileSpreadsheet, Plus, X } from "lucide-react";
import {
  computePoFinancials,
  formatPhp,
  isPoOverdue,
} from "../lib/procurement-engine";
import type {
  PurchaseOrder,
  PurchaseRequisition,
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

interface OrdersViewProps {
  todayIso: string;
  autoApproveThreshold: number;
  purchaseOrders: PurchaseOrder[];
  requisitions: PurchaseRequisition[];
  vendors: VendorRecord[];
  initialPreselectedPrId?: number | null;
  onCreatePo: (payload: {
    prId: number | null;
    vendorId: number;
    createdBy: string;
    department: string;
    targetModule: string;
    itemName: string;
    sku: string;
    qtyOrdered: number;
    unitCost: number;
    conversionFactor: number;
    lastPaidCost: number;
    expectedDeliveryDate: string;
  }) => Promise<boolean>;
  onApprovePo: (poId: number, approverName: string) => Promise<boolean>;
  onDispatchPo: (poId: number) => Promise<void>;
  onJumpToGrn: (poId: number) => void;
}

const PO_BADGE: Record<string, string> = {
  pending_approval:
    "bg-amber-50 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800",
  approved:
    "bg-indigo-50 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800",
  sent: "bg-blue-50 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800",
  partially_received:
    "bg-cyan-50 dark:bg-cyan-900/40 text-cyan-700 dark:text-cyan-300 border-cyan-200 dark:border-cyan-800",
  received:
    "bg-emerald-50 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800",
  cancelled: "bg-muted text-muted-foreground border-border",
};

export function OrdersView({
  todayIso,
  autoApproveThreshold,
  purchaseOrders,
  requisitions,
  vendors,
  initialPreselectedPrId = null,
  onCreatePo,
  onApprovePo,
  onDispatchPo,
  onJumpToGrn,
}: OrdersViewProps) {
  const [statusFilter, setStatusFilter] = useState("all");
  const [builderOpen, setBuilderOpen] = useState(
    Boolean(initialPreselectedPrId)
  );
  const [approveTarget, setApproveTarget] = useState<PurchaseOrder | null>(
    null
  );
  const [approverName, setApproverName] = useState("Finance Controller (Ben)");
  const [submitting, setSubmitting] = useState(false);

  const approvedPrs = useMemo(
    () => requisitions.filter((r) => r.status === "approved"),
    [requisitions]
  );

  const prePr = approvedPrs.find((r) => r.id === initialPreselectedPrId);

  const [selectedPrId, setSelectedPrId] = useState<string>(
    prePr ? String(prePr.id) : ""
  );
  const [vendorId, setVendorId] = useState<string>(
    String(vendors[0]?.id ?? 10)
  );
  const [createdBy, setCreatedBy] = useState("Purchasing Officer (Ana)");
  const [itemName, setItemName] = useState(prePr?.itemName ?? "");
  const [sku, setSku] = useState(prePr?.sku ?? "");
  const [qtyOrdered, setQtyOrdered] = useState(
    prePr ? String(prePr.qtyCases) : "10"
  );
  const [unitCost, setUnitCost] = useState(
    prePr ? String(prePr.lastPaidCost) : "3200"
  );
  const [conversionFactor, setConversionFactor] = useState(
    prePr ? String(prePr.conversionFactor) : "12"
  );
  const [lastPaidCost, setLastPaidCost] = useState(
    prePr ? String(prePr.lastPaidCost) : "3000"
  );
  const [etaDate, setEtaDate] = useState(prePr?.neededByDate ?? "2026-12-19");
  const [dept, setDept] = useState(prePr?.department ?? "Housekeeping");
  const [targetModule, setTargetModule] = useState(
    prePr?.sourceModule ?? "Linen & Inventory"
  );

  const filtered = useMemo(
    () =>
      purchaseOrders.filter(
        (p) => statusFilter === "all" || p.status === statusFilter
      ),
    [purchaseOrders, statusFilter]
  );

  function handlePrSelect(prIdStr: string) {
    setSelectedPrId(prIdStr);
    const pr = approvedPrs.find((r) => String(r.id) === prIdStr);
    if (!pr) return;
    setItemName(pr.itemName);
    setSku(pr.sku);
    setQtyOrdered(String(pr.qtyCases));
    setUnitCost(String(pr.lastPaidCost));
    setLastPaidCost(String(pr.lastPaidCost));
    setConversionFactor(String(pr.conversionFactor));
    setEtaDate(pr.neededByDate);
    setDept(pr.department);
    setTargetModule(pr.sourceModule);
  }

  async function handleBuilderSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    const ok = await onCreatePo({
      prId: selectedPrId ? Number(selectedPrId) : null,
      vendorId: Number(vendorId),
      createdBy,
      department: dept,
      targetModule,
      itemName: itemName.trim(),
      sku: sku.trim().toUpperCase(),
      qtyOrdered: Number(qtyOrdered),
      unitCost: Number(unitCost),
      conversionFactor: Number(conversionFactor),
      lastPaidCost: Number(lastPaidCost),
      expectedDeliveryDate: etaDate,
    });
    setSubmitting(false);
    if (ok) {
      setBuilderOpen(false);
      setSelectedPrId("");
      setItemName("");
      setSku("");
    }
  }

  async function handleApproveConfirm() {
    if (!approveTarget) return;
    setSubmitting(true);
    const ok = await onApprovePo(approveTarget.id, approverName);
    setSubmitting(false);
    if (ok) setApproveTarget(null);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <h1 className="text-2xl font-extrabold text-foreground tracking-tight">
              Purchase Orders (PO)
            </h1>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Segregation-of-duties approval, &gt;5% price variance audit, and supplier PO dispatch.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/hos/procurement-vendors"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-card hover:bg-muted border border-border text-foreground text-xs font-semibold rounded-xl transition"
          >
            <Building2 className="w-3.5 h-3.5 text-muted-foreground" />
            <span>Vendor Directory</span>
          </Link>
          <button
            type="button"
            onClick={() => setBuilderOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-xs transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Purchase Order</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-card p-3.5 rounded-2xl border border-border">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-1.5 text-xs font-semibold bg-background border border-border rounded-xl cursor-pointer"
        >
          <option value="all">All PO Statuses</option>
          <option value="pending_approval">Pending Approval</option>
          <option value="approved">Approved</option>
          <option value="sent">Sent to Vendor</option>
          <option value="partially_received">Partially Received</option>
          <option value="received">Received</option>
          <option value="cancelled">Cancelled</option>
        </select>
        <span className="text-[11px] text-muted-foreground">
          Auto-Approve Threshold:{" "}
          <strong className="font-mono">
            {formatPhp(autoApproveThreshold)}
          </strong>{" "}
          • Price Variance Alert: <strong className="font-mono">&gt;5%</strong>
        </span>
      </div>

      {/* PO Table */}
      <div className="bg-card rounded-2xl border border-border shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-muted/50 border-b border-border text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                <th className="px-4 py-3">PO Number &amp; PR Ref</th>
                <th className="px-4 py-3">Vendor &amp; ETA</th>
                <th className="px-4 py-3">Items &amp; Pack Conversion</th>
                <th className="px-4 py-3 text-right">Total (incl. 12% VAT)</th>
                <th className="px-4 py-3">Status &amp; Controls</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70 text-xs">
              {filtered.map((po) => {
                const vendor = vendors.find((v) => v.id === po.vendorId);
                const fin = computePoFinancials(po);
                const overdue = isPoOverdue(po, todayIso);

                return (
                  <tr
                    key={po.id}
                    className={
                      overdue
                        ? "bg-amber-50/30 dark:bg-amber-950/10"
                        : "hover:bg-muted/40"
                    }
                  >
                    <td className="px-4 py-3.5">
                      <div className="font-mono font-bold text-foreground">
                        {po.code}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        From {po.prCode ?? "Direct"} • By {po.createdBy}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-bold text-foreground">
                        {vendor?.name ?? "Vendor"}
                      </div>
                      <div
                        className={`text-[11px] whitespace-nowrap ${
                          overdue
                            ? "text-rose-600 dark:text-rose-400 font-bold"
                            : "text-muted-foreground"
                        }`}
                      >
                        ETA: {fmtDate(po.expectedDeliveryDate)}{" "}
                        {overdue ? "(OVERDUE)" : ""}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-foreground">
                        {po.itemName}
                      </div>
                      <div className="text-[11px] text-muted-foreground font-mono">
                        Ordered: {po.qtyOrdered} • Rcvd: {po.qtyReceived} (×
                        {po.conversionFactor} units)
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="font-mono font-bold text-foreground">
                        {formatPhp(fin.total)}
                      </div>
                      {fin.hasVarianceWarning ? (
                        <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-900/50 text-rose-700 dark:text-rose-300 text-[10px] font-bold">
                          +{fin.variancePct}% Variance
                        </span>
                      ) : (
                        <span className="text-[10px] text-muted-foreground">
                          Unit {formatPhp(po.unitCost)}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                          PO_BADGE[po.status] ?? ""
                        }`}
                      >
                        {po.status.replace("_", " ")}
                      </span>
                      {po.approvedBy && (
                        <div className="text-[10px] text-muted-foreground mt-1">
                          Appr: {po.approvedBy}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      {po.status === "pending_approval" ? (
                        <button
                          type="button"
                          onClick={() => setApproveTarget(po)}
                          className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer"
                        >
                          Review &amp; Approve
                        </button>
                      ) : po.status === "approved" ? (
                        <button
                          type="button"
                          onClick={() => onDispatchPo(po.id)}
                          className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold cursor-pointer"
                        >
                          Dispatch PO PDF
                        </button>
                      ) : po.status === "sent" ||
                        po.status === "partially_received" ? (
                        <button
                          type="button"
                          onClick={() => onJumpToGrn(po.id)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                        >
                          Receive (GRN) →
                        </button>
                      ) : (
                        <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                          Completed
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* PO Builder Modal */}
      {builderOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Requisition-to-PO Builder"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 backdrop-blur-sm p-4 animate-in fade-in duration-200"
          onClick={(e) => {
            if (e.target === e.currentTarget) setBuilderOpen(false);
          }}
        >
          <div className="bg-card border border-border rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-200 ease-out">
            <div className="px-6 py-4 border-b border-border flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-foreground">
                  Requisition-to-PO Builder
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Blocks blacklisted vendors and flags &gt;5% price variance.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBuilderOpen(false)}
                className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={handleBuilderSubmit}
              className="p-6 space-y-3.5 text-xs"
            >
              <div>
                <label className="block font-semibold mb-1">
                  Originating Approved PR (Optional)
                </label>
                <select
                  value={selectedPrId}
                  onChange={(e) => handlePrSelect(e.target.value)}
                  className="w-full px-3 py-2 border border-border rounded-xl bg-background"
                >
                  <option value="">None (Direct PO)</option>
                  {approvedPrs.map((r) => (
                    <option key={r.id} value={String(r.id)}>
                      {r.code} — {r.itemName} ({r.qtyCases} cases)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">
                    Supplier Vendor <span className="text-red-500 dark:text-red-400">*</span>
                  </label>
                  <select
                    value={vendorId}
                    onChange={(e) => setVendorId(e.target.value)}
                    className="w-full px-3 py-2 border border-border rounded-xl bg-background"
                  >
                    {vendors.map((v) => (
                      <option key={v.id} value={String(v.id)}>
                        {v.name} ({v.status.toUpperCase()})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">
                    Created By (Audit) <span className="text-red-500 dark:text-red-400">*</span>
                  </label>
                  <select
                    value={createdBy}
                    onChange={(e) => setCreatedBy(e.target.value)}
                    className="w-full px-3 py-2 border border-border rounded-xl bg-background"
                  >
                    <option value="Purchasing Officer (Ana)">
                      Purchasing Officer (Ana)
                    </option>
                    <option value="Finance Controller (Ben)">
                      Finance Controller (Ben)
                    </option>
                    <option value="General Manager (Carlo)">
                      General Manager (Carlo)
                    </option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">
                    Item Name <span className="text-red-500 dark:text-red-400">*</span>
                  </label>
                  <input
                    required
                    value={itemName}
                    onChange={(e) => setItemName(e.target.value)}
                    className="w-full px-3 py-2 border border-border rounded-xl bg-background"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">SKU Code <span className="text-red-500 dark:text-red-400">*</span></label>
                  <input
                    required
                    value={sku}
                    onChange={(e) => setSku(e.target.value.toUpperCase())}
                    placeholder="LIN-TWL-01"
                    className="w-full px-3 py-2 border border-border rounded-xl bg-background font-mono uppercase"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-semibold mb-1">
                    Qty Ordered <span className="text-red-500 dark:text-red-400">*</span>
                  </label>
                  <input
                    required
                    type="number"
                    min={1}
                    value={qtyOrdered}
                    onChange={(e) => setQtyOrdered(e.target.value)}
                    className="w-full px-3 py-2 border border-border rounded-xl bg-background font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">
                    Unit Cost (PHP) <span className="text-red-500 dark:text-red-400">*</span>
                  </label>
                  <input
                    required
                    type="number"
                    min={1}
                    value={unitCost}
                    onChange={(e) => setUnitCost(e.target.value)}
                    className="w-full px-3 py-2 border border-border rounded-xl bg-background font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">
                    Conv. Factor
                  </label>
                  <input
                    required
                    type="number"
                    min={1}
                    value={conversionFactor}
                    onChange={(e) => setConversionFactor(e.target.value)}
                    className="w-full px-3 py-2 border border-border rounded-xl bg-background font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">
                    Last Paid Cost (Variance Ref)
                  </label>
                  <input
                    type="number"
                    value={lastPaidCost}
                    onChange={(e) => setLastPaidCost(e.target.value)}
                    className="w-full px-3 py-2 border border-border rounded-xl bg-muted/50 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">
                    Expected Delivery Date <span className="text-red-500 dark:text-red-400">*</span>
                  </label>
                  <input
                    required
                    type="date"
                    min={new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" })}
                    max={new Date(new Date().getTime() + 365 * 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Manila" })}
                    value={etaDate}
                    onChange={(e) => setEtaDate(e.target.value)}
                    className="w-full px-3 py-2 border border-border rounded-xl bg-background"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setBuilderOpen(false)}
                  className="px-4 py-2 rounded-xl border border-border font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-xl bg-blue-600 text-white font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? "Generating..." : "Generate PO"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PO Approval Modal */}
      {approveTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="PO Approval and Segregation Check"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 backdrop-blur-sm p-4 animate-in fade-in duration-200"
          onClick={(e) => {
            if (e.target === e.currentTarget) setApproveTarget(null);
          }}
        >
          <div className="bg-card border border-border rounded-2xl shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-200 ease-out">
            <div className="px-6 py-4 border-b border-border flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-foreground">
                  PO Approval &amp; Segregation Check
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  High-value POs require an independent Finance or GM approver.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setApproveTarget(null)}
                className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-4 text-xs">
              {(() => {
                const fin = computePoFinancials(approveTarget);
                return (
                  <div className="p-4 rounded-xl bg-muted/40 border border-border space-y-1.5">
                    <div className="flex justify-between">
                      <span>PO Number</span>
                      <strong className="font-mono">{approveTarget.code}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span>Created By</span>
                      <strong>{approveTarget.createdBy}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span>Total Amount</span>
                      <strong className="font-mono text-blue-600 dark:text-blue-400">
                        {formatPhp(fin.total)}
                      </strong>
                    </div>
                    {fin.hasVarianceWarning && (
                      <div className="p-2 mt-1 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 font-bold">
                        Price Variance +{fin.variancePct}% vs historical{" "}
                        {formatPhp(approveTarget.lastPaidCost)}
                      </div>
                    )}
                  </div>
                );
              })()}

              <div>
                <label className="block font-semibold text-foreground mb-1">
                  Approving Officer
                </label>
                <select
                  value={approverName}
                  onChange={(e) => setApproverName(e.target.value)}
                  className="w-full px-3 py-2 border border-border rounded-xl bg-background"
                >
                  <option value="Purchasing Officer (Ana)">
                    Purchasing Officer (Ana) — Test Self-Approval Block
                  </option>
                  <option value="Finance Controller (Ben)">
                    Finance Controller (Ben)
                  </option>
                  <option value="General Manager (Carlo)">
                    General Manager (Carlo)
                  </option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setApproveTarget(null)}
                  className="px-4 py-2 rounded-xl border border-border font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleApproveConfirm}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? "Approving..." : "Approve PO"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
