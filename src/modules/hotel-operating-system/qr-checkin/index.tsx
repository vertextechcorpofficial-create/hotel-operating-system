"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Loader2,
  QrCode,
  ScanLine,
} from "lucide-react";
import { toast } from "sonner";
import { GuestPortalTab } from "./components/guest-portal-tab";
import {
  ScannerModal,
  VoucherPreviewModal,
} from "./components/scanner-and-voucher-modals";
import {
  EXPRESS_STEPS,
  getCleanRoomsForType,
  getNextTicketStatus,
  getUpgradeRoomCandidate,
  ID_TYPES,
} from "./lib/qr-engine";
import type {
  PortalDepartment,
  QrReservationRecord,
  QrWorkspaceState,
} from "./types";

type ActiveTab = "desk" | "portal" | "dispatch";

function getBadgeClasses(text: string): string {
  switch (text) {
    case "Confirmed/Arriving":
    case "Early Arrival":
    case "Early Queue":
    case "In Progress":
      return "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800";
    case "Checked In":
    case "Resolved":
      return "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800";
    case "Checked Out":
    case "Expired":
      return "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800";
    case "Routed to Department":
      return "bg-blue-50 text-[#2563EB] border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800";
    default:
      return "bg-muted text-muted-foreground border-border";
  }
}

