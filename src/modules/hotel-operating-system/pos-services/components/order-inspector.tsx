"use client";

import { ArrowRight, Printer } from "lucide-react";
import type {
  CatalogItem,
  PosRole,
  ServiceOrder,
  ServiceOrderStatus,
} from "../types";
import {
  canCancelOrdered,
  canVoidAfterPrep,
  formatPhp,
  getNextOrderStep,
  getOrderStatusBadgeClasses,
  ORDER_FLOW,
} from "../lib/pos-engine";

interface OrderInspectorProps {
  order: ServiceOrder | null;
  catalog: CatalogItem[];
  activeRole: PosRole;
  mutating: boolean;
  onAdvanceStatus: (orderId: string, nextStep: ServiceOrderStatus) => void;
  onOpenVoid: (orderId: string, targetAction: "Cancelled" | "Voided") => void;
  onOpenReceipt: (orderId: string) => void;
}

export function OrderInspector({
  order,
  catalog,
  activeRole,
  mutating,
  onAdvanceStatus,
  onOpenVoid,
  onOpenReceipt,
}: OrderInspectorProps) {
  if (!order) {
    return (
      <aside className="xl:col-span-5 border border-border rounded-xl bg-card text-card-foreground p-4 sticky top-20">
        <div className="text-center py-10 text-xs text-muted-foreground">
          Select an order from the queue to inspect details and update
          fulfillment status.
        </div>
      </aside>
    );
  }

  const flowIdx = ORDER_FLOW.indexOf(order.status);
  const nextStep = getNextOrderStep(order.status);
  const isReversed = order.status === "Cancelled" || order.status === "Voided";

  return (
    <aside className="xl:col-span-5 border border-border rounded-xl bg-card text-card-foreground p-4 sticky top-20 space-y-4">
      <div className="flex items-start justify-between gap-2 border-b border-border pb-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-bold text-[#1a68ff] dark:text-blue-400">
              {order.id}
            </span>
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap shrink-0 ${getOrderStatusBadgeClasses(
                order.status
              )}`}
            >
              {order.status}
            </span>
          </div>
          <h3 className="text-sm font-bold text-foreground mt-1">
            {order.room === "Walk-in"
              ? "Walk-in Guest"
              : `Room ${order.room}`}{" "}
            — {order.guestName}
          </h3>
          <p className="text-[11px] text-muted-foreground">
            Placed {order.createdAt} • {order.paymentMode} • Ref:{" "}
            <span className="font-mono">{order.ledgerRef}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={() => onOpenReceipt(order.id)}
          title="Print Receipt"
          className="p-2 rounded-lg border border-border text-muted-foreground hover:bg-muted hover:text-foreground shrink-0"
        >
          <Printer className="w-4 h-4" />
        </button>
      </div>

      {!isReversed ? (
        <div className="bg-muted/40 border border-border rounded-lg p-3">
          <div className="flex items-start justify-between gap-1">
            {ORDER_FLOW.map((step, idx) => {
              const done = flowIdx >= idx;
              const current = flowIdx === idx;
              return (
                <div
                  key={step}
                  className="flex-1 flex flex-col items-center text-center gap-1"
                >
                  <div
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold border ${
                      done
                        ? "bg-[#1a68ff] text-white border-[#1a68ff]"
                        : "bg-card text-muted-foreground border-border"
                    }`}
                  >
                    {idx + 1}
                  </div>
                  <span
                    className={`text-[10px] leading-tight ${
                      current
                        ? "font-bold text-[#1a68ff] dark:text-blue-400"
                        : done
                        ? "text-foreground font-medium"
                        : "text-muted-foreground"
                    }`}
                  >
                    {step.replace(" to Room", "")}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-800 dark:text-rose-200">
          <strong>{order.status}</strong> — Reversing ledger entry{" "}
          <span className="font-mono font-bold">{order.reversalRef}</span>{" "}
          posted.
        </div>
      )}

      {nextStep ? (
        <button
          type="button"
          disabled={mutating}
          onClick={() => onAdvanceStatus(order.id, nextStep)}
          className="w-full py-2 px-3 rounded-lg text-xs font-semibold bg-[#1a68ff] hover:bg-[#1557d6] text-white transition shadow-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
        >
          <span>Advance Status → {nextStep}</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      ) : null}

      {order.status === "Ordered" ? (
        <div className="space-y-1.5">
          <button
            type="button"
            disabled={mutating || !canCancelOrdered(activeRole)}
            onClick={() => onOpenVoid(order.id, "Cancelled")}
            className={`w-full py-2 px-3 rounded-lg text-xs font-semibold border transition ${
              canCancelOrdered(activeRole)
                ? "bg-card text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-900 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                : "bg-muted text-muted-foreground border-border cursor-not-allowed"
            }`}
          >
            Cancel Order &amp; Reverse Charge
          </button>
          {!canCancelOrdered(activeRole) ? (
            <p className="text-[11px] text-muted-foreground">
              Kitchen / Runner cannot cancel orders. Switch to Front Desk or
              Manager.
            </p>
          ) : null}
        </div>
      ) : ["Preparing", "Out for Delivery", "Delivered to Room"].includes(
          order.status
        ) ? (
        <div className="space-y-1.5">
          <button
            type="button"
            disabled={mutating || !canVoidAfterPrep(activeRole)}
            onClick={() => onOpenVoid(order.id, "Voided")}
            className={`w-full py-2 px-3 rounded-lg text-xs font-semibold border transition ${
              canVoidAfterPrep(activeRole)
                ? "bg-rose-600 text-white border-rose-600 hover:bg-rose-700"
                : "bg-muted text-muted-foreground border-border cursor-not-allowed"
            }`}
          >
            Supervisor Void &amp; Refund
          </button>
          {!canVoidAfterPrep(activeRole) ? (
            <p className="text-[11px] text-amber-700 dark:text-amber-400">
              Order already in/past preparation. Requires{" "}
              <strong>Manager / Supervisor</strong> role to void.
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="border-t border-border pt-3">
        <span className="block text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-1">
          Order Items
        </span>
        <div className="divide-y divide-border">
          {order.items.map((line) => {
            const liveCat = catalog.find((c) => c.sku === line.sku);
            const priceChanged = liveCat && liveCat.price !== line.unitPrice;
            return (
              <div
                key={`${line.sku}-${line.unitPrice}`}
                className="py-2 flex items-start justify-between gap-2 text-xs"
              >
                <div>
                  <div className="font-medium text-foreground">
                    {line.qty}× {line.name}
                  </div>
                  <div className="text-[11px] text-muted-foreground tabular-nums">
                    @ {formatPhp(line.unitPrice)}
                  </div>
                  {priceChanged ? (
                    <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-[10px] font-semibold">
                      Historical price preserved (Catalog now{" "}
                      {formatPhp(liveCat.price)})
                    </span>
                  ) : null}
                </div>
                <div className="font-semibold text-foreground tabular-nums">
                  {formatPhp(line.qty * line.unitPrice)}
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-2 pt-2 border-t border-border space-y-1 text-xs tabular-nums">
          <div className="flex justify-between text-muted-foreground">
            <span>Subtotal</span>
            <span>{formatPhp(order.subtotal)}</span>
          </div>
          <div className="flex justify-between text-muted-foreground">
            <span>Service Charge (10%)</span>
            <span>{formatPhp(order.serviceCharge)}</span>
          </div>
          <div className="flex justify-between font-bold text-foreground">
            <span>Grand Total</span>
            <span>{formatPhp(order.total)}</span>
          </div>
        </div>

        <div className="mt-2 p-2.5 rounded-lg bg-muted/40 border border-border text-[11px] text-muted-foreground">
          <strong className="text-foreground">Delivery Notes:</strong>{" "}
          {order.notes}
        </div>
      </div>

      <div className="border-t border-border pt-3">
        <span className="block text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-2">
          Custody &amp; Audit History
        </span>
        <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
          {order.auditLog
            .slice()
            .reverse()
            .map((log, idx) => (
              <div
                key={`${log.timestamp}-${idx}`}
                className="p-2 rounded-lg bg-muted/40 border border-border text-[11px]"
              >
                <div className="flex justify-between font-semibold text-foreground">
                  <span>{log.action}</span>
                  <span className="text-muted-foreground font-normal">
                    {log.timestamp}
                  </span>
                </div>
                <div className="text-muted-foreground">
                  {log.actor} — {log.detail}
                </div>
              </div>
            ))}
        </div>
      </div>
    </aside>
  );
}
