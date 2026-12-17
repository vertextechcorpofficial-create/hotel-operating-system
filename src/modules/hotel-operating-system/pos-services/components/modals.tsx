"use client";

import { useState } from "react";
import { X } from "lucide-react";
import type {
  CatalogItem,
  FolioLedgerEntry,
  PosCategory,
  RoomFolioOption,
  ServiceOrder,
  ShiftLedgerEntry,
  ShiftState,
} from "../types";
import { formatPhp, POS_CATEGORIES } from "../lib/pos-engine";

export function VoidOrderModal({
  order,
  targetAction,
  submitting,
  onClose,
  onConfirm,
}: {
  order: ServiceOrder | null;
  targetAction: "Cancelled" | "Voided";
  submitting: boolean;
  onClose: () => void;
  onConfirm: (orderId: string, reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  if (!order) return null;

  return (
    <div className="fixed inset-0 bg-slate-950/45 backdrop-blur-sm z-50 flex items-center justify-center p-4 no-print animate-in fade-in duration-200">
      <div className="bg-card text-card-foreground rounded-xl border border-border shadow-xl max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95 duration-200 ease-out">
        <div className="px-6 py-4 border-b border-border flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-foreground">
              {targetAction === "Voided"
                ? "Supervisor Void & Refund"
                : "Cancel Order & Reverse Charge"}
            </h2>
            <p className="text-xs text-muted-foreground">
              Posts a reversing entry into{" "}
              {order.settlementType === "room"
                ? "the guest folio"
                : "the active shift drawer"}
              .
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground p-1"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onConfirm(order.id, reason);
          }}
          className="p-6 space-y-4 text-xs"
        >
          <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-900 dark:text-rose-200">
            <strong>{order.id}</strong> ({order.guestName}) • Reversing{" "}
            <strong>-{formatPhp(order.total)}</strong> from{" "}
            <strong>
              {order.settlementType === "room"
                ? order.paymentMode
                : "Shift Drawer"}
            </strong>
            .
          </div>
          <div>
            <label className="block font-semibold text-foreground mb-1">
              Logged Reason (Required for Audit) <span className="text-red-500 dark:text-red-400">*</span>
            </label>
            <textarea
              required
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., Guest cancelled after prep started; duplicate order..."
              className="w-full rounded-lg border border-border bg-background text-foreground px-3 py-2 focus:outline-none focus:border-rose-500"
            />
          </div>
          <div className="pt-3 border-t border-border flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg font-medium text-muted-foreground hover:bg-muted"
            >
              Back
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-lg font-semibold bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-50"
            >
              {submitting
                ? "Processing..."
                : targetAction === "Voided"
                ? "Confirm Void & Reverse"
                : "Confirm Cancellation"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function CatalogItemModal({
  open,
  editItem,
  submitting,
  onClose,
  onSave,
}: {
  open: boolean;
  editItem: CatalogItem | null;
  submitting: boolean;
  onClose: () => void;
  onSave: (payload: {
    editSku?: string;
    name: string;
    category: PosCategory;
    price: number;
    tracked: boolean;
    stock: number | null;
    active: boolean;
  }) => void;
}) {
  const [name, setName] = useState(editItem?.name || "");
  const [category, setCategory] = useState<PosCategory>(
    editItem?.category || "Room Service Meals"
  );
  const [price, setPrice] = useState<number | "">(editItem?.price ?? 350);
  const [tracked, setTracked] = useState(editItem?.tracked ?? true);
  const [stock, setStock] = useState<number | "">(editItem?.stock ?? 20);
  const [active, setActive] = useState(editItem?.active ?? true);

  if (!open) return null;

  return (
    <div className="fixed inset-0 bg-slate-950/45 backdrop-blur-sm z-50 flex items-center justify-center p-4 no-print animate-in fade-in duration-200">
      <div className="bg-card text-card-foreground rounded-xl border border-border shadow-xl max-w-lg w-full overflow-hidden animate-in fade-in zoom-in-95 duration-200 ease-out">
        <div className="px-6 py-4 border-b border-border flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-foreground">
              {editItem
                ? `Edit ${editItem.sku} — ${editItem.name}`
                : "Add New Catalog Item"}
            </h2>
            <p className="text-xs text-muted-foreground">
              Manage service catalog pricing, stock, and availability.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground p-1"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSave({
              editSku: editItem?.sku,
              name,
              category,
              price: Math.max(1, Number(price) || 1),
              tracked,
              stock: tracked ? Math.max(0, Number(stock) || 0) : null,
              active,
            });
          }}
          className="p-6 space-y-4 text-xs"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold text-foreground mb-1">
                Item Name <span className="text-red-500 dark:text-red-400">*</span>
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Crispy Pata Platter"
                className="w-full rounded-lg border border-border bg-background text-foreground px-3 py-2 focus:outline-none focus:border-[#1a68ff]"
              />
            </div>
            <div>
              <label className="block font-semibold text-foreground mb-1">
                Category <span className="text-red-500 dark:text-red-400">*</span>
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as PosCategory)}
                className="w-full rounded-lg border border-border bg-background text-foreground px-3 py-2 focus:outline-none focus:border-[#1a68ff] dark:[&>option]:bg-card dark:[&>option]:text-foreground"
              >
                {POS_CATEGORIES.filter((c) => c !== "All").map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block font-semibold text-foreground mb-1">
                Unit Price (₱) <span className="text-red-500 dark:text-red-400">*</span>
              </label>
              <input
                type="number"
                required
                min={1}
                max={500000}
                value={price}
                onChange={(e) => {
                  const raw = e.target.value.replace(/\D/g, "").slice(0, 6);
                  setPrice(raw === "" ? "" : Math.min(500000, Number(raw)));
                }}
                className="w-full rounded-lg border border-border bg-background text-foreground px-3 py-2 font-semibold focus:outline-none focus:border-[#1a68ff]"
              />
            </div>
            <div>
              <label className="block font-semibold text-foreground mb-1">
                Tracking Type
              </label>
              <select
                value={String(tracked)}
                onChange={(e) => setTracked(e.target.value === "true")}
                className="w-full rounded-lg border border-border bg-background text-foreground px-3 py-2 focus:outline-none focus:border-[#1a68ff] dark:[&>option]:bg-card dark:[&>option]:text-foreground"
              >
                <option value="true">Tracked Stock</option>
                <option value="false">Service (Unlimited)</option>
              </select>
            </div>
            {tracked ? (
              <div>
                <label className="block font-semibold text-foreground mb-1">
                  Stock Qty
                </label>
                <input
                  type="number"
                  min={0}
                  max={10000}
                  value={stock}
                  onChange={(e) => {
                    const raw = e.target.value.replace(/\D/g, "").slice(0, 5);
                    setStock(raw === "" ? "" : Math.min(10000, Number(raw)));
                  }}
                  className="w-full rounded-lg border border-border bg-background text-foreground px-3 py-2 focus:outline-none focus:border-[#1a68ff]"
                />
              </div>
            ) : null}
          </div>
          <label className="inline-flex items-center gap-2 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={active}
              onChange={(e) => setActive(e.target.checked)}
              className="rounded text-[#1a68ff]"
            />
            <span className="font-medium text-foreground">
              Active (Orderable in POS)
            </span>
          </label>
          <div className="pt-3 border-t border-border flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg font-medium text-muted-foreground hover:bg-muted"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-lg font-semibold bg-[#1a68ff] text-white hover:bg-[#1557d6] disabled:opacity-50"
            >
              {submitting ? "Saving..." : "Save Catalog Item"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function FoliosModal({
  open,
  rooms,
  folioItems,
  onClose,
}: {
  open: boolean;
  rooms: RoomFolioOption[];
  folioItems: FolioLedgerEntry[];
  onClose: () => void;
}) {
  const [filterFolio, setFilterFolio] = useState("ALL");
  if (!open) return null;

  const activeRooms = rooms.filter((r) => r.folioId);
  const list =
    filterFolio === "ALL"
      ? folioItems
      : folioItems.filter((f) => f.folioId === filterFolio);
  const balance = list.reduce((s, f) => s + f.amount, 0);

  return (
    <div className="fixed inset-0 bg-slate-950/45 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto no-print animate-in fade-in duration-200">
      <div className="bg-card text-card-foreground rounded-xl border border-border shadow-xl max-w-3xl w-full overflow-hidden my-8 animate-in fade-in zoom-in-95 duration-200 ease-out">
        <div className="px-6 py-4 border-b border-border flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-foreground">
              Billing &amp; Guest Folios
            </h2>
            <p className="text-xs text-muted-foreground">
              Inspect itemized POS room charges and void reversals.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground p-1"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 space-y-4 text-xs max-h-[80vh] overflow-y-auto">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-muted/40 p-3.5 rounded-lg border border-border">
            <div className="flex items-center gap-2 flex-1">
              <label className="font-semibold text-foreground whitespace-nowrap">
                Select Folio:
              </label>
              <select
                value={filterFolio}
                onChange={(e) => setFilterFolio(e.target.value)}
                className="flex-1 rounded-lg border border-border bg-background text-foreground px-3 py-1.5 text-xs focus:outline-none focus:border-[#1a68ff] dark:[&>option]:bg-card dark:[&>option]:text-foreground"
              >
                <option value="ALL">All Room Folios</option>
                {activeRooms.map((r) => (
                  <option key={r.folioId} value={r.folioId!}>
                    Room {r.room} — {r.guest} (#{r.folioId})
                  </option>
                ))}
              </select>
            </div>
            <div className="text-right tabular-nums">
              <span className="text-muted-foreground block text-[11px]">
                Running POS Folio Balance
              </span>
              <span className="text-base font-bold text-[#1a68ff] dark:text-blue-400">
                {formatPhp(balance)}
              </span>
            </div>
          </div>

          <div className="border border-border rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-left border-collapse">
                <thead>
                  <tr className="bg-muted/60 border-b border-border text-muted-foreground font-semibold whitespace-nowrap">
                    <th className="py-2.5 px-3">Entry ID</th>
                    <th className="py-2.5 px-3">Order Ref</th>
                    <th className="py-2.5 px-3">Description</th>
                    <th className="py-2.5 px-3">Timestamp</th>
                    <th className="py-2.5 px-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {list.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="py-8 text-center text-muted-foreground"
                      >
                        No POS charges posted to this folio yet.
                      </td>
                    </tr>
                  ) : (
                    list.map((f) => (
                      <tr
                        key={f.id}
                        className={
                          f.isReversal
                            ? "bg-rose-50/50 dark:bg-rose-950/30"
                            : "hover:bg-muted/40"
                        }
                      >
                        <td
                          className={`py-2.5 px-3 font-mono font-semibold whitespace-nowrap ${
                            f.isReversal
                              ? "text-rose-600 dark:text-rose-400"
                              : "text-[#1a68ff] dark:text-blue-400"
                          }`}
                        >
                          {f.id}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-foreground whitespace-nowrap">
                          {f.orderId} (Rm {f.room})
                        </td>
                        <td className="py-2.5 px-3 text-muted-foreground">
                          {f.description}
                        </td>
                        <td className="py-2.5 px-3 text-muted-foreground whitespace-nowrap">
                          {f.timestamp}
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right font-bold tabular-nums whitespace-nowrap ${
                            f.amount < 0
                              ? "text-rose-600 dark:text-rose-400"
                              : "text-foreground"
                          }`}
                        >
                          {formatPhp(f.amount)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ShiftLedgerModal({
  open,
  shiftState,
  shiftEntries,
  submitting,
  onClose,
  onToggleShift,
}: {
  open: boolean;
  shiftState: ShiftState;
  shiftEntries: ShiftLedgerEntry[];
  submitting: boolean;
  onClose: () => void;
  onToggleShift: () => void;
}) {
  if (!open) return null;
  const netDrawer = shiftEntries.reduce((s, e) => s + e.amount, 0);

  return (
    <div className="fixed inset-0 bg-slate-950/45 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto no-print animate-in fade-in duration-200">
      <div className="bg-card text-card-foreground rounded-xl border border-border shadow-xl max-w-3xl w-full overflow-hidden my-8 animate-in fade-in zoom-in-95 duration-200 ease-out">
        <div className="px-6 py-4 border-b border-border flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-foreground">
              Shift Ledger &amp; Cash Drawer
            </h2>
            <p className="text-xs text-muted-foreground">
              Immediate cash, GCash, and card POS settlements + void refunds.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground p-1"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 space-y-4 text-xs max-h-[80vh] overflow-y-auto">
          <div
            className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
              shiftState.isOpen
                ? "border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/30"
                : "border-rose-200 dark:border-rose-900 bg-rose-50/60 dark:bg-rose-950/30"
            }`}
          >
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono font-bold text-foreground">
                  {shiftState.id}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap ${
                    shiftState.isOpen
                      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200"
                      : "bg-rose-100 text-rose-800 dark:bg-rose-900/60 dark:text-rose-200"
                  }`}
                >
                  {shiftState.isOpen ? "SHIFT OPEN" : "SHIFT CLOSED"}
                </span>
              </div>
              <div className="text-muted-foreground mt-1">
                Cashier: <strong className="text-foreground">{shiftState.cashier}</strong>{" "}
                • Opened: {shiftState.openedAt}
              </div>
            </div>
            <div className="flex items-center gap-4">
              <div className="text-right tabular-nums">
                <span className="text-[11px] text-muted-foreground block">
                  Live Drawer Balance
                </span>
                <span className="text-lg font-bold text-foreground">
                  {formatPhp(netDrawer)}
                </span>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={onToggleShift}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold text-white transition disabled:opacity-50 ${
                  shiftState.isOpen
                    ? "bg-rose-600 hover:bg-rose-700"
                    : "bg-emerald-600 hover:bg-emerald-700"
                }`}
              >
                {shiftState.isOpen ? "Close Shift Drawer" : "Open Shift Drawer"}
              </button>
            </div>
          </div>

          <div className="border border-border rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-left border-collapse">
                <thead>
                  <tr className="bg-muted/60 border-b border-border text-muted-foreground font-semibold whitespace-nowrap">
                    <th className="py-2.5 px-3">Receipt ID</th>
                    <th className="py-2.5 px-3">Order Ref</th>
                    <th className="py-2.5 px-3">Guest / Mode</th>
                    <th className="py-2.5 px-3">Description</th>
                    <th className="py-2.5 px-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {shiftEntries.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="py-8 text-center text-muted-foreground"
                      >
                        No immediate settlements recorded in this shift.
                      </td>
                    </tr>
                  ) : (
                    shiftEntries.map((s) => (
                      <tr
                        key={s.id}
                        className={
                          s.isReversal
                            ? "bg-rose-50/50 dark:bg-rose-950/30"
                            : "hover:bg-muted/40"
                        }
                      >
                        <td
                          className={`py-2.5 px-3 font-mono font-semibold whitespace-nowrap ${
                            s.isReversal
                              ? "text-rose-600 dark:text-rose-400"
                              : "text-emerald-700 dark:text-emerald-400"
                          }`}
                        >
                          {s.id}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-foreground whitespace-nowrap">
                          {s.orderId}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-medium text-foreground">
                            {s.guest}
                          </div>
                          <div className="text-[10px] text-muted-foreground">
                            {s.paymentMode}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-muted-foreground">
                          {s.description}
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right font-bold tabular-nums whitespace-nowrap ${
                            s.amount < 0
                              ? "text-rose-600 dark:text-rose-400"
                              : "text-emerald-700 dark:text-emerald-400"
                          }`}
                        >
                          {formatPhp(s.amount)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function PosReceiptModal({
  order,
  onClose,
}: {
  order: ServiceOrder | null;
  onClose: () => void;
}) {
  if (!order) return null;

  return (
    <div className="fixed inset-0 bg-slate-950/45 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200">
      <div className="bg-card text-card-foreground rounded-xl border border-border shadow-xl max-w-lg w-full overflow-hidden my-8 animate-in fade-in zoom-in-95 duration-200 ease-out">
        <div className="px-6 py-4 border-b border-border flex items-center justify-between no-print">
          <h2 className="text-base font-bold text-foreground">
            POS Receipt &amp; Fulfillment Ticket
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-1.5 rounded-lg bg-[#1a68ff] hover:bg-[#1557d6] text-xs font-semibold text-white"
            >
              Print Ticket
            </button>
            <button
              type="button"
              onClick={onClose}
              className="text-muted-foreground hover:text-foreground p-1"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
        <div className="p-6 space-y-4 text-xs">
          <div className="text-center border-b border-dashed border-border pb-4">
            <div className="font-bold text-sm text-foreground">
              VOS SYNC — HOTEL OPERATIONS SYSTEM
            </div>
            <div className="text-muted-foreground">
              Vertex Technologies Corporation • POS &amp; Room Service
            </div>
            <div className="font-mono text-[11px] text-muted-foreground mt-1">
              Order: {order.id} • {order.createdAt}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 bg-muted/40 p-3 rounded-lg border border-border">
            <div>
              <span className="text-muted-foreground block">
                Guest / Target
              </span>
              <strong className="text-foreground">
                {order.room === "Walk-in" ? "Walk-in" : `Room ${order.room}`} —{" "}
                {order.guestName}
              </strong>
            </div>
            <div>
              <span className="text-muted-foreground block">Settlement</span>
              <strong className="text-foreground">
                {order.paymentMode} ({order.ledgerRef})
              </strong>
            </div>
            <div>
              <span className="text-muted-foreground block">Status</span>
              <strong className="text-foreground">{order.status}</strong>
            </div>
            <div>
              <span className="text-muted-foreground block">Notes</span>
              <span className="text-foreground">{order.notes}</span>
            </div>
          </div>
          <div className="divide-y divide-border border-y border-border">
            {order.items.map((i) => (
              <div
                key={`${i.sku}-${i.unitPrice}`}
                className="py-2 flex justify-between tabular-nums"
              >
                <span className="text-foreground">
                  {i.qty}× {i.name} (@ {formatPhp(i.unitPrice)})
                </span>
                <span className="font-semibold text-foreground">
                  {formatPhp(i.qty * i.unitPrice)}
                </span>
              </div>
            ))}
          </div>
          <div className="space-y-1 tabular-nums">
            <div className="flex justify-between text-muted-foreground">
              <span>Subtotal</span>
              <span>{formatPhp(order.subtotal)}</span>
            </div>
            <div className="flex justify-between text-muted-foreground">
              <span>Service Charge (10%)</span>
              <span>{formatPhp(order.serviceCharge)}</span>
            </div>
            <div className="flex justify-between font-bold text-sm text-foreground pt-1 border-t border-border">
              <span>Grand Total</span>
              <span>{formatPhp(order.total)}</span>
            </div>
          </div>
          {order.reversalRef ? (
            <div className="p-2.5 rounded bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200 text-center font-semibold">
              VOIDED / CANCELLED • Reversal Ref: {order.reversalRef}
            </div>
          ) : null}
          <div className="pt-4 grid grid-cols-2 gap-8 text-[11px] text-muted-foreground">
            <div className="border-t border-border pt-1 text-center">
              Guest Signature
            </div>
            <div className="border-t border-border pt-1 text-center">
              Cashier / Runner
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
