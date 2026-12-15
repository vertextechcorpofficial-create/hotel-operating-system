"use client";

import { useCallback, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  TrendingUp,
  XCircle,
} from "lucide-react";
import type { ProcurementSnapshot, VendorCategory } from "./types";
import {
  computePoFinancials,
  isPoOverdue,
} from "./lib/procurement-engine";
import { broadcastHosSync, useHosAutoSync } from "./lib/use-auto-sync";
import { RequisitionsView } from "./components/RequisitionsView";
import { OrdersView } from "./components/OrdersView";
import { ReceivingView } from "./components/ReceivingView";
import { VendorsView } from "./components/VendorsView";
import { TransfersView } from "./components/TransfersView";

interface ToastState {
  type: "success" | "error";
  message: string;
}

function ProcurementShell({
  title,
  subtitle,
  snapshot,
  toast,
  onDismissToast,
  children,
}: {
  title: string;
  subtitle: string;
  snapshot: ProcurementSnapshot;
  toast: ToastState | null;
  onDismissToast: () => void;
  children: ReactNode;
}) {
  const uncoveredAlerts = useMemo(
    () => snapshot.lowParAlerts.filter((a) => a.status === "uncovered"),
    [snapshot.lowParAlerts]
  );
  const overdueOrders = useMemo(
    () =>
      snapshot.purchaseOrders.filter((po) =>
        isPoOverdue(po, snapshot.todayIso)
      ),
    [snapshot.purchaseOrders, snapshot.todayIso]
  );
  const varianceOrders = useMemo(
    () =>
      snapshot.purchaseOrders.filter(
        (po) =>
          po.status !== "cancelled" &&
          po.status !== "received" &&
          computePoFinancials(po).hasVarianceWarning
      ),
    [snapshot.purchaseOrders]
  );

  return (
    <div className="p-4 sm:p-6 max-w-[1440px] mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          {title}
        </h1>
        <p className="text-sm text-muted-foreground mt-0.5">{subtitle}</p>
      </div>

      {toast && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-sm ${
            toast.type === "success"
              ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200"
              : "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200"
          }`}
        >
          <div className="flex items-center gap-2">
            {toast.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <XCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
          <button
            type="button"
            onClick={onDismissToast}
            className="text-xs font-medium underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {(uncoveredAlerts.length > 0 ||
        overdueOrders.length > 0 ||
        varianceOrders.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {uncoveredAlerts.length > 0 && (
            <div className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl border border-rose-200 dark:border-rose-800/80 bg-rose-50/70 dark:bg-rose-950/30 text-xs text-rose-800 dark:text-rose-200">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
              <div>
                <div className="font-semibold">
                  Critical Stockout Risk ({uncoveredAlerts.length})
                </div>
                <div className="opacity-90">
                  {uncoveredAlerts[0].itemName} is below par level (
                  {uncoveredAlerts[0].currentUnits}/
                  {uncoveredAlerts[0].parLevel} units).
                </div>
              </div>
            </div>
          )}

          {overdueOrders.length > 0 && (
            <div className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl border border-amber-200 dark:border-amber-800/80 bg-amber-50/70 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200">
              <Clock className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <div>
                <div className="font-semibold">
                  Overdue PO Delivery ({overdueOrders.length})
                </div>
                <div className="opacity-90">
                  {overdueOrders[0].code} ({overdueOrders[0].itemName}) passed
                  expected delivery {overdueOrders[0].expectedDeliveryDate}.
                </div>
              </div>
            </div>
          )}

          {varianceOrders.length > 0 && (
            <div className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl border border-amber-200 dark:border-amber-800/80 bg-amber-50/70 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200">
              <TrendingUp className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <div>
                <div className="font-semibold">
                  Price Variance Warning &gt;5% ({varianceOrders.length})
                </div>
                <div className="opacity-90">
                  {varianceOrders[0].code} is +
                  {computePoFinancials(varianceOrders[0]).variancePct}% above
                  last paid unit cost.
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {children}
    </div>
  );
}

function useProcurementMutation(initialSnapshot: ProcurementSnapshot) {
  const [snapshot, setSnapshot] =
    useState<ProcurementSnapshot>(initialSnapshot);
  const [toast, setToast] = useState<ToastState | null>(null);

  const refreshSnapshot = useCallback(async () => {
    try {
      const res = await fetch("/api/hos/procurement/requisitions", {
        cache: "no-store",
      });
      if (!res.ok) return;
      const json = (await res.json()) as {
        success?: boolean;
        data?: ProcurementSnapshot;
      };
      if (json.success && json.data) {
        setSnapshot(json.data);
      }
    } catch {
      // Ignore background sync errors
    }
  }, []);

  useHosAutoSync(["procurement"], refreshSnapshot);

  async function mutate(
    url: string,
    method: "POST" | "PATCH",
    body: Record<string, unknown>,
    successMessage: string
  ): Promise<boolean> {
    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = (await res.json()) as {
        success?: boolean;
        data?: ProcurementSnapshot;
        error?: string;
      };
      if (!res.ok || !json.success || !json.data) {
        setToast({
          type: "error",
          message: json.error || "Unable to complete procurement action.",
        });
        return false;
      }
      setSnapshot(json.data);
      broadcastHosSync("procurement");
      setToast({ type: "success", message: successMessage });
      return true;
    } catch {
      setToast({
        type: "error",
        message: "Network error while communicating with procurement service.",
      });
      return false;
    }
  }

  return {
    snapshot,
    toast,
    dismissToast: () => setToast(null),
    mutate,
  };
}

export function ProcurementRequisitionsModule({
  initialSnapshot,
}: {
  initialSnapshot: ProcurementSnapshot;
}) {
  const router = useRouter();
  const { snapshot, toast, dismissToast, mutate } =
    useProcurementMutation(initialSnapshot);

  return (
    <ProcurementShell
      title="Purchase Requisitions"
      subtitle="Low-par replenishment alerts, department supply requests, and manager sign-off"
      snapshot={snapshot}
      toast={toast}
      onDismissToast={dismissToast}
    >
      <RequisitionsView
        lowParAlerts={snapshot.lowParAlerts}
        requisitions={snapshot.requisitions}
        onOneClickPr={async (alertId) => {
          await mutate(
            "/api/hos/procurement/requisitions",
            "POST",
            { action: "from_low_par", alertId },
            "Purchase requisition created from low-par alert."
          );
        }}
        onCreateManualPr={async (payload) =>
          mutate(
            "/api/hos/procurement/requisitions",
            "POST",
            { action: "manual_pr", ...payload },
            "Manual purchase requisition submitted for department approval."
          )
        }
        onApprovePr={async (prId) => {
          await mutate(
            "/api/hos/procurement/requisitions",
            "PATCH",
            { prId, action: "approve" },
            "Purchase requisition approved and ready for PO conversion."
          );
        }}
        onConvertPrToPo={(prId) => {
          router.push(`/hos/procurement-orders?prId=${prId}`);
        }}
      />
    </ProcurementShell>
  );
}

export function ProcurementOrdersModule({
  initialSnapshot,
  initialPreselectedPrId = null,
}: {
  initialSnapshot: ProcurementSnapshot;
  initialPreselectedPrId?: number | null;
}) {
  const router = useRouter();
  const { snapshot, toast, dismissToast, mutate } =
    useProcurementMutation(initialSnapshot);

  return (
    <ProcurementShell
      title="Purchase Orders"
      subtitle="Supplier PO issuance, segregation-of-duties approval thresholds, and PDF dispatch"
      snapshot={snapshot}
      toast={toast}
      onDismissToast={dismissToast}
    >
      <OrdersView
        todayIso={snapshot.todayIso}
        autoApproveThreshold={snapshot.autoApproveThreshold}
        purchaseOrders={snapshot.purchaseOrders}
        requisitions={snapshot.requisitions}
        vendors={snapshot.vendors}
        initialPreselectedPrId={initialPreselectedPrId}
        onCreatePo={async (payload) =>
          mutate(
            "/api/hos/procurement/orders",
            "POST",
            payload,
            "Purchase order created and routed for approval."
          )
        }
        onApprovePo={async (poId, approverName) =>
          mutate(
            `/api/hos/procurement/orders/${poId}/approve`,
            "POST",
            { approverName },
            "Purchase order approved and cleared for supplier dispatch."
          )
        }
        onDispatchPo={async (poId) => {
          await mutate(
            "/api/hos/procurement/orders",
            "PATCH",
            { poId },
            "Purchase order PDF dispatched to supplier."
          );
        }}
        onJumpToGrn={(poId) => {
          router.push(`/hos/procurement-receiving?poId=${poId}`);
        }}
      />
    </ProcurementShell>
  );
}

export function ProcurementReceivingModule({
  initialSnapshot,
  initialGrnPoId = null,
}: {
  initialSnapshot: ProcurementSnapshot;
  initialGrnPoId?: number | null;
}) {
  const { snapshot, toast, dismissToast, mutate } =
    useProcurementMutation(initialSnapshot);

  return (
    <ProcurementShell
      title="Goods Receiving (GRN)"
      subtitle="3-way invoice matching, partial/full delivery logging, and automatic unit conversion"
      snapshot={snapshot}
      toast={toast}
      onDismissToast={dismissToast}
    >
      <ReceivingView
        purchaseOrders={snapshot.purchaseOrders}
        goodsReceipts={snapshot.goodsReceipts}
        vendors={snapshot.vendors}
        initialGrnPoId={initialGrnPoId}
        onCommitGrn={async (poId, payload) =>
          mutate(
            `/api/hos/procurement/orders/${poId}/receive`,
            "POST",
            payload,
            "Goods Receipt Note committed and storeroom inventory updated."
          )
        }
      />
    </ProcurementShell>
  );
}

export function ProcurementVendorsModule({
  initialSnapshot,
}: {
  initialSnapshot: ProcurementSnapshot;
}) {
  const { snapshot, toast, dismissToast, mutate } =
    useProcurementMutation(initialSnapshot);

  return (
    <ProcurementShell
      title="Vendor Directory"
      subtitle="Accredited supplier scorecards, on-time delivery SLA tracking, and compliance controls"
      snapshot={snapshot}
      toast={toast}
      onDismissToast={dismissToast}
    >
      <VendorsView
        vendors={snapshot.vendors}
        onCreateVendor={async (payload: {
          name: string;
          tinTaxId: string;
          email: string;
          category: VendorCategory;
          paymentTerms: "Net 30" | "Net 15" | "COD";
        }) =>
          mutate(
            "/api/hos/procurement/vendors",
            "POST",
            payload,
            "Accredited vendor registered in directory."
          )
        }
        onToggleVendorStatus={async (vendorId) => {
          await mutate(
            "/api/hos/procurement/vendors",
            "PATCH",
            { vendorId },
            "Vendor compliance status updated."
          );
        }}
      />
    </ProcurementShell>
  );
}

export function ProcurementTransfersModule({
  initialSnapshot,
}: {
  initialSnapshot: ProcurementSnapshot;
}) {
  const { snapshot, toast, dismissToast, mutate } =
    useProcurementMutation(initialSnapshot);

  return (
    <ProcurementShell
      title="Stock Issue Transfers"
      subtitle="Central storeroom unit balances, cost-center spend attribution, and sub-store transfers"
      snapshot={snapshot}
      toast={toast}
      onDismissToast={dismissToast}
    >
      <TransfersView
        storeroomStock={snapshot.storeroomStock}
        stockTransfers={snapshot.stockTransfers}
        onIssueTransfer={async (payload) =>
          mutate(
            "/api/hos/procurement/requisitions",
            "POST",
            { action: "issue_transfer", ...payload },
            "Stock issued from central storeroom to destination sub-store."
          )
        }
      />
    </ProcurementShell>
  );
}