export default function QrCheckinModule() {
  const [workspace, setWorkspace] = useState<QrWorkspaceState | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [activeTab, setActiveTab] = useState<ActiveTab>("desk");
  const [loadedResId, setLoadedResId] = useState<string | null>(null);
  const [selectedPortalRoom, setSelectedPortalRoom] = useState<string>("501");
  const [portalAuthMap, setPortalAuthMap] = useState<Record<string, boolean>>(
    {}
  );

  // Filters
  const [queueSearch, setQueueSearch] = useState("");
  const [queueStatus, setQueueStatus] = useState("ALL");
  const [deskManualQuery, setDeskManualQuery] = useState("");
  const [dispatchDept, setDispatchDept] = useState("ALL");
  const [dispatchStatus, setDispatchStatus] = useState("ALL");

  // Desk verification form state
  const [idType, setIdType] = useState<string>(ID_TYPES[0]);
  const [idLast4, setIdLast4] = useState("");
  const [idVerified, setIdVerified] = useState(false);
  const [selectedCleanRoom, setSelectedCleanRoom] = useState("");

  // Modals
  const [scannerOpen, setScannerOpen] = useState(false);
  const [voucherResId, setVoucherResId] = useState<string | null>(null);

  const fetchWorkspace = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch("/api/hos/qr-checkin", { cache: "no-store" });
      const json = (await res.json()) as {
        success?: boolean;
        data?: QrWorkspaceState;
        error?: string;
      };
      if (!res.ok || !json.success || !json.data) {
        throw new Error(json.error || "Failed to load QR Express Check-In.");
      }
      setWorkspace(json.data);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : "Failed to load QR Express Check-In."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchWorkspace();
  }, [fetchWorkspace]);

  const resetDeskForm = () => {
    setIdType(ID_TYPES[0]);
    setIdLast4("");
    setIdVerified(false);
    setSelectedCleanRoom("");
  };

  const handleLookup = async (query: string, viaScan: boolean) => {
    const cleaned = query.trim();
    if (!cleaned) {
      toast.error("Enter a confirmation code or signed QR token.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/hos/qr-checkin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "lookup", query: cleaned, viaScan }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        reservationId?: string;
        data?: QrWorkspaceState;
        error?: string;
      };
      if (!res.ok || !json.success || !json.data || !json.reservationId) {
        toast.error(json.error || `No reservation found for "${cleaned}".`);
        return;
      }
      setWorkspace(json.data);
      setLoadedResId(json.reservationId);
      resetDeskForm();
      setScannerOpen(false);
      setActiveTab("desk");
      const found = json.data.reservations.find(
        (r) => r.id === json.reservationId
      );
      if (found) {
        toast.success(
          `${viaScan ? "Scanned" : "Loaded"} ${found.guestName} (${found.id}).`
        );
      }
    } catch {
      toast.error("Network error looking up reservation.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCompleteCheckIn = async (resId: string) => {
    setSubmitting(true);
    try {
      const res = await fetch(
        `/api/hos/qr-checkin/${encodeURIComponent(resId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "complete_checkin",
            roomNumber: selectedCleanRoom,
            idType,
            idLast4: idLast4.trim(),
            idVerified: true,
          }),
        }
      );
      const json = (await res.json()) as {
        success?: boolean;
        data?: QrWorkspaceState;
        error?: string;
      };
      if (!res.ok || !json.success || !json.data) {
        toast.error(json.error || "Failed to complete express check-in.");
        return;
      }
      setWorkspace(json.data);
      resetDeskForm();
      toast.success(
        `Express Check-In completed for ${resId}! Room ${selectedCleanRoom} Portal active.`
      );
    } catch {
      toast.error("Network error completing check-in.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleQueueEarlyArrival = async (resId: string) => {
    setSubmitting(true);
    try {
      const res = await fetch(
        `/api/hos/qr-checkin/${encodeURIComponent(resId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "queue_early_arrival" }),
        }
      );
      const json = (await res.json()) as {
        success?: boolean;
        data?: QrWorkspaceState;
        error?: string;
      };
      if (!res.ok || !json.success || !json.data) {
        toast.error(json.error || "Failed to queue early arrival.");
        return;
      }
      setWorkspace(json.data);
      toast.info(`Added ${resId} to Early-Arrival Priority Queue.`);
    } catch {
      toast.error("Network error updating queue.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpgradeRoom = async (resId: string, targetRoomNumber: string) => {
    setSubmitting(true);
    try {
      const res = await fetch(
        `/api/hos/qr-checkin/${encodeURIComponent(resId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "upgrade_room",
            targetRoomNumber,
          }),
        }
      );
      const json = (await res.json()) as {
        success?: boolean;
        data?: QrWorkspaceState;
        error?: string;
      };
      if (!res.ok || !json.success || !json.data) {
        toast.error(json.error || "Failed to upgrade room.");
        return;
      }
      setWorkspace(json.data);
      setSelectedCleanRoom(targetRoomNumber);
      toast.success(
        `Upgraded ${resId} to Clean Room ${targetRoomNumber}.`
      );
    } catch {
      toast.error("Network error upgrading room.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckout = async (resId: string) => {
    const prevRoom = workspace?.reservations.find(
      (r) => r.id === resId
    )?.assignedRoom;
    setSubmitting(true);
    try {
      const res = await fetch(
        `/api/hos/qr-checkin/${encodeURIComponent(resId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "checkout" }),
        }
      );
      const json = (await res.json()) as {
        success?: boolean;
        data?: QrWorkspaceState;
        error?: string;
      };
      if (!res.ok || !json.success || !json.data) {
        toast.error(json.error || "Failed to check out guest.");
        return;
      }
      setWorkspace(json.data);
      if (prevRoom) {
        setPortalAuthMap((prev) => {
          const next = { ...prev };
          delete next[prevRoom];
          return next;
        });
      }
      toast.warning(
        `Room ${prevRoom || ""} checked out. Guest Portal session immediately revoked.`
      );
    } catch {
      toast.error("Network error checking out guest.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendVoucher = async (resId: string) => {
    setSubmitting(true);
    try {
      const res = await fetch("/api/hos/qr-checkin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "resend_voucher", reservationId: resId }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        message?: string;
        data?: QrWorkspaceState;
        error?: string;
      };
      if (!res.ok || !json.success || !json.data) {
        toast.error(json.error || "Failed to send QR voucher.");
        return;
      }
      setWorkspace(json.data);
      toast.success(json.message || "QR voucher sent via Nodemailer.");
    } catch {
      toast.error("Network error sending QR voucher.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyPortal = async (
    roomNumber: string,
    credential: string
  ): Promise<string | null> => {
    setSubmitting(true);
    try {
      const res = await fetch("/api/hos/qr-checkin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "portal_auth", roomNumber, credential }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        data?: QrWorkspaceState;
        error?: string;
      };
      if (json.data) setWorkspace(json.data);
      if (!res.ok || !json.success) {
        return json.error || "Invalid Last Name or Check-In PIN.";
      }
      setPortalAuthMap((prev) => ({ ...prev, [roomNumber]: true }));
      return null;
    } catch {
      return "Network error verifying credentials.";
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitPortalTicket = async (payload: {
    roomNumber: string;
    dept: PortalDepartment;
    category: string;
    urgency: "Standard" | "High";
    notes: string;
  }): Promise<boolean> => {
    setSubmitting(true);
    try {
      const res = await fetch("/api/hos/qr-checkin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "submit_portal_ticket", ...payload }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        ticket?: { id: string };
        data?: QrWorkspaceState;
        error?: string;
      };
      if (!res.ok || !json.success || !json.data) {
        toast.error(json.error || "Failed to submit portal request.");
        return false;
      }
      setWorkspace(json.data);
      toast.success(
        `Ticket ${json.ticket?.id || ""} dispatched to ${payload.dept}!`
      );
      return true;
    } catch {
      toast.error("Network error submitting portal request.");
      return false;
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdvanceTicket = async (ticketId: string) => {
    setSubmitting(true);
    try {
      const res = await fetch(
        `/api/hos/qr-checkin/${encodeURIComponent(ticketId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "advance_ticket" }),
        }
      );
      const json = (await res.json()) as {
        success?: boolean;
        data?: QrWorkspaceState;
        error?: string;
      };
      if (!res.ok || !json.success || !json.data) {
        toast.error(json.error || "Failed to update ticket.");
        return;
      }
      setWorkspace(json.data);
      toast.info(`Updated ${ticketId} status.`);
    } catch {
      toast.error("Network error updating ticket.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogAudit = (type: string, details: string) => {
    void fetch("/api/hos/qr-checkin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "log_audit", type, details }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { data?: QrWorkspaceState } | null) => {
        if (j?.data) setWorkspace(j.data);
      })
      .catch(() => {});
  };

  if (loading && !workspace) {
    return (
      <div className="flex min-h-[360px] items-center justify-center">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-[#2563EB]" />
          <span>Loading QR Express Check-In &amp; Guest Portal...</span>
        </div>
      </div>
    );
  }

  if (loadError && !workspace) {
    return (
      <div className="max-w-xl mx-auto mt-10 p-6 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-center space-y-3">
        <AlertCircle className="w-6 h-6 text-rose-600 dark:text-rose-400 mx-auto" />
        <h2 className="text-sm font-bold text-rose-900 dark:text-rose-200">
          Failed to Load QR Express Check-In
        </h2>
        <p className="text-xs text-rose-700 dark:text-rose-300">{loadError}</p>
        <button
          type="button"
          onClick={() => void fetchWorkspace()}
          className="px-4 py-2 rounded-lg bg-[#2563EB] text-white text-xs font-semibold cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!workspace) return null;

  const arrivingCount = workspace.reservations.filter(
    (r) => r.status === "Confirmed/Arriving"
  ).length;
  const checkedInCount = workspace.reservations.filter(
    (r) => r.status === "Checked In"
  ).length;
  const openTicketsCount = workspace.dispatchTickets.filter(
    (t) => t.status !== "Resolved"
  ).length;
  const cleanRoomsCount = workspace.roomsInventory.filter(
    (rm) => rm.status === "Inspected / Clean"
  ).length;

  const filteredQueue = workspace.reservations.filter((r) => {
    const q = queueSearch.trim().toLowerCase();
    const matchQ =
      !q ||
      r.guestName.toLowerCase().includes(q) ||
      r.id.toLowerCase().includes(q) ||
      r.qrToken.toLowerCase().includes(q);
    const matchS = queueStatus === "ALL" || r.status === queueStatus;
    return matchQ && matchS;
  });

  const filteredTickets = workspace.dispatchTickets.filter((t) => {
    const matchD = dispatchDept === "ALL" || t.dept === dispatchDept;
    const matchS = dispatchStatus === "ALL" || t.status === dispatchStatus;
    return matchD && matchS;
  });

  const loadedRes: QrReservationRecord | null =
    workspace.reservations.find((r) => r.id === loadedResId) || null;
  const voucherRes: QrReservationRecord | null =
    workspace.reservations.find((r) => r.id === voucherResId) || null;

  const cleanRoomsForLoaded = loadedRes
    ? getCleanRoomsForType(workspace.roomsInventory, loadedRes.roomType)
    : [];
  const upgradeCandidate = loadedRes
    ? getUpgradeRoomCandidate(workspace.roomsInventory, loadedRes.roomType)
    : undefined;

  const canCompleteExpress = Boolean(
    loadedRes &&
      loadedRes.status === "Confirmed/Arriving" &&
      idLast4.trim().length === 4 &&
      idVerified &&
      selectedCleanRoom
  );

  return (
    <div className="max-w-[1440px] w-full mx-auto p-2 sm:p-4 lg:p-6 space-y-6">
      {/* Upper Heading & Primary Scan Button */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-100 text-[#2563EB] dark:bg-blue-950/50 dark:border-blue-800 flex items-center justify-center shrink-0">
              <QrCode className="w-4 h-4" />
            </span>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-foreground">
              QR Express Check-In &amp; Public Guest Portal
            </h1>
            <code className="px-2 py-0.5 rounded bg-muted border border-border font-mono text-[11px] text-muted-foreground">
              {activeTab === "desk"
                ? "/hos/qr-checkin"
                : activeTab === "portal"
                ? `/guest-portal/room-${selectedPortalRoom}`
                : "/hos/housekeeping-dispatch"}
            </code>
          </div>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1">
            Scan signed QR vouchers for rapid ID-verified check-in, manage
            bedside in-room guest portal sessions, and dispatch live
            housekeeping/maintenance requests.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setScannerOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold shadow-xs transition self-start md:self-auto shrink-0 cursor-pointer"
        >
          <ScanLine className="w-4 h-4" />
          <span>Scan Guest QR</span>
        </button>
      </div>

      {/* 4-Card KPI Summary Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-card text-card-foreground rounded-xl border border-border p-4 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">
              Expected Arrivals
            </span>
            <span className="w-7 h-7 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center text-xs font-bold">
              AR
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-foreground font-mono tabular-nums">
              {arrivingCount}
            </span>
            <span className="text-xs text-muted-foreground">
              QR vouchers issued
            </span>
          </div>
          <div className="mt-1.5 text-[11px] text-muted-foreground font-mono">
            reservations_hos
          </div>
        </div>

        <div className="bg-card text-card-foreground rounded-xl border border-border p-4 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">
              QR Express Checked-In
            </span>
            <span className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center text-xs font-bold">
              ✓
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">
              {checkedInCount}
            </span>
            <span className="text-xs text-muted-foreground">ID verified</span>
          </div>
          <div className="mt-1.5 text-[11px] text-muted-foreground">
            Clean rooms assigned
          </div>
        </div>

        <div className="bg-card text-card-foreground rounded-xl border border-border p-4 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">
              Active In-Room Sessions
            </span>
            <span className="w-7 h-7 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-[#2563EB] dark:text-blue-400 flex items-center justify-center text-xs font-bold">
              QR
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-foreground font-mono tabular-nums">
              {checkedInCount}
            </span>
            <span className="text-xs text-muted-foreground">
              PIN / Last Name gated
            </span>
          </div>
          <div className="mt-1.5 text-[11px] text-muted-foreground">
            Auto-revoked on checkout
          </div>
        </div>

        <div className="bg-card text-card-foreground rounded-xl border border-border p-4 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">
              Open Portal Requests
            </span>
            <span className="w-7 h-7 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center text-xs font-bold">
              HK
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-foreground font-mono tabular-nums">
              {openTicketsCount}
            </span>
            <span className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
              {cleanRoomsCount} clean rooms
            </span>
          </div>
          <div className="mt-1.5 text-[11px] text-muted-foreground font-mono">
            /hos/housekeeping-dispatch
          </div>
        </div>
      </section>

      {/* 3-Tab Segmented Navigation */}
      <div className="bg-card rounded-xl border border-border p-1.5 shadow-xs flex flex-wrap items-center gap-1">
        <button
          type="button"
          onClick={() => setActiveTab("desk")}
          className={`px-4 py-2 rounded-lg text-xs transition shrink-0 whitespace-nowrap cursor-pointer ${
            activeTab === "desk"
              ? "font-semibold bg-[#2563EB] text-white shadow-xs"
              : "font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
          }`}
        >
          1. Express Check-In Desk{" "}
          <span className="font-mono opacity-80 ml-1">/hos/qr-checkin</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("portal")}
          className={`px-4 py-2 rounded-lg text-xs transition shrink-0 whitespace-nowrap cursor-pointer ${
            activeTab === "portal"
              ? "font-semibold bg-[#2563EB] text-white shadow-xs"
              : "font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
          }`}
        >
          2. Public In-Room Guest Portal (Mobile View)
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("dispatch")}
          className={`px-4 py-2 rounded-lg text-xs transition shrink-0 whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
            activeTab === "dispatch"
              ? "font-semibold bg-[#2563EB] text-white shadow-xs"
              : "font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
          }`}
        >
          <span>3. Dispatch Queue &amp; Session Audit</span>
          <span className="px-1.5 py-0.5 rounded-full bg-background/20 border border-current/20 font-mono text-[10px] font-bold">
            {openTicketsCount}
          </span>
        </button>
      </div>

      {/* TAB 1: EXPRESS CHECK-IN DESK */}
      {activeTab === "desk" ? (
        <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* LEFT (7/12): Arrivals & QR Voucher Queue */}
          <div className="xl:col-span-7 bg-card text-card-foreground rounded-xl border border-border shadow-xs overflow-hidden">
            <div className="p-4 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-foreground">
                  Arrivals &amp; QR Voucher Queue
                </h2>
                <p className="text-[11px] text-muted-foreground font-mono">
                  reservations_hos · Manila Bayfront Hotel
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={queueSearch}
                  onChange={(e) => setQueueSearch(e.target.value)}
                  placeholder="Search guest, code, token..."
                  className="w-44 sm:w-48 rounded-lg border border-border bg-background px-3 py-1.5 text-xs text-foreground focus:outline-none focus:border-[#2563EB]"
                />
                <select
                  value={queueStatus}
                  onChange={(e) => setQueueStatus(e.target.value)}
                  className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-foreground focus:outline-none focus:border-[#2563EB] dark:[&>option]:bg-card dark:[&>option]:text-foreground"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="Confirmed/Arriving">
                    Confirmed / Arriving
                  </option>
                  <option value="Checked In">Checked In</option>
                  <option value="Checked Out">Checked Out</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[660px]">
                <thead>
                  <tr className="border-b border-border bg-muted/50 text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                    <th className="py-2.5 px-4">Guest &amp; Reservation</th>
                    <th className="py-2.5 px-3">Room / Type</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-xs">
                  {filteredQueue.length === 0 ? (
                    <tr>
                      <td
                        colSpan={4}
                        className="py-10 text-center text-muted-foreground"
                      >
                        No reservations match your filter.
                      </td>
                    </tr>
                  ) : (
                    filteredQueue.map((r) => {
                      const isSel = r.id === loadedResId;
                      const badgeText =
                        r.earlyQueued && r.status === "Confirmed/Arriving"
                          ? "Early Queue"
                          : r.isEarlyArrival &&
                            r.status === "Confirmed/Arriving"
                          ? "Early Arrival"
                          : r.status;
                      return (
                        <tr
                          key={r.id}
                          className={`transition ${
                            isSel
                              ? "bg-blue-50/60 dark:bg-blue-950/30"
                              : "hover:bg-muted/40"
                          }`}
                        >
                          <td className="py-3 px-4">
                            <div className="font-bold text-foreground">
                              {r.guestName}
                            </div>
                            <div className="font-mono text-[11px] text-muted-foreground tabular-nums">
                              {r.id} · {r.qrToken.slice(0, 14)}…
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-medium text-foreground">
                              {r.roomType}
                            </div>
                            <div className="font-mono text-[11px] text-muted-foreground">
                              {r.assignedRoom
                                ? `Room ${r.assignedRoom}`
                                : "Unassigned"}
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${getBadgeClasses(
                                badgeText
                              )}`}
                            >
                              {badgeText}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => void handleLookup(r.id, false)}
                              className="px-2.5 py-1 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[11px] font-semibold transition cursor-pointer"
                            >
                              Load / Verify
                            </button>
                            <button
                              type="button"
                              onClick={() => setVoucherResId(r.id)}
                              className="px-2.5 py-1 rounded-md border border-border bg-background hover:bg-muted text-foreground text-[11px] font-semibold transition cursor-pointer"
                            >
                              Email QR
                            </button>
                            {r.status === "Checked In" ? (
                              <button
                                type="button"
                                disabled={submitting}
                                onClick={() => void handleCheckout(r.id)}
                                className="px-2.5 py-1 rounded-md border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 text-rose-700 dark:text-rose-300 text-[11px] font-semibold transition cursor-pointer"
                              >
                                Check Out
                              </button>
                            ) : null}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* RIGHT (5/12): Verification & Clean-Room Assignment Card */}
          <div className="xl:col-span-5 bg-card text-card-foreground rounded-xl border border-border shadow-xs overflow-hidden sticky top-20">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleLookup(deskManualQuery, false);
              }}
              className="p-4 bg-muted/40 border-b border-border space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-foreground uppercase tracking-wider">
                  Manual Code / Token Lookup
                </span>
                <span className="text-[10px] text-muted-foreground">
                  Camera Fallback
                </span>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={deskManualQuery}
                  onChange={(e) => setDeskManualQuery(e.target.value)}
                  placeholder="RES-2026-8841 or VOS-QR-..."
                  className="flex-1 rounded-lg border border-border bg-background px-3 py-1.5 font-mono text-xs text-foreground focus:outline-none focus:border-[#2563EB]"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-3.5 py-1.5 rounded-lg bg-foreground text-background hover:opacity-90 text-xs font-semibold transition cursor-pointer"
                >
                  Lookup
                </button>
              </div>
            </form>

            <div className="p-5">
              {!loadedRes ? (
                <div className="py-10 text-center space-y-3">
                  <div className="w-11 h-11 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-[#2563EB] dark:text-blue-400 flex items-center justify-center mx-auto font-mono font-bold text-sm">
                    QR
                  </div>
                  <div className="text-sm font-bold text-foreground">
                    No Reservation Loaded
                  </div>
                  <p className="text-xs text-muted-foreground max-w-xs mx-auto">
                    Click <strong>Scan Guest QR</strong>, select a guest from
                    the queue, or enter a confirmation code above.
                  </p>
                </div>
              ) : loadedRes.status !== "Confirmed/Arriving" ? (
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-2 pb-3 border-b border-border">
                    <div>
                      <div className="text-sm font-bold text-foreground">
                        {loadedRes.guestName}
                      </div>
                      <div className="font-mono text-[11px] text-muted-foreground">
                        {loadedRes.id} · {loadedRes.roomType} · Room{" "}
                        {loadedRes.assignedRoom}
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${getBadgeClasses(
                        loadedRes.status
                      )}`}
                    >
                      {loadedRes.status}
                    </span>
                  </div>

                  {loadedRes.status === "Checked Out" ? (
                    <div className="p-3.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-800 dark:text-rose-300">
                      <strong>Check-In Blocked (Expired):</strong> Reservation{" "}
                      {loadedRes.id} is Checked Out. Its QR token (
                      <code className="font-mono">{loadedRes.qrToken}</code>)
                      and Room {loadedRes.assignedRoom} portal session are
                      invalidated.
                    </div>
                  ) : (
                    <div className="p-4 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 space-y-2.5 text-xs">
                      <div className="font-bold text-emerald-900 dark:text-emerald-200">
                        Express Check-In Active — Room {loadedRes.assignedRoom}
                      </div>
                      <div className="font-mono text-emerald-800 dark:text-emerald-300">
                        Guest Portal PIN: <strong>{loadedRes.pin}</strong> ·
                        Stay: {loadedRes.checkIn} → {loadedRes.checkOut}
                      </div>
                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            if (loadedRes.assignedRoom) {
                              setSelectedPortalRoom(loadedRes.assignedRoom);
                            }
                            setActiveTab("portal");
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold cursor-pointer"
                        >
                          Open Guest Portal
                        </button>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => void handleCheckout(loadedRes.id)}
                          className="px-3 py-1.5 rounded-lg border border-rose-300 dark:border-rose-800 bg-background text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/50 font-semibold cursor-pointer"
                        >
                          Check Out Guest
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-4 text-xs">
                  <div className="flex items-start justify-between gap-2 pb-3 border-b border-border">
                    <div>
                      <div className="text-sm font-bold text-foreground">
                        {loadedRes.guestName}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {loadedRes.roomType} ·{" "}
                        <span className="font-mono">
                          {loadedRes.checkIn} → {loadedRes.checkOut}
                        </span>
                      </div>
                      <div className="font-mono text-[11px] text-[#2563EB] dark:text-blue-400 mt-0.5">
                        {loadedRes.qrToken}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setLoadedResId(null);
                        resetDeskForm();
                      }}
                      className="text-muted-foreground hover:text-foreground font-semibold cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>

                  {/* Status Stepper */}
                  <div className="grid grid-cols-4 gap-1.5">
                    {EXPRESS_STEPS.map((st, idx) => {
                      const activeIdx = idVerified
                        ? 2
                        : EXPRESS_STEPS.indexOf(
                            loadedRes.expressStep as (typeof EXPRESS_STEPS)[number]
                          );
                      return (
                        <div
                          key={st}
                          className={`border-t-2 pt-1.5 ${
                            idx <= activeIdx
                              ? "border-[#2563EB] text-foreground"
                              : "border-border text-muted-foreground"
                          }`}
                        >
                          <div className="font-mono text-[10px]">
                            0{idx + 1}
                          </div>
                          <div className="text-[11px] font-semibold truncate">
                            {st}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Step 1: ID Verification */}
                  <div className="space-y-2.5 pt-1">
                    <div className="font-bold text-foreground">
                      1. Staff ID Verification
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-medium text-muted-foreground mb-1">
                          Government ID
                        </label>
                        <select
                          value={idType}
                          onChange={(e) => setIdType(e.target.value)}
                          className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-foreground dark:[&>option]:bg-card dark:[&>option]:text-foreground"
                        >
                          {ID_TYPES.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-muted-foreground mb-1">
                          ID Last 4 Digits *
                        </label>
                        <input
                          type="text"
                          maxLength={4}
                          value={idLast4}
                          onChange={(e) =>
                            setIdLast4(
                              e.target.value
                                .replace(/[^A-Za-z0-9]/g, "")
                                .slice(0, 4)
                            )
                          }
                          placeholder="e.g. 4821"
                          className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 font-mono text-xs text-foreground"
                        />
                      </div>
                    </div>
                    <label className="flex items-center gap-2 cursor-pointer text-foreground">
                      <input
                        type="checkbox"
                        checked={idVerified}
                        onChange={(e) => setIdVerified(e.target.checked)}
                        className="accent-[#2563EB]"
                      />
                      <span>
                        Staff verified physical ID matches{" "}
                        <strong className="font-mono">{loadedRes.id}</strong>
                      </span>
                    </label>
                  </div>

                  {/* Step 2: Clean-Room Assignment */}
                  <div className="space-y-2.5 pt-3 border-t border-border">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-foreground">
                        2. Inspected / Clean Room ({loadedRes.roomType})
                      </span>
                      <span className="font-mono text-[10px] text-muted-foreground">
                        housekeeping-dispatch
                      </span>
                    </div>

                    {cleanRoomsForLoaded.length === 0 ? (
                      <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 space-y-2.5 text-amber-900 dark:text-amber-200">
                        <div className="font-bold">
                          Early Arrival Alert: 0 Clean {loadedRes.roomType}{" "}
                          Rooms Ready
                        </div>
                        <p className="text-[11px] leading-relaxed">
                          All booked-type rooms are Dirty or Occupied. Choose a
                          resolution:
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() =>
                              void handleQueueEarlyArrival(loadedRes.id)
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-background border border-amber-400 hover:bg-amber-100 dark:hover:bg-amber-900/40 text-amber-900 dark:text-amber-200 font-semibold text-[11px] cursor-pointer"
                          >
                            Add to Early-Arrival Priority Queue
                          </button>
                          {upgradeCandidate ? (
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() =>
                                void handleUpgradeRoom(
                                  loadedRes.id,
                                  upgradeCandidate.number
                                )
                              }
                              className="px-2.5 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-[11px] cursor-pointer"
                            >
                              Offer Complimentary Upgrade (Clean Room{" "}
                              {upgradeCandidate.number})
                            </button>
                          ) : null}
                        </div>
                      </div>
                    ) : (
                      <select
                        value={selectedCleanRoom}
                        onChange={(e) => setSelectedCleanRoom(e.target.value)}
                        className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-xs text-foreground focus:outline-none focus:border-[#2563EB] dark:[&>option]:bg-card dark:[&>option]:text-foreground"
                      >
                        <option value="">
                          -- Select Inspected / Clean Room --
                        </option>
                        {cleanRoomsForLoaded.map((rm) => (
                          <option key={rm.number} value={rm.number}>
                            Room {rm.number} — {rm.type} [Inspected / Clean]
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={submitting || !canCompleteExpress}
                    onClick={() => void handleCompleteCheckIn(loadedRes.id)}
                    className="w-full py-2.5 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-muted disabled:text-muted-foreground disabled:cursor-not-allowed text-white font-semibold shadow-xs transition cursor-pointer"
                  >
                    {submitting
                      ? "Activating Room & Portal..."
                      : "Complete Express Check-In & Activate Portal"}
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>
      ) : null}

      {/* TAB 2: PUBLIC IN-ROOM GUEST PORTAL */}
      {activeTab === "portal" ? (
        <GuestPortalTab
          reservations={workspace.reservations}
          dispatchTickets={workspace.dispatchTickets}
          selectedRoom={selectedPortalRoom}
          portalAuthMap={portalAuthMap}
          submitting={submitting}
          onSelectRoom={setSelectedPortalRoom}
          onVerifyPortal={handleVerifyPortal}
          onLockPortal={(rm) =>
            setPortalAuthMap((prev) => {
              const next = { ...prev };
              delete next[rm];
              return next;
            })
          }
          onCheckoutRoom={handleCheckout}
          onSubmitTicket={handleSubmitPortalTicket}
        />
      ) : null}

      {/* TAB 3: DISPATCH QUEUE & SESSION AUDIT */}
      {activeTab === "dispatch" ? (
        <section className="space-y-6">
          <div className="bg-card text-card-foreground rounded-xl border border-border shadow-xs overflow-hidden">
            <div className="p-4 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-foreground">
                  Housekeeping &amp; Maintenance Dispatch Queue
                </h2>
                <p className="text-xs text-muted-foreground font-mono">
                  /hos/housekeeping-dispatch · Syncs live to Guest Portal
                  tracker
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={dispatchDept}
                  onChange={(e) => setDispatchDept(e.target.value)}
                  className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-foreground dark:[&>option]:bg-card dark:[&>option]:text-foreground"
                >
                  <option value="ALL">All Departments</option>
                  <option value="Housekeeping">Housekeeping</option>
                  <option value="Maintenance">Maintenance</option>
                </select>
                <select
                  value={dispatchStatus}
                  onChange={(e) => setDispatchStatus(e.target.value)}
                  className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-foreground dark:[&>option]:bg-card dark:[&>option]:text-foreground"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="Submitted">Submitted</option>
                  <option value="Routed to Department">
                    Routed to Department
                  </option>
                  <option value="In Progress">In Progress</option>
                  <option value="Resolved">Resolved</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[700px]">
                <thead>
                  <tr className="border-b border-border bg-muted/50 text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                    <th className="py-2.5 px-4">Ticket &amp; Room</th>
                    <th className="py-2.5 px-3">Department &amp; Request</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-4 text-right">Workflow Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-xs">
                  {filteredTickets.length === 0 ? (
                    <tr>
                      <td
                        colSpan={4}
                        className="py-8 text-center text-muted-foreground"
                      >
                        No dispatch tickets match your filters.
                      </td>
                    </tr>
                  ) : (
                    filteredTickets.map((t) => {
                      const next = getNextTicketStatus(t.status);
                      return (
                        <tr key={t.id} className="hover:bg-muted/40">
                          <td className="py-3 px-4">
                            <div className="font-mono font-bold text-foreground">
                              {t.id} ·{" "}
                              <span className="text-[#2563EB] dark:text-blue-400">
                                Room {t.room}
                              </span>
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              {t.guestName} · {t.time}
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-bold text-foreground">
                              {t.dept} — {t.category}
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              {t.notes}
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${getBadgeClasses(
                                t.status
                              )}`}
                            >
                              {t.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            {next ? (
                              <button
                                type="button"
                                disabled={submitting}
                                onClick={() => void handleAdvanceTicket(t.id)}
                                className={`px-2.5 py-1 rounded-md text-white text-[11px] font-semibold cursor-pointer ${
                                  next === "Routed to Department"
                                    ? "bg-[#2563EB] hover:bg-[#1D4ED8]"
                                    : next === "In Progress"
                                    ? "bg-amber-600 hover:bg-amber-700"
                                    : "bg-emerald-600 hover:bg-emerald-700"
                                }`}
                              >
                                {next === "Routed to Department"
                                  ? "Route to Dept"
                                  : next === "In Progress"
                                  ? "Start Work"
                                  : "Mark Resolved"}
                              </button>
                            ) : (
                              <span className="text-muted-foreground text-[11px]">
                                Completed
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-card text-card-foreground rounded-xl border border-border shadow-xs overflow-hidden">
            <div className="p-4 border-b border-border flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-foreground">
                  Immutable Security &amp; QR Session Audit Trail
                </h2>
                <p className="text-xs text-muted-foreground">
                  Logs QR issuance, scans, fallback lookups, ID verifications,
                  check-ins, checkouts, and failed PIN attempts.
                </p>
              </div>
              <span className="px-2 py-0.5 rounded bg-muted font-mono text-[11px] font-semibold text-muted-foreground tabular-nums">
                {workspace.auditLogs.length} events
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[660px]">
                <thead>
                  <tr className="border-b border-border bg-muted/50 text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                    <th className="py-2.5 px-4">Timestamp</th>
                    <th className="py-2.5 px-3">Actor</th>
                    <th className="py-2.5 px-3">Event Type</th>
                    <th className="py-2.5 px-4">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-xs">
                  {workspace.auditLogs.map((a) => (
                    <tr key={a.id} className="hover:bg-muted/40">
                      <td className="py-2.5 px-4 font-mono text-[11px] text-muted-foreground whitespace-nowrap tabular-nums">
                        {a.ts}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-foreground whitespace-nowrap">
                        {a.actor}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="px-2 py-0.5 rounded bg-muted font-mono text-[10px] font-semibold text-foreground">
                          {a.type}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-muted-foreground">
                        {a.details}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      ) : null}

      <ScannerModal
        open={scannerOpen}
        reservations={workspace.reservations}
        submitting={submitting}
        onClose={() => setScannerOpen(false)}
        onLookup={handleLookup}
        onLogAudit={handleLogAudit}
      />

      <VoucherPreviewModal
        reservation={voucherRes}
        submitting={submitting}
        onClose={() => setVoucherResId(null)}
        onResend={handleResendVoucher}
      />
    </div>
  );
}
