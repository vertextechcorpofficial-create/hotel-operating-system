import type { PurchaseOrder } from "../types";

export const AUTO_APPROVE_THRESHOLD_PHP = 25000;

export interface PoFinancialSummary {
  subtotal: number;
  tax: number;
  total: number;
  variancePct: number;
  hasVarianceWarning: boolean;
}

export function computePoFinancials(
  po: Pick<PurchaseOrder, "qtyOrdered" | "unitCost" | "lastPaidCost">
): PoFinancialSummary {
  const subtotal = po.qtyOrdered * po.unitCost;
  const tax = Math.round(subtotal * 0.12);
  const total = subtotal + tax;
  const variancePct =
    po.lastPaidCost > 0
      ? Number(
          (((po.unitCost - po.lastPaidCost) / po.lastPaidCost) * 100).toFixed(1)
        )
      : 0;
  return {
    subtotal,
    tax,
    total,
    variancePct,
    hasVarianceWarning: variancePct > 5,
  };
}

export function isPoOverdue(po: PurchaseOrder, todayIso: string): boolean {
  return (
    (po.status === "sent" || po.status === "partially_received") &&
    po.expectedDeliveryDate < todayIso &&
    po.qtyReceived < po.qtyOrdered
  );
}

export function formatPhp(amount: number): string {
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}
