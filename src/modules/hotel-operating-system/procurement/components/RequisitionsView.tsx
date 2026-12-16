"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckSquare,
  ClipboardList,
  Clock,
  FileSpreadsheet,
  PackageCheck,
  Plus,
  X,
} from "lucide-react";
import type { LowParAlert, PurchaseRequisition } from "../types";

interface RequisitionsViewProps {
  lowParAlerts: LowParAlert[];
  requisitions: PurchaseRequisition[];
  onOneClickPr: (alertId: number) => Promise<void>;
  onCreateManualPr: (payload: {
    department: string;
    sourceModule: string;
    itemName: string;
    sku: string;
    qtyCases: number;
    conversionFactor: number;
    neededByDate: string;
  }) => Promise<boolean>;
  onApprovePr: (prId: number) => Promise<void>;
  onConvertPrToPo: (prId: number) => void;
}

const PR_BADGE: Record<string, string> = {
  submitted:
    "bg-amber-50 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800",
  approved:
    "bg-blue-50 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800",
  converted:
    "bg-emerald-50 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800",
  rejected:
    "bg-rose-50 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800",
};

export function RequisitionsView({
  lowParAlerts,
  requisitions,
  onOneClickPr,
  onCreateManualPr,
  onApprovePr,
  onConvertPrToPo,
}: RequisitionsViewProps) {
  const [deptFilter, setDeptFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [dept, setDept] = useState("Housekeeping");
  const [sourceModule, setSourceModule] = useState("Linen & Inventory");
  const [itemName, setItemName] = useState("");
  const [sku, setSku] = useState("");
  const [qtyCases, setQtyCases] = useState("10");
  const [conversionFactor, setConversionFactor] = useState("24");
  const [neededByDate, setNeededByDate] = useState("2026-12-19");

  const stats = useMemo(
    () => ({
      uncoveredCount: lowParAlerts.filter((a) => a.status === "uncovered")
        .length,
      submittedCount: requisitions.filter((r) => r.status === "submitted")
        .length,
      approvedCount: requisitions.filter((r) => r.status === "approved").length,
      convertedCount: requisitions.filter((r) => r.status === "converted")
        .length,
    }),
    [lowParAlerts, requisitions]
  );

  const filtered = useMemo(
    () =>
      requisitions.filter((r) => {
        if (deptFilter !== "all" && r.department !== deptFilter) return false;
        if (statusFilter !== "all" && r.status !== statusFilter) return false;
        return true;
      }),
    [requisitions, deptFilter, statusFilter]
  );

  async function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    const ok = await onCreateManualPr({
      department: dept,
      sourceModule,
      itemName: itemName.trim(),
      sku: sku.trim().toUpperCase(),
      qtyCases: Number(qtyCases),
      conversionFactor: Number(conversionFactor),
      neededByDate,
    });
    setSubmitting(false);
    if (ok) {
      setModalOpen(false);
      setItemName("");
      setSku("");
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <ClipboardList className="w-4 h-4" />
            </div>
            <h1 className="text-2xl font-extrabold text-foreground tracking-tight">
              Purchase Requisitions (PR)
            </h1>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Turn Low Par Alerts from Linen &amp; Inventory and POS Services into approved Purchase Requisitions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/hos/procurement-orders"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-card hover:bg-muted border border-border text-foreground text-xs font-semibold rounded-xl transition"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>Open PO Builder</span>
          </Link>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-xs transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Manual PR</span>
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-rose-200/80 dark:border-rose-900/60 bg-gradient-to-br from-white via-rose-50/40 to-rose-100/50 dark:from-card dark:via-rose-950/20 dark:to-rose-950/40 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-rose-700 dark:text-rose-400">
              Uncovered Low-Par Alerts
            </span>
            <div className="w-8 h-8 rounded-xl bg-rose-600 text-white flex items-center justify-center">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-rose-600 dark:text-rose-400 mt-2">
            {stats.uncoveredCount}
          </div>
          <div className="text-[11px] font-medium text-rose-700/80 dark:text-rose-300/80 mt-1">
            Zero stockout SLA target
          </div>
        </div>

        <div className="rounded-2xl border border-amber-200/80 dark:border-amber-900/60 bg-gradient-to-br from-white via-amber-50/40 to-amber-100/50 dark:from-card dark:via-amber-950/20 dark:to-amber-950/40 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">
              Pending Dept Approval
            </span>
            <div className="w-8 h-8 rounded-xl bg-amber-500 text-white flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-amber-900 dark:text-amber-100 mt-2">
            {stats.submittedCount}
          </div>
          <div className="text-[11px] font-medium text-amber-700/80 dark:text-amber-300/80 mt-1">
            PR-to-PO Cycle SLA: &lt;24 hrs
          </div>
        </div>

        <div className="rounded-2xl border border-blue-200/80 dark:border-blue-900/60 bg-gradient-to-br from-white via-blue-50/40 to-blue-100/50 dark:from-card dark:via-blue-950/20 dark:to-blue-950/40 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-blue-700 dark:text-blue-400">
              Approved (Ready for PO)
            </span>
            <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center">
              <CheckSquare className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-blue-950 dark:text-blue-100 mt-2">
            {stats.approvedCount}
          </div>
          <div className="text-[11px] font-medium text-blue-700/80 dark:text-blue-300/80 mt-1">
            Convert directly into POs
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-900/60 bg-gradient-to-br from-white via-emerald-50/40 to-emerald-100/50 dark:from-card dark:via-emerald-950/20 dark:to-emerald-950/40 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              Converted to PO
            </span>
            <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
              <PackageCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-emerald-700 dark:text-emerald-400 mt-2">
            {stats.convertedCount}
          </div>
          <div className="text-[11px] font-medium text-emerald-700/80 dark:text-emerald-300/80 mt-1">
            Active supplier coverage
          </div>
        </div>
      </div>

      {/* Live Low-Par Triggers */}
      <div className="bg-card rounded-2xl border border-border p-5 shadow-xs space-y-3">
        <div>
          <h2 className="text-sm font-bold text-foreground">
            Live Low-Par Inventory Triggers
          </h2>
          <p className="text-[11px] text-muted-foreground">
            Synced from Linen &amp; Inventory and POS Services — spawn a pre-filled PR in 1 click.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          {lowParAlerts.map((a) => {
            const isUncovered = a.status === "uncovered";
            const isReplenished = a.status === "replenished";
            return (
              <div
                key={a.id}
                className={`p-4 rounded-xl border flex flex-col justify-between gap-3 ${
                  isUncovered
                    ? "border-rose-200 dark:border-rose-800/70 bg-rose-50/40 dark:bg-rose-950/20"
                    : isReplenished
                    ? "border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/40 dark:bg-emerald-950/20"
                    : "border-border bg-muted/40"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-background border border-border">
                      {a.sourceModule}
                    </span>
                    <span
                      className={`text-[10px] font-bold uppercase ${
                        isUncovered
                          ? "text-rose-600 dark:text-rose-400"
                          : isReplenished
                          ? "text-emerald-700 dark:text-emerald-400"
                          : "text-blue-600 dark:text-blue-400"
                      }`}
                    >
                      {a.status}
                    </span>
                  </div>
                  <div className="font-bold text-foreground mt-1.5">
                    {a.itemName}
                  </div>
                  <div className="text-[11px] text-muted-foreground mt-0.5">
                    Stock: <strong>{a.currentUnits}</strong> / Par:{" "}
                    <strong>{a.parLevel}</strong> units
                  </div>
                </div>

                {isUncovered ? (
                  <button
                    type="button"
                    onClick={() => onOneClickPr(a.id)}
                    className="w-full py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer"
                  >
                    1-Click Create PR ({a.suggestedCases} Cases)
                  </button>
                ) : (
                  <span className="text-[11px] font-semibold text-muted-foreground">
                    {isReplenished
                      ? "Replenished via GRN"
                      : "Covered by active PR/PO"}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* PR Table */}
      <div className="bg-card rounded-2xl border border-border shadow-xs overflow-hidden">
        <div className="p-4 border-b border-border flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="px-3 py-1.5 text-xs font-semibold bg-background border border-border rounded-xl cursor-pointer"
            >
              <option value="all">All Departments</option>
              <option value="Housekeeping">Housekeeping</option>
              <option value="F&B">F&amp;B</option>
              <option value="Engineering">Engineering</option>
              <option value="Admin">Admin</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-1.5 text-xs font-semibold bg-background border border-border rounded-xl cursor-pointer"
            >
              <option value="all">All Statuses</option>
              <option value="submitted">Submitted</option>
              <option value="approved">Approved</option>
              <option value="converted">Converted</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>
          <span className="text-[11px] text-muted-foreground">
            Requisition Approval Queue
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-muted/50 border-b border-border text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                <th className="px-4 py-3">PR Number</th>
                <th className="px-4 py-3">Item &amp; SKU</th>
                <th className="px-4 py-3">Dept &amp; Source</th>
                <th className="px-4 py-3">Qty &amp; Needed By</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Workflow Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70 text-xs">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-8 text-center text-muted-foreground"
                  >
                    No Purchase Requisitions match this filter.
                  </td>
                </tr>
              ) : (
                filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-muted/40">
                    <td className="px-4 py-3.5 font-mono font-bold text-foreground">
                      {r.code}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-bold text-foreground">
                        {r.itemName}
                      </div>
                      <div className="text-[11px] font-mono text-muted-foreground">
                        {r.sku} • 1 Case = {r.conversionFactor} Units
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-semibold">{r.department}</div>
                      <div className="text-[11px] text-muted-foreground">
                        {r.sourceModule}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-mono font-bold">
                        {r.qtyCases} Case(s)
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        Need by {r.neededByDate}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                          PR_BADGE[r.status] ?? ""
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      {r.status === "submitted" ? (
                        <button
                          type="button"
                          onClick={() => onApprovePr(r.id)}
                          className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 text-white font-semibold cursor-pointer"
                        >
                          Dept Approve
                        </button>
                      ) : r.status === "approved" ? (
                        <button
                          type="button"
                          onClick={() => onConvertPrToPo(r.id)}
                          className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold cursor-pointer"
                        >
                          Convert to PO →
                        </button>
                      ) : r.status === "converted" ? (
                        <Link
                          href="/hos/procurement-orders"
                          className="text-blue-600 dark:text-blue-400 font-semibold hover:underline"
                        >
                          View PO →
                        </Link>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* New Manual PR Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Create Purchase Requisition"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false);
          }}
        >
          <div className="bg-card border border-border rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-border flex items-center justify-between">
              <h3 className="text-base font-extrabold text-foreground">
                Create Purchase Requisition
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={handleManualSubmit}
              className="p-6 space-y-3.5 text-xs"
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Department</label>
                  <select
                    value={dept}
                    onChange={(e) => setDept(e.target.value)}
                    className="w-full px-3 py-2 border border-border rounded-xl bg-background"
                  >
                    <option value="Housekeeping">Housekeeping</option>
                    <option value="F&B">F&amp;B</option>
                    <option value="Engineering">Engineering</option>
                    <option value="Admin">Admin</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">
                    Target Area
                  </label>
                  <select
                    value={sourceModule}
                    onChange={(e) => setSourceModule(e.target.value)}
                    className="w-full px-3 py-2 border border-border rounded-xl bg-background"
                  >
                    <option value="Linen & Inventory">
                      Linen &amp; Inventory
                    </option>
                    <option value="POS Services">POS Services</option>
                    <option value="Storeroom">Storeroom</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Item Name <span className="text-red-500 dark:text-red-400">*</span></label>
                <input
                  required
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  placeholder="e.g., Organic Shampoo 50ml (Case of 48)"
                  className="w-full px-3 py-2 border border-border rounded-xl bg-background"
                />
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-semibold mb-1">SKU Code <span className="text-red-500 dark:text-red-400">*</span></label>
                  <input
                    required
                    value={sku}
                    onChange={(e) => setSku(e.target.value.toUpperCase())}
                    placeholder="AMN-048"
                    className="w-full px-3 py-2 border border-border rounded-xl bg-background font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">
                    Qty (Cases)
                  </label>
                  <input
                    required
                    type="number"
                    min={1}
                    value={qtyCases}
                    onChange={(e) => setQtyCases(e.target.value)}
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
              <div>
                <label className="block font-semibold mb-1">
                  Needed By Date <span className="text-red-500 dark:text-red-400">*</span>
                </label>
                <input
                  required
                  type="date"
                  min={new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" })}
                  max={new Date(new Date().getTime() + 365 * 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Manila" })}
                  value={neededByDate}
                  onChange={(e) => setNeededByDate(e.target.value)}
                  className="w-full px-3 py-2 border border-border rounded-xl bg-background"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-border font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-xl bg-blue-600 text-white font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? "Submitting..." : "Submit PR"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
