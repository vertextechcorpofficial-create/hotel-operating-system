"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, KeyRound, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RoomDetailDrawer } from "../room-management/components/room-detail-drawer";
import { formatManilaDateTime } from "../room-management/lib/room-ops-engine";
import type { RoomOpsWorkspace } from "../room-management/types";

type RfidTab = "Cards" | "Controllers" | "Audit log";

function getBadgeStyle(status: string): string {
  switch (status) {
    case "active":
    case "Online":
    case "POWER_ON":
      return "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800";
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
  const [summary, setSummary] = useState<string | null>(null);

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

  const handleRfidAction = async (payload: Record<string, unknown>) => {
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
      };
      if (json.data) setWorkspace(json.data);
      if (!res.ok || !json.success) {
        toast.error(json.error || "RFID operation failed.");
        return;
      }
      toast.success("RFID & Power state updated.");
    } catch {
      toast.error("Network error updating RFID & Power.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading && !workspace) {
    return (
      <div className="flex min-h-[360px] items-center justify-center">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-[#244ddc]" />
          <span>Loading RFID &amp; Power Control...</span>
        </div>
      </div>
    );
  }

  if (error && !workspace) {
    return (
      <div className="max-w-xl mx-auto mt-10 p-6 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-center space-y-3">
        <AlertCircle className="w-6 h-6 text-rose-600 mx-auto" />
        <h2 className="text-sm font-bold text-foreground">
          Failed to Load RFID &amp; Power Control
        </h2>
        <p className="text-xs text-muted-foreground">{error}</p>
        <button
          type="button"
          onClick={() => void fetchWorkspace()}
          className="px-4 py-2 rounded-lg bg-[#244ddc] text-white text-xs font-semibold cursor-pointer"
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
  const poweredRoomsCount = workspace.rooms.filter(
    (r) => r.powerStatus !== "POWER_OFF" && r.powerStatus !== "DEVICE_OFFLINE"
  ).length;
  const offlineCount = workspace.rooms.filter((r) => !r.online).length;
  const denialCount = workspace.logs.filter(
    (l) => l.event === "access_denied"
  ).length;

  // What each summary card shows. Information only.
  const summaries: Record<string, string[]> = {
    "Active Cards": workspace.cards
      .filter((c) => c.status === "active" && c.validUntil > now)
      .map((c) => `${c.id} · Room ${c.roomNumber} · until ${formatManilaDateTime(c.validUntil)}`),
    "Powered Rooms": workspace.rooms
      .filter((r) => r.powerStatus !== "POWER_OFF" && r.powerStatus !== "DEVICE_OFFLINE")
      .map((r) => `Room ${r.roomNumber} · ${r.roomType}`),
    "Offline Controllers": workspace.rooms
      .filter((r) => !r.online)
      .map((r) => `Room ${r.roomNumber} · ${r.roomType}`),
    "Access Denials": workspace.logs
      .filter((l) => l.event === "access_denied")
      .map((l) => `${formatManilaDateTime(l.time)} · Room ${l.roomNumber} · ${l.details}`),
  };

  const selectedRoom =
    workspace.rooms.find((r) => r.id === selectedRoomId) || null;

  return (
    <div className="max-w-[1440px] w-full mx-auto p-2 sm:p-4 lg:p-6 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-100 text-[#244ddc] dark:bg-blue-950/50 dark:border-blue-800 flex items-center justify-center shrink-0">
              <KeyRound className="w-4 h-4" />
            </span>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-foreground">
              RFID &amp; Power Control
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1">
            Manage guest RFID credentials, in-room power slots, controller
            health, and hardware audit trails.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void fetchWorkspace()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border bg-card hover:bg-muted text-xs font-semibold text-foreground cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Sync
          </button>
          <Link
            href="/hos/room-management"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-border bg-card hover:bg-muted text-xs font-semibold text-foreground"
          >
            Room Management
          </Link>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <button type="button" onClick={() => setSummary("Active Cards")} className="text-left cursor-pointer hover:border-[#244ddc] bg-card text-card-foreground rounded-xl border border-border p-4 shadow-xs">
          <span className="text-xs font-medium text-muted-foreground">
            Active Cards
          </span>
          <strong className="block text-2xl font-extrabold text-foreground mt-1 tabular-nums">
            {activeCardsCount}
          </strong>
        </button>
        <button type="button" onClick={() => setSummary("Powered Rooms")} className="text-left cursor-pointer hover:border-[#244ddc] bg-card text-card-foreground rounded-xl border border-border p-4 shadow-xs">
          <span className="text-xs font-medium text-muted-foreground">
            Powered Rooms
          </span>
          <strong className="block text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
            {poweredRoomsCount}
          </strong>
        </button>
        <button type="button" onClick={() => setSummary("Offline Controllers")} className="text-left cursor-pointer hover:border-[#244ddc] bg-card text-card-foreground rounded-xl border border-border p-4 shadow-xs">
          <span className="text-xs font-medium text-muted-foreground">
            Offline Controllers
          </span>
          <strong className="block text-2xl font-extrabold text-rose-600 dark:text-rose-400 mt-1 tabular-nums">
            {offlineCount}
          </strong>
        </button>
        <button type="button" onClick={() => setSummary("Access Denials")} className="text-left cursor-pointer hover:border-[#244ddc] bg-card text-card-foreground rounded-xl border border-border p-4 shadow-xs">
          <span className="text-xs font-medium text-muted-foreground">
            Access Denials
          </span>
          <strong className="block text-2xl font-extrabold text-foreground mt-1 tabular-nums">
            {denialCount}
          </strong>
        </button>
      </section>

      {/* Segmented Tabs + Quick Room Picker */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center bg-muted p-1 rounded-xl border border-border">
          {(["Cards", "Controllers", "Audit log"] as RfidTab[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`px-3.5 py-1.5 rounded-lg text-xs transition shrink-0 whitespace-nowrap cursor-pointer ${
                tab === t
                  ? "font-semibold bg-[#244ddc] text-white shadow-xs"
                  : "font-medium text-muted-foreground hover:text-foreground"
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        <select
          value=""
          onChange={(e) => {
            if (e.target.value) setSelectedRoomId(Number(e.target.value));
          }}
          className="rounded-lg border border-border bg-card px-3 py-2 text-xs font-medium text-foreground dark:[&>option]:bg-card dark:[&>option]:text-foreground"
        >
          <option value="">Manage cards by room...</option>
          {workspace.rooms.map((rm) => (
            <option key={rm.id} value={rm.id}>
              Room {rm.roomNumber} ({rm.roomType})
            </option>
          ))}
        </select>
      </div>

      {/* Tab Content */}
      {tab === "Cards" ? (
        <div className="bg-card text-card-foreground rounded-xl border border-border shadow-xs overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[600px]">
            <thead>
              <tr className="border-b border-border bg-muted/50 text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                <th className="py-3 px-4">Card</th>
                <th className="py-3 px-4">Room</th>
                <th className="py-3 px-4">Reservation</th>
                <th className="py-3 px-4">Expires (Manila)</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-xs">
              {workspace.cards.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-8 text-center text-muted-foreground"
                  >
                    No cards have been issued.
                  </td>
                </tr>
              ) : (
                workspace.cards.map((c) => {
                  const effStatus =
                    c.status === "active" && c.validUntil <= now
                      ? "expired"
                      : c.status;
                  return (
                    <tr key={c.id} className="hover:bg-muted/40">
                      <td className="py-3 px-4 font-mono font-bold text-foreground">
                        {c.id}
                      </td>
                      <td className="py-3 px-4 font-semibold text-foreground">
                        {c.roomNumber}
                      </td>
                      <td className="py-3 px-4 font-mono text-muted-foreground">
                        {c.reservationId}
                      </td>
                      <td className="py-3 px-4 text-muted-foreground">
                        {formatManilaDateTime(c.validUntil)}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${getBadgeStyle(
                            effStatus
                          )}`}
                        >
                          {effStatus}
                        </span>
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
                          className="px-2.5 py-1 rounded-md border border-border bg-background hover:bg-muted font-semibold text-foreground cursor-pointer"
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
      ) : null}

      {tab === "Controllers" ? (
        <div className="bg-card text-card-foreground rounded-xl border border-border shadow-xs overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[560px]">
            <thead>
              <tr className="border-b border-border bg-muted/50 text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                <th className="py-3 px-4">Room</th>
                <th className="py-3 px-4">Connection</th>
                <th className="py-3 px-4">Switched Power</th>
                <th className="py-3 px-4">Key Generation</th>
                <th className="py-3 px-4 text-right">Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-xs">
              {workspace.rooms.map((rm) => (
                <tr key={rm.id} className="hover:bg-muted/40">
                  <td className="py-3 px-4 font-bold text-foreground">
                    Room {rm.roomNumber}
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${getBadgeStyle(
                        rm.online ? "Online" : "Offline"
                      )}`}
                    >
                      {rm.online ? "Online" : "Offline"}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${getBadgeStyle(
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
                  <td className="py-3 px-4 font-mono text-muted-foreground">
                    Gen {rm.keyGeneration}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => setSelectedRoomId(rm.id)}
                      className="px-2.5 py-1 rounded-md border border-border bg-background hover:bg-muted font-semibold text-foreground cursor-pointer"
                    >
                      Open Controls
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {tab === "Audit log" ? (
        <div className="bg-card text-card-foreground rounded-xl border border-border shadow-xs overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[600px]">
            <thead>
              <tr className="border-b border-border bg-muted/50 text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                <th className="py-3 px-4">Time (Manila)</th>
                <th className="py-3 px-4">Room</th>
                <th className="py-3 px-4">Event</th>
                <th className="py-3 px-4">Details</th>
                <th className="py-3 px-4">Actor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-xs">
              {workspace.logs.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="py-8 text-center text-muted-foreground"
                  >
                    No events yet. Card and power changes appear here.
                  </td>
                </tr>
              ) : (
                workspace.logs.map((l) => (
                  <tr key={l.id} className="hover:bg-muted/40">
                    <td className="py-2.5 px-4 font-mono text-[11px] text-muted-foreground">
                      {formatManilaDateTime(l.time)}
                    </td>
                    <td className="py-2.5 px-4 font-semibold text-foreground">
                      Room {l.roomNumber}
                    </td>
                    <td className="py-2.5 px-4">
                      <span className="px-2 py-0.5 rounded bg-muted font-mono text-[10px] font-semibold text-foreground">
                        {l.event}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-muted-foreground">
                      {l.details}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-foreground">
                      {l.actor}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : null}

      <Dialog open={summary !== null} onOpenChange={(open) => !open && setSummary(null)}>
        <DialogContent className="max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {summary} ({summary ? summaries[summary].length : 0})
            </DialogTitle>
          </DialogHeader>
          {summary && summaries[summary].length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing to show right now.</p>
          ) : null}
          {summary
            ? summaries[summary].map((line, i) => (
                <p key={i} className="text-sm break-words">
                  {line}
                </p>
              ))
            : null}
        </DialogContent>
      </Dialog>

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
