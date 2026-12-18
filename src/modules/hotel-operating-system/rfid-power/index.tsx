"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldAlert,
  WifiOff,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { RoomDetailDrawer } from "../room-management/components/room-detail-drawer";
import {
  formatManilaDateTime,
  getDenialAlerts,
} from "../room-management/lib/room-ops-engine";
import type {
  RfidActionResult,
  RoomOpsWorkspace,
} from "../room-management/types";

type RfidTab = "Cards" | "Controllers" | "Alerts" | "Audit log";
type CardFilter = "all" | "active" | "revoked" | "lost" | "expired";
type ControllerFilter = "all" | "relay-on" | "offline";

const REASON_TEXT: Record<string, string> = {
  manual: "Manual",
  checkout: "Checkout",
  room_transfer: "Room transfer",
  expired: "Expired",
  lost_card: "Lost card",
};

function getBadgeStyle(status: string): string {
  switch (status) {
    case "active":
    case "Online":
    case "POWER_ON":
      return "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800";
    case "expired":
      return "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800";
    case "revoked":
    case "lost":
    case "Offline":
    case "DEVICE_OFFLINE":
      return "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800";
    default:
      return "bg-muted text-muted-foreground border-border";
  }
}

export default function RfidPowerModule() {
  const [workspace, setWorkspace] = useState<RoomOpsWorkspace | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [tab, setTab] = useState<RfidTab>("Cards");
  const [selectedRoomId, setSelectedRoomId] = useState<number | null>(null);
  const [cardFilter, setCardFilter] = useState<CardFilter>("all");
  const [controllerFilter, setControllerFilter] =
    useState<ControllerFilter>("all");
  const [eventFilter, setEventFilter] = useState("all");

  const fetchWorkspace = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/hos/rfid-power", { cache: "no-store" });
      const json = (await res.json()) as {
        success?: boolean;
        data?: RoomOpsWorkspace;
        error?: string;
      };
      if (!res.ok || !json.success || !json.data) {
        throw new Error(json.error || "Failed to load RFID & Power Control.");
      }
      setWorkspace(json.data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to load RFID & Power Control."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchWorkspace();
    const params = new URLSearchParams(window.location.search);
    const rm = Number(params.get("room"));
    if (Number.isInteger(rm) && rm > 0) {
      setSelectedRoomId(rm);
    }
  }, [fetchWorkspace]);

  useEffect(() => {
    if (!workspace) return;
    const nextCutoffAt = workspace.rooms.reduce<number | null>((next, room) => {
      if (!room.cutoffAt || room.cutoffAt <= Date.now()) return next;
      return next === null ? room.cutoffAt : Math.min(next, room.cutoffAt);
    }, null);
    if (nextCutoffAt === null) return;
    const timer = window.setTimeout(
      () => void fetchWorkspace(),
      Math.max(0, nextCutoffAt - Date.now() + 50)
    );
    return () => window.clearTimeout(timer);
  }, [workspace, fetchWorkspace]);

  const handleRfidAction = async (
    payload: Record<string, unknown>
  ): Promise<RfidActionResult> => {
    setSubmitting(true);
    try {
      const res = await fetch("/api/hos/rfid-power", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as {
        success?: boolean;
        data?: RoomOpsWorkspace;
        error?: string;
        message?: string;
      };
      if (json.data) setWorkspace(json.data);
      if (!res.ok || !json.success) {
        const message = json.error || "RFID operation failed.";
        return { ok: false, message };
      }
      const message =
        json.message === "RFID & Power state updated." &&
        payload.action === "override_power" &&
        typeof payload.mode === "string"
          ? `Room power set to ${payload.mode.replaceAll("_", " ")}.`
          : json.message || "RFID & Power state updated.";
      return { ok: true, message };
    } catch {
      const message = "Network error updating RFID & Power.";
      return { ok: false, message };
    } finally {
      setSubmitting(false);
    }
  };

  if (loading && !workspace) {
    return (
      <div className="flex min-h-[360px] items-center justify-center">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-[#1a73e8] dark:text-blue-400" />
          <span>Loading RFID &amp; Power Control...</span>
        </div>
      </div>
    );
  }

  if (error && !workspace) {
    return (
      <div className="max-w-xl mx-auto mt-10 p-6 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-center space-y-3">
        <AlertCircle className="w-6 h-6 text-red-600 dark:text-red-400 mx-auto" />
        <h2 className="text-sm font-bold text-red-900 dark:text-red-200">
          Unable to load RFID &amp; Power Control
        </h2>
        <p className="text-xs text-red-700 dark:text-red-300">{error}</p>
        <button
          type="button"
          onClick={() => void fetchWorkspace()}
          className="px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700 cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!workspace) return null;

  const now = Date.now();
  const activeCardsCount = workspace.cards.filter(
    (c) => c.status === "active" && c.validUntil > now
  ).length;
  const isRelayOn = (room: RoomOpsWorkspace["rooms"][number]) =>
    room.online &&
    (room.insertedCardId !== null ||
      room.powerStatus === "POWER_ON" ||
      room.powerStatus === "GRACE_DELAY");
  const relayOnCount = workspace.rooms.filter(isRelayOn).length;
  const offlineCount = workspace.rooms.filter((r) => !r.online).length;
  const denialCount = workspace.logs.filter(
    (l) => l.event === "access_denied"
  ).length;
  // Security alert: 3 or more denied cards on one room within 5 minutes.
  const denialAlerts = getDenialAlerts(workspace.logs, now);
  const cardState = (c: { status: string; validUntil: number }) =>
    c.status === "active" && c.validUntil <= now ? "expired" : c.status;
  const visibleCards = workspace.cards.filter(
    (c) => cardFilter === "all" || cardState(c) === cardFilter
  );
  const visibleControllers = workspace.rooms.filter((room) => {
    if (controllerFilter === "offline") return !room.online;
    if (controllerFilter === "relay-on") return isRelayOn(room);
    return true;
  });
  const logEvents = [...new Set(workspace.logs.map((l) => l.event))].sort();
  const visibleLogs = workspace.logs.filter(
    (l) => eventFilter === "all" || l.event === eventFilter
  );

  const selectedRoom =
    workspace.rooms.find((r) => r.id === selectedRoomId) || null;

  const tabs: { key: RfidTab; label: string; count: number }[] = [
    { key: "Cards", label: "Issued Cards", count: workspace.cards.length },
    { key: "Controllers", label: "Room Controllers", count: workspace.rooms.length },
    { key: "Alerts", label: "Alerts", count: denialAlerts.length },
    { key: "Audit log", label: "Audit Log", count: workspace.logs.length },
  ];

  const showActiveCards = () => {
    setCardFilter("active");
    setTab("Cards");
  };
  const showControllers = (filter: Exclude<ControllerFilter, "all">) => {
    setControllerFilter(filter);
    setTab("Controllers");
  };
  const showAlerts = () => setTab("Alerts");

  const tableWrap = "border border-border rounded-xl overflow-hidden";
  const theadRow =
    "bg-muted/60 border-b border-border text-xs font-semibold text-foreground whitespace-nowrap";
  const rowBtn =
    "px-3 py-1.5 rounded-lg border border-border bg-card hover:bg-muted text-xs font-semibold text-foreground transition cursor-pointer";
  const kpiBase =
    "text-left bg-card text-card-foreground border border-border rounded-xl p-4 shadow-2xs flex items-start justify-between transition cursor-pointer";

  return (
    <div className="max-w-[1440px] w-full mx-auto px-2 sm:px-4 py-2 space-y-6">
      {/* Page Title & Metadata Header (aligned with the other HOS modules) */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-100 dark:border-blue-900 text-[#1a68ff] dark:text-blue-400 flex items-center justify-center">
              <KeyRound className="w-4 h-4" />
            </span>
            <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
              RFID &amp; Power Control
            </h1>
            <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-blue-50 dark:bg-blue-950/50 text-[#1a68ff] dark:text-blue-300 border border-blue-200 dark:border-blue-800">
              {workspace.rooms.length} Rooms • {workspace.cards.length} Cards
            </span>
          </div>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1">
            Simulate guest RFID credentials, in-room power slots, controller
            availability, and audit events.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-center shrink-0 whitespace-nowrap">
          <button
            type="button"
            onClick={() => void fetchWorkspace()}
            className="inline-flex items-center gap-1.5 bg-card hover:bg-muted text-foreground border border-border text-xs font-semibold px-3.5 py-2.5 rounded-xl shadow-2xs transition cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 text-muted-foreground ${
                loading ? "animate-spin" : ""
              }`}
            />
            Refresh
          </button>
          <Link
            href="/hos/room-management"
            className="inline-flex items-center gap-1.5 bg-slate-950 hover:bg-slate-800 dark:bg-[#1a68ff] dark:hover:bg-[#1557d6] text-white text-xs font-semibold px-4 py-2.5 rounded-xl shadow-2xs transition"
          >
            Room Management
          </Link>
        </div>
      </div>

      {/* Controller health banner */}
      {offlineCount > 0 ? (
        <div className="bg-[#fffbeb] dark:bg-amber-950/30 border border-[#fde68a] dark:border-amber-800/60 rounded-xl px-4 py-3 flex flex-wrap items-center gap-3 text-xs">
          <span className="px-2.5 py-0.5 rounded-full whitespace-nowrap shrink-0 bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200 font-semibold border border-amber-300 dark:border-amber-700">
            Simulation
          </span>
          <span className="text-foreground/90">
            {offlineCount} of {workspace.rooms.length} simulated room
            controllers are marked offline. No physical readers, locks, or
            power controllers are connected; simulation state may reset when
            the server restarts.
          </span>
        </div>
      ) : (
        <div className="bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 rounded-xl px-4 py-3 flex flex-wrap items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full whitespace-nowrap shrink-0 bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200 font-semibold border border-emerald-300 dark:border-emerald-700">
            <CheckCircle2 className="w-3 h-3" />
            Simulation
          </span>
          <span className="text-foreground/90">
            Controller status is simulated. No physical readers, locks, or
            power controllers are connected; simulation state may reset when
            the server restarts.
          </span>
        </div>
      )}

      {denialAlerts.length > 0 ? (
        <div
          role="alert"
          className="bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 rounded-xl px-4 py-3 flex flex-wrap items-center gap-3 text-xs"
        >
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full whitespace-nowrap shrink-0 bg-rose-100 dark:bg-rose-900/60 text-rose-800 dark:text-rose-200 font-semibold border border-rose-300 dark:border-rose-700">
            <ShieldAlert className="w-3 h-3" />
            Security alert
          </span>
          <span className="text-foreground/90">
            {denialAlerts
              .map((a) => `Room ${a.roomNumber}: ${a.count} denied cards`)
              .join(" · ")}{" "}
            in the last 5 minutes.
          </span>
          <button
            type="button"
            onClick={showAlerts}
            className="ml-auto font-semibold text-rose-700 dark:text-rose-300 underline cursor-pointer"
          >
            Review now
          </button>
        </div>
      ) : null}

      {/* KPI Cards */}
      <section
        aria-label="KPI Summary"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
      >
        <button
          type="button"
          onClick={showActiveCards}
          className={`${kpiBase} hover:border-[#1a68ff]`}
        >
          <div>
            <span className="text-xs font-semibold text-[#1a68ff] dark:text-blue-400">
              Active Cards
            </span>
            <div className="text-2xl font-bold text-foreground mt-1 tabular-nums">
              {activeCardsCount}
            </div>
            <span className="text-[11px] text-muted-foreground mt-0.5 block">
              Valid and not yet expired
            </span>
          </div>
          <div className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-[#1a68ff] dark:text-blue-400 flex items-center justify-center shrink-0">
            <KeyRound className="w-4 h-4" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => showControllers("relay-on")}
          className={`${kpiBase} hover:border-emerald-500`}
        >
          <div>
            <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              Rooms with relay on
            </span>
            <div className="text-2xl font-bold text-foreground mt-1 tabular-nums">
              {relayOnCount}
            </div>
            <span className="text-[11px] text-muted-foreground mt-0.5 block">
              Open in filtered controller list
            </span>
          </div>
          <div className="w-9 h-9 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Zap className="w-4 h-4" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => showControllers("offline")}
          className={`${kpiBase} hover:border-amber-500`}
        >
          <div>
            <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">
              Offline Controllers
            </span>
            <div className="text-2xl font-bold text-foreground mt-1 tabular-nums">
              {offlineCount}
            </div>
            <span className="text-[11px] text-muted-foreground mt-0.5 block">
              Not reachable right now
            </span>
          </div>
          <div className="w-9 h-9 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <WifiOff className="w-4 h-4" />
          </div>
        </button>

        <button
          type="button"
          onClick={showAlerts}
          className={`${kpiBase} hover:border-rose-500`}
        >
          <div>
            <span className="text-xs font-semibold text-rose-700 dark:text-rose-400">
              Open Alerts
            </span>
            <div className="text-2xl font-bold text-foreground mt-1 tabular-nums">
              {denialAlerts.length}
            </div>
            <span className="text-[11px] text-muted-foreground mt-0.5 block">
              {denialAlerts.length > 0
                ? `${denialCount} denied attempts · review alert list`
                : "No active security alerts"}
            </span>
          </div>
          <div className="w-9 h-9 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-4 h-4" />
          </div>
        </button>
      </section>

      {/* Tabs + content card */}
      <div className="bg-card text-card-foreground rounded-xl border border-border shadow-2xs overflow-hidden">
        <div className="px-5 pt-3 border-b border-border flex items-center justify-between flex-wrap gap-4">
          <nav className="flex space-x-6 overflow-x-auto" aria-label="Tabs">
            {tabs.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`border-b-2 pb-3 text-xs flex items-center gap-2 transition whitespace-nowrap cursor-pointer ${
                  tab === t.key
                    ? "border-[#1a73e8] dark:border-blue-400 font-semibold text-[#1a73e8] dark:text-blue-400"
                    : "border-transparent font-medium text-muted-foreground hover:text-foreground"
                }`}
              >
                <span>{t.label}</span>
                <span
                  className={`text-[11px] px-2 py-0.5 rounded-full font-semibold ${
                    tab === t.key
                      ? "bg-blue-50 dark:bg-blue-950/60 text-[#1a73e8] dark:text-blue-300"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  {t.count}
                </span>
              </button>
            ))}
          </nav>

          <div className="pb-3">
            <select
              value=""
              onChange={(e) => {
                if (e.target.value) setSelectedRoomId(Number(e.target.value));
              }}
              className="rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:outline-none focus:border-[#1a73e8] dark:[color-scheme:dark] dark:[&>option]:bg-card dark:[&>option]:text-foreground"
            >
              <option value="">Manage cards by room...</option>
              {workspace.rooms.map((rm) => (
                <option key={rm.id} value={rm.id}>
                  Room {rm.roomNumber} ({rm.roomType})
                </option>
              ))}
            </select>
          </div>
        </div>

        <section className="p-5">
          {tab === "Cards" ? (
            <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label className="flex items-center gap-2 text-muted-foreground">
                Show
                <select
                  aria-label="Filter cards by status"
                  value={cardFilter}
                  onChange={(e) => setCardFilter(e.target.value as CardFilter)}
                  className="rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground dark:[color-scheme:dark] dark:[&>option]:bg-card dark:[&>option]:text-foreground"
                >
                  <option value="all">All cards</option>
                  <option value="active">Active</option>
                  <option value="revoked">Revoked</option>
                  <option value="lost">Lost</option>
                  <option value="expired">Expired</option>
                </select>
              </label>
              <span className="text-muted-foreground">
                {visibleCards.length} of {workspace.cards.length} cards
              </span>
              <button
                type="button"
                onClick={() => {
                  setEventFilter("all");
                  setTab("Audit log");
                }}
                className="ml-auto font-semibold text-[#1a73e8] dark:text-blue-400 underline cursor-pointer"
              >
                Open Audit Log →
              </button>
            </div>
            <div className={tableWrap}>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left border-collapse">
                  <thead>
                    <tr className={theadRow}>
                      <th className="py-3 px-4">Card</th>
                      <th className="py-3 px-4">Room</th>
                      <th className="py-3 px-4">Reservation</th>
                      <th className="py-3 px-4">Expires (Manila)</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Reason</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border text-xs">
                    {visibleCards.length === 0 ? (
                      <tr>
                        <td
                          colSpan={7}
                          className="py-12 text-center text-muted-foreground"
                        >
                          {workspace.cards.length === 0
                            ? "No cards have been issued."
                            : "No cards match this filter."}
                        </td>
                      </tr>
                    ) : (
                      visibleCards.map((c) => {
                        const effStatus =
                          c.status === "active" && c.validUntil <= now
                            ? "expired"
                            : c.status;
                        return (
                          <tr key={c.id} className="hover:bg-muted/40 transition">
                            <td className="py-3 px-4 font-mono font-bold text-foreground">
                              {c.id}
                            </td>
                            <td className="py-3 px-4 font-semibold text-foreground">
                              Room {c.roomNumber}
                            </td>
                            <td className="py-3 px-4 font-mono text-[11px] text-muted-foreground">
                              {c.reservationId}
                            </td>
                            <td className="py-3 px-4 text-muted-foreground whitespace-nowrap">
                              {formatManilaDateTime(c.validUntil)}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border capitalize ${getBadgeStyle(
                                  effStatus
                                )}`}
                              >
                                {effStatus}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-muted-foreground whitespace-nowrap">
                              {c.revokedReason
                                ? `${REASON_TEXT[c.revokedReason] ?? c.revokedReason}${
                                    c.revokedAt
                                      ? ` · ${formatManilaDateTime(c.revokedAt)}`
                                      : ""
                                  }`
                                : effStatus === "expired"
                                ? "Expired"
                                : "—"}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <button
                                type="button"
                                onClick={() => {
                                  const target = workspace.rooms.find(
                                    (r) =>
                                      r.id === c.roomId ||
                                      r.roomNumber === c.roomNumber
                                  );
                                  if (target) {
                                    setSelectedRoomId(target.id);
                                  } else {
                                    toast.error(
                                      `Room ${c.roomNumber} was not found in the room list.`
                                    );
                                  }
                                }}
                                className={rowBtn}
                              >
                                Manage
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
            </div>
          ) : null}

          {tab === "Controllers" ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <label className="flex items-center gap-2 text-muted-foreground">
                  Show
                  <select
                    aria-label="Filter controllers"
                    value={controllerFilter}
                    onChange={(e) =>
                      setControllerFilter(e.target.value as ControllerFilter)
                    }
                    className="rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground dark:[color-scheme:dark] dark:[&>option]:bg-card dark:[&>option]:text-foreground"
                  >
                    <option value="all">All controllers</option>
                    <option value="relay-on">Relay on</option>
                    <option value="offline">Offline</option>
                  </select>
                </label>
                <span className="text-muted-foreground">
                  {visibleControllers.length} of {workspace.rooms.length}{" "}
                  controllers
                </span>
              </div>
              <div className={tableWrap}>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[600px] text-left border-collapse">
                    <thead>
                      <tr className={theadRow}>
                        <th className="py-3 px-4">Room</th>
                        <th className="py-3 px-4">Connection</th>
                        <th className="py-3 px-4">Switched Power</th>
                        <th className="py-3 px-4">Key Generation</th>
                        <th className="py-3 px-4 text-right">Controls</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border text-xs">
                      {visibleControllers.length === 0 ? (
                        <tr>
                          <td
                            colSpan={5}
                            className="py-12 text-center text-muted-foreground"
                          >
                            {workspace.rooms.length === 0
                              ? "No room controllers are available."
                              : "No controllers match this filter."}
                          </td>
                        </tr>
                      ) : (
                        visibleControllers.map((rm) => (
                          <tr
                            key={rm.id}
                            className="hover:bg-muted/40 transition"
                          >
                            <td className="py-3 px-4 align-top">
                              <div className="font-bold text-foreground">
                                Room {rm.roomNumber}
                              </div>
                              <div className="text-[11px] text-muted-foreground mt-0.5">
                                {rm.roomType}
                              </div>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${getBadgeStyle(
                                  rm.online ? "Online" : "Offline"
                                )}`}
                              >
                                {rm.online ? "Online" : "Offline"}
                              </span>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${getBadgeStyle(
                                  rm.powerStatus
                                )}`}
                              >
                                {rm.powerStatus === "POWER_OFF"
                                  ? "Power Off"
                                  : rm.powerStatus === "POWER_ON"
                                  ? "Power On"
                                  : rm.powerStatus}
                              </span>
                            </td>
                            <td className="py-3 px-4 font-mono text-[11px] text-muted-foreground">
                              Gen {rm.keyGeneration}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <button
                                type="button"
                                onClick={() => setSelectedRoomId(rm.id)}
                                className={rowBtn}
                              >
                                Open Controls
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : null}

          {tab === "Alerts" ? (
            <div className="space-y-3">
              {denialAlerts.length === 0 ? (
                <div className="border border-border rounded-xl px-4 py-10 text-center text-xs text-muted-foreground">
                  No open alerts.
                </div>
              ) : (
                denialAlerts.map((alert) => (
                  <div
                    key={alert.roomId}
                    role="alert"
                    className="flex flex-wrap items-center gap-3 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 text-xs"
                  >
                    <ShieldAlert className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-300" />
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-rose-800 dark:text-rose-200">
                        Security alert · Room {alert.roomNumber}
                      </p>
                      <p className="text-foreground/90">
                        {alert.count} denied card attempts in the last five
                        minutes. Last attempt:{" "}
                        {formatManilaDateTime(alert.lastAt)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setEventFilter("access_denied");
                        setTab("Audit log");
                      }}
                      className="font-semibold text-rose-700 dark:text-rose-300 underline cursor-pointer"
                    >
                      View denial log
                    </button>
                  </div>
                ))
              )}
            </div>
          ) : null}

          {tab === "Audit log" ? (
            <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label className="flex items-center gap-2 text-muted-foreground">
                Event
                <select
                  aria-label="Filter log by event"
                  value={eventFilter}
                  onChange={(e) => setEventFilter(e.target.value)}
                  className="rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground dark:[color-scheme:dark] dark:[&>option]:bg-card dark:[&>option]:text-foreground"
                >
                  <option value="all">All events</option>
                  {logEvents.map((ev) => (
                    <option key={ev} value={ev}>
                      {ev}
                    </option>
                  ))}
                </select>
              </label>
              <span className="text-muted-foreground">
                Read-only. Showing {visibleLogs.length} of {workspace.logs.length}{" "}
                (latest 150 kept on the server).
              </span>
            </div>
            <div className={tableWrap}>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left border-collapse">
                  <thead>
                    <tr className={theadRow}>
                      <th className="py-3 px-4">Time (Manila)</th>
                      <th className="py-3 px-4">Room</th>
                      <th className="py-3 px-4">Event</th>
                      <th className="py-3 px-4">Details</th>
                      <th className="py-3 px-4">Actor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border text-xs">
                    {visibleLogs.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="py-12 text-center text-muted-foreground"
                        >
                          {workspace.logs.length === 0
                            ? "No events yet. Card and power changes appear here."
                            : "No events match this filter."}
                        </td>
                      </tr>
                    ) : (
                      visibleLogs.map((l) => (
                        <tr key={l.id} className="hover:bg-muted/40 transition">
                          <td className="py-3 px-4 font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                            {formatManilaDateTime(l.time)}
                          </td>
                          <td className="py-3 px-4 font-semibold text-foreground whitespace-nowrap">
                            Room {l.roomNumber}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                                l.event === "access_denied"
                                  ? "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800"
                                  : "bg-muted text-muted-foreground border-border"
                              }`}
                            >
                              {l.event}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-muted-foreground">
                            {l.details}
                          </td>
                          <td className="py-3 px-4 font-medium text-foreground whitespace-nowrap">
                            {l.actor}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
            </div>
          ) : null}
        </section>
      </div>

      <RoomDetailDrawer
        key={selectedRoom ? `rfid-${selectedRoom.id}` : "none"}
        mode="rfid"
        room={selectedRoom}
        allRooms={workspace.rooms}
        allCards={workspace.cards}
        submitting={submitting}
        onClose={() => setSelectedRoomId(null)}
        onRoomAction={async () => {}}
        onStatusPatch={async () => {}}
        onRfidAction={handleRfidAction}
      />
    </div>
  );
}
