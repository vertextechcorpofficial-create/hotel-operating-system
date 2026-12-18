"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, BedDouble, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { RoomDetailDrawer } from "./components/room-detail-drawer";
import { getRoomDisplayStatus } from "./lib/room-ops-engine";
import type { RoomOpsWorkspace } from "./types";

function getBadgeStyle(status: string): string {
  switch (status) {
    case "Ready":
    case "POWER_ON":
      return "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800";
    case "Turnaround":
    case "GRACE_DELAY":
    case "ECO_SETBACK":
      return "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800";
    case "Out of Order":
    case "DEVICE_OFFLINE":
      return "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800";
    default:
      return "bg-muted text-muted-foreground border-border";
  }
}

export default function RoomManagementModule() {
  const [workspace, setWorkspace] = useState<RoomOpsWorkspace | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [selectedRoomId, setSelectedRoomId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [floorFilter, setFloorFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const fetchWorkspace = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/hos/room-management", {
        cache: "no-store",
      });
      const json = (await res.json()) as {
        success?: boolean;
        data?: RoomOpsWorkspace;
        error?: string;
      };
      if (!res.ok || !json.success || !json.data) {
        throw new Error(json.error || "Failed to load room operations.");
      }
      setWorkspace(json.data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load room operations."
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

  const handleRoomAction = async (payload: Record<string, unknown>) => {
    setSubmitting(true);
    try {
      const res = await fetch("/api/hos/room-management", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as {
        success?: boolean;
        data?: RoomOpsWorkspace;
        transferredToRoomId?: number;
        error?: string;
      };
      if (!res.ok || !json.success || !json.data) {
        toast.error(json.error || "Failed to update room.");
        return;
      }
      setWorkspace(json.data);
      if (json.transferredToRoomId) {
        setSelectedRoomId(json.transferredToRoomId);
      }
      toast.success("Room operation completed.");
    } catch {
      toast.error("Network error executing room operation.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusPatch = async (
    roomId: number,
    payload: Record<string, unknown>
  ) => {
    setSubmitting(true);
    try {
      const res = await fetch(`/api/hos/room-management/${roomId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as {
        success?: boolean;
        data?: RoomOpsWorkspace;
        error?: string;
      };
      if (!res.ok || !json.success || !json.data) {
        toast.error(json.error || "Failed to update room status.");
        return;
      }
      setWorkspace(json.data);
      toast.success(`Room ${roomId} status updated.`);
    } catch {
      toast.error("Network error updating room status.");
    } finally {
      setSubmitting(false);
    }
  };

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
      if (!res.ok || !json.success || !json.data) {
        toast.error(json.error || "Failed to update credential.");
        return;
      }
    } catch {
      toast.error("Network error updating RFID control.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading && !workspace) {
    return (
      <div className="flex min-h-[360px] items-center justify-center">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-[#244ddc]" />
          <span>Loading Room Management...</span>
        </div>
      </div>
    );
  }

  if (error && !workspace) {
    return (
      <div className="max-w-xl mx-auto mt-10 p-6 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-center space-y-3">
        <AlertCircle className="w-6 h-6 text-rose-600 mx-auto" />
        <h2 className="text-sm font-bold text-foreground">
          Failed to Load Room Management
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

  const floors = Array.from(new Set(workspace.rooms.map((r) => r.floor))).sort(
    (a, b) => a - b
  );

  const readyCount = workspace.rooms.filter(
    (r) => getRoomDisplayStatus(r) === "Ready"
  ).length;
  const occupiedCount = workspace.rooms.filter((r) => Boolean(r.stay)).length;
  const oooCount = workspace.rooms.filter((r) => r.isOoo).length;

  const filteredRooms = workspace.rooms.filter((r) => {
    if (floorFilter && String(r.floor) !== floorFilter) return false;
    if (statusFilter && getRoomDisplayStatus(r) !== statusFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return [r.roomNumber, r.roomType, r.stay?.guestName || ""]
      .join(" ")
      .toLowerCase()
      .includes(q);
  });

  const selectedRoom =
    workspace.rooms.find((r) => r.id === selectedRoomId) || null;

  return (
    <div className="max-w-[1440px] w-full mx-auto p-2 sm:p-4 lg:p-6 space-y-6">
      {/* Upper Heading */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-100 text-[#244ddc] dark:bg-blue-950/50 dark:border-blue-800 flex items-center justify-center shrink-0">
              <BedDouble className="w-4 h-4" />
            </span>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-foreground">
              Room Management
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1">
            Manage room readiness, stays, atomic room transfers, and
            out-of-order holds across all floors.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void fetchWorkspace()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border bg-card hover:bg-muted text-xs font-semibold text-foreground cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh Telemetry
          </button>
          <Link
            href="/hos/room-management/rfid"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#244ddc] hover:bg-[#1d3eb8] text-white text-xs font-semibold shadow-xs"
          >
            RFID &amp; Power Control
          </Link>
        </div>
      </div>

      {/* 4 KPI Summary Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-card text-card-foreground rounded-xl border border-border p-4 shadow-xs">
          <span className="text-xs font-medium text-muted-foreground">
            Total Rooms
          </span>
          <strong className="block text-2xl font-extrabold text-foreground mt-1 tabular-nums">
            {workspace.rooms.length}
          </strong>
        </div>
        <div className="bg-card text-card-foreground rounded-xl border border-border p-4 shadow-xs">
          <span className="text-xs font-medium text-muted-foreground">
            Ready to Assign
          </span>
          <strong className="block text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
            {readyCount}
          </strong>
        </div>
        <div className="bg-card text-card-foreground rounded-xl border border-border p-4 shadow-xs">
          <span className="text-xs font-medium text-muted-foreground">
            Occupied
          </span>
          <strong className="block text-2xl font-extrabold text-foreground mt-1 tabular-nums">
            {occupiedCount}
          </strong>
        </div>
        <div className="bg-card text-card-foreground rounded-xl border border-border p-4 shadow-xs">
          <span className="text-xs font-medium text-muted-foreground">
            Out of Order
          </span>
          <strong className="block text-2xl font-extrabold text-rose-600 dark:text-rose-400 mt-1 tabular-nums">
            {oooCount}
          </strong>
        </div>
      </section>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search room, type, or guest..."
          className="flex-1 min-w-[200px] rounded-lg border border-border bg-card px-3 py-2 text-xs text-foreground focus:outline-none focus:border-[#244ddc]"
        />
        <select
          value={floorFilter}
          onChange={(e) => setFloorFilter(e.target.value)}
          className="rounded-lg border border-border bg-card px-3 py-2 text-xs font-medium text-foreground dark:[&>option]:bg-card dark:[&>option]:text-foreground"
        >
          <option value="">All Floors</option>
          {floors.map((f) => (
            <option key={f} value={String(f)}>
              Floor {f}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-border bg-card px-3 py-2 text-xs font-medium text-foreground dark:[&>option]:bg-card dark:[&>option]:text-foreground"
        >
          <option value="">All Statuses</option>
          <option value="Ready">Ready</option>
          <option value="Occupied">Occupied</option>
          <option value="Turnaround">Turnaround</option>
          <option value="Out of Order">Out of Order</option>
        </select>
      </div>

      {/* Floor Matrix */}
      <div className="space-y-6">
        {floors.map((f) => {
          const floorRooms = filteredRooms.filter((r) => r.floor === f);
          if (floorRooms.length === 0) return null;
          return (
            <section key={f} className="space-y-3">
              <div className="flex items-center gap-2.5">
                <h2 className="text-base font-bold text-foreground">
                  Floor {f}
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-muted text-muted-foreground border border-border">
                  {floorRooms.length} rooms
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
                {floorRooms.map((rm) => {
                  const st = getRoomDisplayStatus(rm);
                  return (
                    <button
                      key={rm.id}
                      type="button"
                      onClick={() => setSelectedRoomId(rm.id)}
                      className="bg-card text-card-foreground rounded-xl border border-border hover:border-[#244ddc] p-3.5 text-left flex flex-col items-start gap-2 min-h-[108px] shadow-xs transition cursor-pointer"
                    >
                      <strong className="text-lg font-extrabold text-foreground">
                        {rm.roomNumber}
                      </strong>
                      <span className="text-xs text-muted-foreground font-medium truncate w-full">
                        {rm.roomType}
                      </span>
                      <div className="flex flex-wrap gap-1.5 mt-auto">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${getBadgeStyle(
                            st
                          )}`}
                        >
                          {st}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${getBadgeStyle(
                            rm.powerStatus
                          )}`}
                        >
                          {rm.powerStatus === "POWER_OFF"
                            ? "Power Off"
                            : rm.powerStatus === "POWER_ON"
                            ? "Power On"
                            : rm.powerStatus}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}

        {filteredRooms.length === 0 ? (
          <div className="bg-card rounded-xl border border-border p-8 text-center text-xs text-muted-foreground">
            No rooms match these filters.
          </div>
        ) : null}
      </div>

      <RoomDetailDrawer
        key={selectedRoom ? `rm-${selectedRoom.id}` : "none"}
        mode="rooms"
        room={selectedRoom}
        allRooms={workspace.rooms}
        allCards={workspace.cards}
        submitting={submitting}
        onClose={() => setSelectedRoomId(null)}
        onRoomAction={handleRoomAction}
        onStatusPatch={handleStatusPatch}
        onRfidAction={handleRfidAction}
      />
    </div>
  );
}
