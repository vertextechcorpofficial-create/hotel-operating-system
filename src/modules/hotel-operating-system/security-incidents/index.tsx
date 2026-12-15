"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  FileWarning,
  IdCard,
  Radar,
  ShieldAlert,
  UserX,
} from "lucide-react";
import { IncidentsTab } from "./components/IncidentsTab";
import { broadcastHosSync, useHosAutoSync } from "./lib/use-auto-sync";
import { PatrolRoundsTab } from "./components/PatrolRoundsTab";
import { VisitorPassesTab } from "./components/VisitorPassesTab";
import { WatchlistTab } from "./components/WatchlistTab";
import type {
  IncidentCategory,
  IncidentSeverity,
  PatrolScanStatus,
  SecurityIncident,
  SecurityModuleSnapshot,
  VisitorIdType,
  VisitorType,
} from "./types";

interface ModuleProps {
  initialSnapshot: SecurityModuleSnapshot;
}

function useToast() {
  const [toast, setToast] = useState<{
    message: string;
    tone: "success" | "error" | "info";
  } | null>(null);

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

  return { toast, notify };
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

/**
 * Sub-Module 1: Visitor & Contractor Control (/hos/visitor-control)
 * Tabs: Visitor & Contractor Passes | Do-Not-Rent Watchlist
 */
export function VisitorControlModule({ initialSnapshot }: ModuleProps) {
  const [snapshot, setSnapshot] =
    useState<SecurityModuleSnapshot>(initialSnapshot);
  const [activeTab, setActiveTab] = useState<"visitors" | "watchlist">(
    "visitors"
  );
  const { toast, notify } = useToast();

  const fetchVisitors = useCallback(async (notifySiblings = false) => {
    try {
      const res = await fetch("/api/hos/security/visitors", { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json();
      if (json.success && json.data) {
        setSnapshot((prev) => ({
          ...prev,
          visitorPasses: json.data.visitorPasses,
          watchlistGuests: json.data.watchlistGuests,
          rooms: json.data.rooms ?? prev.rooms,
          overdueVisitorCount: json.data.visitorPasses.filter(
            (p: { status: string }) => p.status === "overdue"
          ).length,
        }));
        if (notifySiblings) {
          broadcastHosSync("security");
        }
      }
    } catch {
      // Ignore background sync errors
    }
  }, []);

  const refreshVisitors = useCallback(async () => {
    await fetchVisitors(true);
  }, [fetchVisitors]);

  useHosAutoSync(["security"], () => fetchVisitors(false));

  async function handleIssuePass(payload: {
    visitorName: string;
    visitorType: VisitorType;
    idType: VisitorIdType;
    idLast4: string;
    visitingRoomId: number | null;
    visitingRoomNumber: string | null;
    hostName: string;
    purpose: string;
    expectedOutAt: string;
  }): Promise<boolean> {
    const res = await fetch("/api/hos/security/visitors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "issue_pass", ...payload }),
    });
    const json = await res.json();
    if (!res.ok) {
      notify(json.error || "Failed to issue visitor pass.", "error");
      return false;
    }
    await refreshVisitors();
    notify(`Issued pass ${json.data.passCode} for ${payload.visitorName}.`);
    return true;
  }

  async function handleCheckOutPass(passId: number) {
    const res = await fetch("/api/hos/security/visitors", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "checkout_pass", passId }),
    });
    const json = await res.json();
    if (!res.ok) {
      notify(json.error || "Failed to check out visitor.", "error");
      return;
    }
    await refreshVisitors();
    notify(`Visitor pass ${json.data.passCode} checked out.`);
  }

  async function handleFlagGuest(payload: {
    guestId?: number;
    fullName?: string;
    email?: string;
    phone?: string;
    lastRoomNumber?: string | null;
    securityNote: string;
  }): Promise<boolean> {
    const res = await fetch("/api/hos/security/visitors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "flag_dnr", ...payload }),
    });
    const json = await res.json();
    if (!res.ok) {
      notify(json.error || "Failed to flag guest profile.", "error");
      return false;
    }
    await refreshVisitors();
    notify("Guest profile added to Do-Not-Rent Watchlist.");
    return true;
  }

  async function handleClearDnr(guestId: number) {
    const res = await fetch("/api/hos/security/visitors", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "clear_dnr", guestId }),
    });
    const json = await res.json();
    if (!res.ok) {
      notify(json.error || "Failed to clear watchlist flag.", "error");
      return;
    }
    await refreshVisitors();
    notify("Do-Not-Rent flag cleared.", "info");
  }

  async function handleOverrideCheckIn(payload: {
    guestId: number;
    managerPin: string;
    reason: string;
  }): Promise<boolean> {
    const res = await fetch("/api/hos/security/visitors", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "override_checkin", ...payload }),
    });
    const json = await res.json();
    if (!res.ok) {
      notify(json.error || "Failed to authorize override.", "error");
      return false;
    }
    notify(
      `Check-in override logged (${json.data.id}) by ${json.data.authorizedBy}.`,
      "info"
    );
    return true;
  }

  const dnrCount = snapshot.watchlistGuests.filter((g) => g.doNotRent).length;

  return (
    <div className="max-w-[1600px] w-full mx-auto space-y-6 pb-8">
      {snapshot.overdueVisitorCount > 0 && (
        <div className="rounded-2xl border border-rose-200 dark:border-rose-900 bg-rose-50/80 dark:bg-rose-950/30 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5 text-rose-800 dark:text-rose-200 font-semibold">
            <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
            <span>
              Curfew Alert: {snapshot.overdueVisitorCount} visitor pass(es) past
              22:00 curfew.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab("visitors")}
            className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer"
          >
            Review Overdue Passes
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 border-b border-border pb-3">
        <button
          type="button"
          onClick={() => setActiveTab("visitors")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
            activeTab === "visitors"
              ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 shadow-xs"
              : "bg-card border border-border text-muted-foreground hover:text-foreground"
          }`}
        >
          <IdCard className="w-3.5 h-3.5" />
          <span>Visitor &amp; Contractor Passes</span>
          {snapshot.overdueVisitorCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-500 text-white">
              {snapshot.overdueVisitorCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("watchlist")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
            activeTab === "watchlist"
              ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 shadow-xs"
              : "bg-card border border-border text-muted-foreground hover:text-foreground"
          }`}
        >
          <UserX className="w-3.5 h-3.5" />
          <span>Do-Not-Rent Watchlist</span>
          <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-muted text-foreground">
            {dnrCount}
          </span>
        </button>
      </div>

      {activeTab === "visitors" ? (
        <VisitorPassesTab
          passes={snapshot.visitorPasses}
          rooms={snapshot.rooms}
          onIssuePass={handleIssuePass}
          onCheckOutPass={handleCheckOutPass}
        />
      ) : (
        <WatchlistTab
          guests={snapshot.watchlistGuests}
          canManageWatchlist={snapshot.canManageWatchlistAndClose}
          onFlagGuest={handleFlagGuest}
          onClearDnr={handleClearDnr}
          onOverrideCheckIn={handleOverrideCheckIn}
        />
      )}

      <ToastBanner toast={toast} />
    </div>
  );
}

