"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, ShieldAlert } from "lucide-react";
import { broadcastHosSync, useHosAutoSync } from "./lib/use-auto-sync";
import { AuditPoliciesView } from "./components/AuditPoliciesView";
import { ExceptionResolverView } from "./components/ExceptionResolverView";
import { GuidedWizardView } from "./components/GuidedWizardView";
import { HistoryFlashView } from "./components/HistoryFlashView";
import { PostingPreviewView } from "./components/PostingPreviewView";
import type { AuditResolutionAction, NightAuditSnapshot } from "./types";

interface ModuleProps {
  initialSnapshot: NightAuditSnapshot;
}

function useAuditState(initialSnapshot: NightAuditSnapshot) {
  const [snapshot, setSnapshotState] =
    useState<NightAuditSnapshot>(initialSnapshot);
  const [toast, setToast] = useState<{
    message: string;
    tone: "success" | "error" | "info";
  } | null>(null);

  const refreshSnapshot = useCallback(async () => {
    try {
      const res = await fetch("/api/hos/night-audit/preview", {
        cache: "no-store",
      });
      if (!res.ok) return;
      const json = (await res.json()) as {
        success?: boolean;
        data?: NightAuditSnapshot;
      };
      if (json.success && json.data) {
        setSnapshotState(json.data);
      }
    } catch {
      // Ignore background sync errors
    }
  }, []);

  useHosAutoSync(["night-audit"], refreshSnapshot);

  const setSnapshot = useCallback((next: NightAuditSnapshot) => {
    setSnapshotState(next);
    broadcastHosSync("night-audit");
  }, []);

  const notify = useCallback(
    (message: string, tone: "success" | "error" | "info" = "success") => {
      setToast({ message, tone });
    },
    []
  );

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  return { snapshot, setSnapshot, toast, notify };
}

function ToastBanner({
  toast,
}: {
  toast: { message: string; tone: "success" | "error" | "info" } | null;
}) {
  if (!toast) return null;
  return (
    <div
      role="status"
      className={`fixed bottom-5 right-5 z-50 flex items-center gap-2 px-4 py-3 rounded-xl shadow-lg border text-xs font-semibold ${
        toast.tone === "error"
          ? "bg-rose-600 text-white border-rose-500"
          : toast.tone === "info"
          ? "bg-slate-900 text-white border-slate-700"
          : "bg-emerald-600 text-white border-emerald-500"
      }`}
    >
      {toast.tone === "error" && (
        <AlertTriangle className="w-4 h-4 shrink-0" />
      )}
      <span>{toast.message}</span>
    </div>
  );
}

function BlockerBanner({ snapshot }: { snapshot: NightAuditSnapshot }) {
  if (snapshot.openExceptionsCount === 0) return null;
  return (
    <div className="rounded-2xl border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/40 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-900 dark:text-rose-200">
      <div className="flex items-center gap-2">
        <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
        <span>
          <strong>Rollover Blocked for {snapshot.config.currentBusinessDate}:</strong>{" "}
          {snapshot.openExceptionsCount} unresolved exception(s) (open shifts, pending arrivals, or overdue departures) must be cleared before closing.
        </span>
      </div>
      <Link
        href="/hos/night-audit-exceptions"
        className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold"
      >
        Resolve Exceptions
      </Link>
    </div>
  );
}

export function NightAuditWizardModule({ initialSnapshot }: ModuleProps) {
  const router = useRouter();
  const { snapshot, setSnapshot, toast, notify } =
    useAuditState(initialSnapshot);

  async function handleRunDryRun() {
    const res = await fetch("/api/hos/night-audit/preview", { method: "POST" });
    const json = await res.json();
    if (!res.ok) {
      notify(json.error || "Pre-audit scan failed.", "error");
      return;
    }
    setSnapshot(json.data as NightAuditSnapshot);
    notify(
      `Dry-run scan complete for ${json.data.config.currentBusinessDate}.`,
      "info"
    );
  }

  async function handleExecuteRollover(): Promise<boolean> {
    const res = await fetch("/api/hos/night-audit/execute", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "execute_rollover" }),
    });
    const json = await res.json();
    if (!res.ok) {
      notify(json.error || "Rollover blocked.", "error");
      return false;
    }
    setSnapshot(json.data as NightAuditSnapshot);
    notify(
      `Rollover complete! Business date advanced to ${json.nextBusinessDate}.`
    );
    router.push("/hos/night-audit-history");
    return true;
  }

  return (
    <div className="max-w-[1600px] w-full mx-auto space-y-6 pb-8">
      <BlockerBanner snapshot={snapshot} />
      <GuidedWizardView
        snapshot={snapshot}
        onRunDryRun={handleRunDryRun}
        onExecuteRollover={handleExecuteRollover}
      />
      <ToastBanner toast={toast} />
    </div>
  );
}

