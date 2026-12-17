"use client";

import { useEffect } from "react";
import { Printer, X } from "lucide-react";
import type { InventoryItem, LinenRole, LostFoundItem } from "../types";
import {
  canClaimItem,
  canDispose,
  canVerifyVault,
  getRetention,
  getStatusBadgeClasses,
  isManagerQA,
} from "../lib/linen-engine";

interface DetailInspectorProps {
  activeTab: "lostfound" | "inventory";
  activeRole: LinenRole;
  systemDate: string;
  selectedLf: LostFoundItem | null;
  selectedInv: InventoryItem | null;
  lfModalOpen?: boolean;
  onCloseLfModal?: () => void;
  managerOverrideEnabled: boolean;
  mutating: boolean;
  onToggleManagerOverride: (val: boolean) => void;
  onVerifyVault: (id: string) => void;
  onMarkNotified: (id: string) => void;
  onOpenClaim: (id: string) => void;
  onMarkShipped: (id: string) => void;
  onDisposeItem: (id: string) => void;
  onOpenReceipt: (id: string) => void;
  onOpenStockAudit: (sku: string) => void;
  onTriggerReorder: (sku: string) => void;
  onReceiveRestock: (sku: string) => void;
}

export function DetailInspector({
  activeTab,
  activeRole,
  systemDate,
  selectedLf,
  selectedInv,
  lfModalOpen = false,
  onCloseLfModal,
  managerOverrideEnabled,
  mutating,
  onToggleManagerOverride,
  onVerifyVault,
  onMarkNotified,
  onOpenClaim,
  onMarkShipped,
  onDisposeItem,
  onOpenReceipt,
  onOpenStockAudit,
  onTriggerReorder,
  onReceiveRestock,
}: DetailInspectorProps) {
  useEffect(() => {
    if (activeTab !== "lostfound" || !lfModalOpen || !selectedLf || !onCloseLfModal) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseLfModal();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeTab, lfModalOpen, selectedLf, onCloseLfModal]);

  if (activeTab === "lostfound") {
    if (!lfModalOpen || !selectedLf) {
      return null;
    }

    const ret = getRetention(selectedLf.foundDate, systemDate);
    const isClosed = ["Claimed", "Shipped", "Disposed"].includes(
      selectedLf.status
    );
    const needsVaultFirst = selectedLf.highValue && !selectedLf.vaultVerified;
    const disposeAllowed =
      !isClosed &&
      ((ret.isOverdue && canDispose(activeRole)) ||
        (!ret.isOverdue && isManagerQA(activeRole) && managerOverrideEnabled));

    return (
      <div
        onClick={(e) => {
          if (e.target === e.currentTarget && onCloseLfModal) {
            onCloseLfModal();
          }
        }}
        className="fixed inset-0 bg-slate-950/45 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200"
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Lost & Found ${selectedLf.id}`}
          className="bg-card text-card-foreground rounded-2xl border border-border max-w-md w-full p-5 space-y-4 shadow-2xl max-h-[92vh] overflow-y-auto animate-in fade-in zoom-in-95 duration-200 ease-out"
        >
          <div className="flex items-start justify-between gap-3 border-b border-border pb-3.5">
            <div className="min-w-0">
              <span className="font-mono text-xs font-bold text-[#1a68ff] dark:text-blue-400">
                {selectedLf.id}
              </span>
              <h3 className="text-base font-bold text-foreground mt-0.5 leading-snug break-words">
                {selectedLf.description}
              </h3>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border whitespace-nowrap ${getStatusBadgeClasses(
                  selectedLf.status
                )}`}
              >
                {selectedLf.status}
              </span>
              {onCloseLfModal ? (
                <button
                  type="button"
                  onClick={onCloseLfModal}
                  aria-label="Close custody modal"
                  className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              ) : null}
            </div>
          </div>

          {selectedLf.photoUrl ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={selectedLf.photoUrl}
              alt={selectedLf.description}
              className="w-full h-36 object-cover rounded-xl border border-border bg-muted"
            />
          ) : (
            <div className="rounded-xl bg-muted/60 border border-border py-10 px-4 flex items-center justify-center">
              <span className="text-2xl font-extrabold text-foreground/75 tracking-tight">
                {selectedLf.id}
              </span>
            </div>
          )}

        <div className="bg-muted/40 rounded-lg p-3 border border-border space-y-1.5 text-xs">
          <div className="flex justify-between gap-2">
            <span className="text-muted-foreground">Location:</span>
            <span className="font-semibold text-foreground text-right">
              {selectedLf.location} ({selectedLf.locationType})
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-muted-foreground">Guest Link:</span>
            <span className="font-semibold text-foreground text-right">
              {selectedLf.guestName
                ? `${selectedLf.guestName} (${selectedLf.guestId})`
                : "None (Public Area)"}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-muted-foreground">Storage:</span>
            <span className="font-semibold text-foreground text-right">
              {selectedLf.storageBin}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-muted-foreground">Finder ID:</span>
            <span className="font-mono text-foreground">
              {selectedLf.finderId}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-muted-foreground">Retention Eligible:</span>
            <span
              className={`font-mono ${
                ret.isOverdue
                  ? "text-rose-600 dark:text-rose-400 font-semibold"
                  : "text-foreground"
              }`}
            >
              {ret.eligibleDate}
            </span>
          </div>
        </div>

        {selectedLf.highValue && !selectedLf.vaultVerified && !isClosed ? (
          <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 space-y-2 text-xs">
            <div className="font-semibold text-amber-900 dark:text-amber-200">
              High-Value Vault Verification Required
            </div>
            <button
              type="button"
              disabled={mutating || !canVerifyVault(activeRole)}
              onClick={() => onVerifyVault(selectedLf.id)}
              className={`w-full py-1.5 px-3 rounded-lg font-semibold transition ${
                canVerifyVault(activeRole)
                  ? "bg-amber-600 hover:bg-amber-700 text-white"
                  : "bg-muted text-muted-foreground cursor-not-allowed"
              }`}
            >
              Verify Vault Custody
            </button>
          </div>
        ) : null}

        <div className="space-y-2 text-xs">
          {!isClosed ? (
            <>
              <div className="grid grid-cols-2 gap-2">
                {selectedLf.status === "Logged / Stored" &&
                selectedLf.guestId ? (
                  <button
                    type="button"
                    disabled={mutating}
                    onClick={() => onMarkNotified(selectedLf.id)}
                    className="col-span-2 py-1.5 px-3 rounded-lg font-semibold bg-card border border-border text-foreground hover:bg-muted transition"
                  >
                    Mark Guest Notified
                  </button>
                ) : null}
                <button
                  type="button"
                  disabled={
                    mutating || !canClaimItem(activeRole) || needsVaultFirst
                  }
                  onClick={() => onOpenClaim(selectedLf.id)}
                  className={`py-1.5 px-3 rounded-lg font-semibold transition ${
                    canClaimItem(activeRole) && !needsVaultFirst
                      ? "bg-[#1a68ff] hover:bg-[#1557d6] text-white"
                      : "bg-muted text-muted-foreground cursor-not-allowed"
                  }`}
                >
                  Mark Claimed
                </button>
                <button
                  type="button"
                  disabled={
                    mutating || !canClaimItem(activeRole) || needsVaultFirst
                  }
                  onClick={() => onMarkShipped(selectedLf.id)}
                  className={`py-1.5 px-3 rounded-lg font-semibold transition ${
                    canClaimItem(activeRole) && !needsVaultFirst
                      ? "bg-card border border-border text-foreground hover:bg-muted"
                      : "bg-muted text-muted-foreground cursor-not-allowed"
                  }`}
                >
                  Mark Shipped
                </button>
              </div>

              {!ret.isOverdue && isManagerQA(activeRole) ? (
                <label className="flex items-start gap-2 pt-1 text-rose-700 dark:text-rose-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={managerOverrideEnabled}
                    onChange={(e) => onToggleManagerOverride(e.target.checked)}
                    className="mt-0.5 rounded text-rose-600"
                  />
                  <span>
                    Manager / QA Override: Allow disposal before{" "}
                    {ret.eligibleDate}
                  </span>
                </label>
              ) : null}

              <button
                type="button"
                disabled={mutating || !disposeAllowed}
                onClick={() => onDisposeItem(selectedLf.id)}
                className={`w-full py-1.5 px-3 rounded-lg font-semibold transition ${
                  disposeAllowed
                    ? "bg-rose-600 hover:bg-rose-700 text-white"
                    : "bg-muted text-muted-foreground cursor-not-allowed"
                }`}
              >
                Dispose / Donate
              </button>
            </>
          ) : selectedLf.status === "Claimed" ? (
            <button
              type="button"
              onClick={() => onOpenReceipt(selectedLf.id)}
              className="w-full py-2.5 px-4 rounded-xl font-semibold bg-[#009966] hover:bg-[#008055] text-white text-xs shadow-sm transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>View / Print Claim Receipt</span>
            </button>
          ) : (
            <p className="text-muted-foreground italic">
              Custody closed ({selectedLf.status}).
            </p>
          )}
        </div>

        <div className="pt-3 border-t border-border">
          <span className="block text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-2">
            Custody Audit Log
          </span>
          <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
            {selectedLf.auditLog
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
        </div>
      </div>
    );
  }

  if (!selectedInv) {
    return (
      <aside className="xl:col-span-4 border border-border rounded-xl bg-card text-card-foreground p-4 sticky top-20">
        <p className="text-xs text-muted-foreground text-center py-10">
          Select an inventory item to inspect stock and audit trail.
        </p>
      </aside>
    );
  }

  return (
    <aside className="xl:col-span-4 border border-border rounded-xl bg-card text-card-foreground p-4 sticky top-20 space-y-4">
      <div className="flex items-start justify-between gap-2 border-b border-border pb-3">
        <div>
          <span className="font-mono text-[11px] font-bold text-[#1a68ff] dark:text-blue-400">
            {selectedInv.sku} • {selectedInv.category}
          </span>
          <h3 className="text-sm font-bold text-foreground mt-0.5">
            {selectedInv.name}
          </h3>
        </div>
        <span
          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap shrink-0 ${getStatusBadgeClasses(
            selectedInv.status
          )}`}
        >
          {selectedInv.status}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2 text-center bg-muted/40 p-3 rounded-lg border border-border">
        <div>
          <div className="text-[11px] text-muted-foreground">Clean</div>
          <div className="text-base font-bold text-foreground tabular-nums">
            {selectedInv.cleanStock}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-muted-foreground">Soiled</div>
          <div className="text-base font-bold text-amber-700 dark:text-amber-400 tabular-nums">
            {selectedInv.category === "Linens" ? selectedInv.soiledStock : "—"}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-muted-foreground">Par Level</div>
          <div className="text-base font-bold text-[#1a68ff] dark:text-blue-400 tabular-nums">
            {selectedInv.parLevel}
          </div>
        </div>
      </div>

      <div className="space-y-2 text-xs">
        <button
          type="button"
          onClick={() => onOpenStockAudit(selectedInv.sku)}
          className="w-full py-1.5 px-3 rounded-lg font-semibold bg-card border border-border text-foreground hover:bg-muted transition"
        >
          Stock Audit / Adjustment
        </button>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={
              mutating || selectedInv.cleanStock >= selectedInv.parLevel
            }
            onClick={() => onTriggerReorder(selectedInv.sku)}
            className={`py-1.5 px-3 rounded-lg font-semibold transition ${
              selectedInv.cleanStock < selectedInv.parLevel
                ? "bg-[#1a68ff] hover:bg-[#1557d6] text-white"
                : "bg-muted text-muted-foreground cursor-not-allowed"
            }`}
          >
            Trigger Reorder
          </button>
          <button
            type="button"
            disabled={mutating}
            onClick={() => onReceiveRestock(selectedInv.sku)}
            className="py-1.5 px-3 rounded-lg font-semibold bg-emerald-600 hover:bg-emerald-700 text-white transition"
          >
            Receive Restock
          </button>
        </div>
      </div>

      <div className="pt-3 border-t border-border">
        <span className="block text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-2">
          Stock Audit Trail
        </span>
        <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
          {selectedInv.auditLog
            .slice()
            .reverse()
            .map((log, idx) => (
              <div
                key={`${log.timestamp}-${idx}`}
                className="p-2 rounded-lg bg-muted/40 border border-border text-[11px]"
              >
                <div className="flex justify-between font-semibold text-foreground">
                  <span>{log.change}</span>
                  <span className="text-muted-foreground font-normal">
                    {log.timestamp}
                  </span>
                </div>
                <div className="text-muted-foreground">
                  {log.actor} — {log.note}
                </div>
              </div>
            ))}
        </div>
      </div>
    </aside>
  );
}