/**
 * Sub-Module 2: Incident & Patrol Logbook (/hos/security-incidents)
 * Tabs: Incident Reports | Patrol Rounds
 */
export function IncidentPatrolModule({ initialSnapshot }: ModuleProps) {
  const [snapshot, setSnapshot] =
    useState<SecurityModuleSnapshot>(initialSnapshot);
  const [activeTab, setActiveTab] = useState<"incidents" | "patrols">(
    "incidents"
  );
  const { toast, notify } = useToast();

  const fetchIncidents = useCallback(async (notifySiblings = false) => {
    try {
      const res = await fetch("/api/hos/security/incidents", { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        setSnapshot((prev) => ({
          ...prev,
          incidents: json.data,
          criticalOpenCount: json.data.filter(
            (i: SecurityIncident) =>
              i.status !== "closed" &&
              (i.severity === "critical" ||
                i.category === "Medical" ||
                i.category === "Fire/Safety")
          ).length,
        }));
        if (notifySiblings) {
          broadcastHosSync("security");
        }
      }
    } catch {
      // Ignore background sync errors
    }
  }, []);

  const refreshIncidents = useCallback(async () => {
    await fetchIncidents(true);
  }, [fetchIncidents]);

  useHosAutoSync(["security"], () => fetchIncidents(false));

  async function handleFileIncident(payload: {
    category: IncidentCategory;
    severity: IncidentSeverity;
    title: string;
    description: string;
    location: string;
    roomId: number | null;
    roomNumber: string | null;
    reservationId: number | null;
    isConfidential: boolean;
    damageAmount: number | null;
  }): Promise<boolean> {
    const res = await fetch("/api/hos/security/incidents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok) {
      notify(json.error || "Failed to file incident report.", "error");
      return false;
    }
    await refreshIncidents();
    notify(`Incident ${json.data.incidentCode} filed.`);
    return true;
  }

  async function handleIncidentAction(
    incidentId: number,
    payload: Record<string, unknown>
  ): Promise<SecurityIncident | null> {
    const res = await fetch(`/api/hos/security/incidents/${incidentId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok) {
      notify(json.error || "Incident action failed.", "error");
      return null;
    }
    await refreshIncidents();
    notify("Incident updated.");
    return json.data as SecurityIncident;
  }

  async function handleScanCheckpoint(payload: {
    checkpointId: string;
    status: PatrolScanStatus;
    notes: string;
    issueSeverity?: IncidentSeverity;
    issueCategory?: IncidentCategory;
  }): Promise<boolean> {
    const res = await fetch("/api/hos/security/patrols", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "scan_checkpoint", ...payload }),
    });
    const json = await res.json();
    if (!res.ok) {
      notify(json.error || "Failed to log checkpoint scan.", "error");
      return false;
    }
    setSnapshot((prev) => ({
      ...prev,
      checkpoints: json.data.checkpoints,
      patrolLogs: json.data.patrolLogs,
      patrolCompliancePct: json.data.patrolCompliancePct,
    }));
    if (json.data.createdIncident) {
      await refreshIncidents();
      notify(
        `Issue logged & linked to Incident ${json.data.createdIncident.incidentCode}.`,
        "info"
      );
    } else {
      notify("Checkpoint scan recorded (All Clear).");
    }
    return true;
  }

  async function handleResetShift() {
    const res = await fetch("/api/hos/security/patrols", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "reset_shift" }),
    });
    const json = await res.json();
    if (!res.ok) {
      notify(json.error || "Failed to reset shift round.", "error");
      return;
    }
    setSnapshot((prev) => ({
      ...prev,
      checkpoints: json.data.checkpoints,
      patrolLogs: json.data.patrolLogs,
      patrolCompliancePct: json.data.patrolCompliancePct,
    }));
    notify("New shift patrol round started.", "info");
  }

  const openIncidentsCount = snapshot.incidents.filter(
    (i) => i.status !== "closed"
  ).length;

  return (
    <div className="max-w-[1600px] w-full mx-auto space-y-6 pb-8">
      {snapshot.criticalOpenCount > 0 && (
        <div className="rounded-2xl border border-rose-200 dark:border-rose-900 bg-rose-50/80 dark:bg-rose-950/30 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5 text-rose-800 dark:text-rose-200 font-semibold">
            <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
            <span>
              Critical Escalation: {snapshot.criticalOpenCount} open
              critical/medical/safety incident(s) require Duty Manager review.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab("incidents")}
            className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer"
          >
            View Incidents
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 border-b border-border pb-3">
        <button
          type="button"
          onClick={() => setActiveTab("incidents")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
            activeTab === "incidents"
              ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 shadow-xs"
              : "bg-card border border-border text-muted-foreground hover:text-foreground"
          }`}
        >
          <FileWarning className="w-3.5 h-3.5" />
          <span>Incident Reports</span>
          <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
            {openIncidentsCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("patrols")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
            activeTab === "patrols"
              ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 shadow-xs"
              : "bg-card border border-border text-muted-foreground hover:text-foreground"
          }`}
        >
          <Radar className="w-3.5 h-3.5" />
          <span>Patrol Rounds</span>
          <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
            {snapshot.patrolCompliancePct}%
          </span>
        </button>
      </div>

      {activeTab === "incidents" ? (
        <IncidentsTab
          incidents={snapshot.incidents}
          rooms={snapshot.rooms}
          reservations={snapshot.reservations}
          canManageClosuresAndFolio={snapshot.canManageWatchlistAndClose}
          onFileIncident={handleFileIncident}
          onIncidentAction={handleIncidentAction}
        />
      ) : (
        <PatrolRoundsTab
          checkpoints={snapshot.checkpoints}
          patrolLogs={snapshot.patrolLogs}
          compliancePct={snapshot.patrolCompliancePct}
          onScanCheckpoint={handleScanCheckpoint}
          onResetShift={handleResetShift}
        />
      )}

      <ToastBanner toast={toast} />
    </div>
  );
}