export function NightAuditExceptionsModule({ initialSnapshot }: ModuleProps) {
  const { snapshot, setSnapshot, toast, notify } =
    useAuditState(initialSnapshot);

  async function handleResolveException(
    exceptionId: number,
    action: AuditResolutionAction
  ) {
    const res = await fetch("/api/hos/night-audit/resolve-exception", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ exceptionId, action }),
    });
    const json = await res.json();
    if (!res.ok) {
      notify(json.error || "Failed to resolve exception.", "error");
      return;
    }
    setSnapshot(json.data as NightAuditSnapshot);
    notify(`Exception resolved (${action.replaceAll("_", " ")}).`);
  }

  return (
    <div className="max-w-[1600px] w-full mx-auto space-y-6 pb-8">
      <BlockerBanner snapshot={snapshot} />
      <ExceptionResolverView
        exceptions={snapshot.exceptions}
        onResolveException={handleResolveException}
      />
      <ToastBanner toast={toast} />
    </div>
  );
}

export function NightAuditPostingsModule({ initialSnapshot }: ModuleProps) {
  const { snapshot, setSnapshot, toast, notify } =
    useAuditState(initialSnapshot);

  async function handlePostAdjustment(payload: {
    reference: string;
    amount: number;
    reason: string;
  }): Promise<boolean> {
    const res = await fetch("/api/hos/night-audit/execute", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "post_adjustment", ...payload }),
    });
    const json = await res.json();
    if (!res.ok) {
      notify(json.error || "Failed to post adjustment.", "error");
      return false;
    }
    setSnapshot(json.data as NightAuditSnapshot);
    notify(
      `Signed adjustment posted to ${json.data.config.currentBusinessDate}.`
    );
    return true;
  }

  return (
    <div className="max-w-[1600px] w-full mx-auto space-y-6 pb-8">
      <BlockerBanner snapshot={snapshot} />
      <PostingPreviewView
        config={snapshot.config}
        preview={snapshot.preview}
        ledgerEntries={snapshot.ledgerEntries}
        onPostAdjustment={handlePostAdjustment}
        onLockedEditAttempt={(code) =>
          notify(
            `Forbidden: Ledger row ${code} is locked by Night Audit. Post a signed reversing adjustment on the current open business date instead.`,
            "error"
          )
        }
      />
      <ToastBanner toast={toast} />
    </div>
  );
}

export function NightAuditHistoryModule({ initialSnapshot }: ModuleProps) {
  const { snapshot, toast, notify } = useAuditState(initialSnapshot);

  return (
    <div className="max-w-[1600px] w-full mx-auto space-y-6 pb-8">
      <BlockerBanner snapshot={snapshot} />
      <HistoryFlashView
        config={snapshot.config}
        runs={snapshot.runs}
        onNotify={notify}
      />
      <ToastBanner toast={toast} />
    </div>
  );
}

export function NightAuditPoliciesModule({ initialSnapshot }: ModuleProps) {
  const { snapshot, setSnapshot, toast, notify } =
    useAuditState(initialSnapshot);

  async function handleSavePolicies(payload: {
    vatPct: number;
    serviceChargePct: number;
    noShowPenaltyFee: number;
    targetCutoff: string;
    flashRecipients: string;
    autoEmailEnabled: boolean;
  }): Promise<boolean> {
    const res = await fetch("/api/hos/night-audit/execute", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "save_policies", ...payload }),
    });
    const json = await res.json();
    if (!res.ok) {
      notify(json.error || "Failed to save policies.", "error");
      return false;
    }
    setSnapshot(json.data as NightAuditSnapshot);
    notify("Audit & Tax policies saved.");
    return true;
  }

  return (
    <div className="max-w-[1600px] w-full mx-auto space-y-6 pb-8">
      <BlockerBanner snapshot={snapshot} />
      <AuditPoliciesView
        config={snapshot.config}
        onSavePolicies={handleSavePolicies}
      />
      <ToastBanner toast={toast} />
    </div>
  );
}
