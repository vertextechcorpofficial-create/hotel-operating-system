"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertCircle, BedDouble, Building2, CheckCircle2, ChevronRight, Loader2, RefreshCw, Search, Users, Wrench, Zap } from "lucide-react";
import { toast } from "sonner";
import { RoomDetailDrawer } from "./components/room-detail-drawer";
import { getRoomDisplayStatus } from "./lib/room-ops-engine";
import { broadcastHosSync, useHosAutoSync } from "./lib/use-auto-sync";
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
    case "Occupied":
      return "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800";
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
  const [rfidPowerMode, setRfidPowerMode] = useState(false);
  const [search, setSearch] = useState("");
  const [floorFilter, setFloorFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const fetchWorkspace = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
      setError(null);
    }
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
      if (!silent) {
        setError(
          err instanceof Error ? err.message : "Failed to load room operations."
        );
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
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

  useHosAutoSync(
    ["rooms-calendar"],
    () => fetchWorkspace(true),
    { paused: submitting || selectedRoomId !== null }
  );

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
      broadcastHosSync("rooms-calendar");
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
      broadcastHosSync("rooms-calendar");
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
      if (!res.ok || !json.success || !json.data) {
        toast.error(json.error || "Failed to update credential.");
        return;
      }
      setWorkspace(json.data);
      broadcastHosSync("rooms-calendar");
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
          <button
            type="button"
            onClick={() => {
              setRfidPowerMode((prev) => {
                const next = !prev;
                if (next) {
                  toast.info(
                    "RFID & Power quick-toggle active. Click any room card to switch its power relay."
                  );
                }
                return next;
              });
            }}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-white text-xs font-semibold rounded-xl shadow-xs transition cursor-pointer ${
              rfidPowerMode
                ? "bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700"
                : "bg-blue-600 hover:bg-blue-700 shadow-blue-600/20"
            }`}
          >
            <Zap
              className={`w-3.5 h-3.5 ${
                rfidPowerMode ? "text-amber-400" : ""
              }`}
            />
            <span>
              {rfidPowerMode
                ? "Exit RFID & Power Mode"
                : "RFID & Power Control"}
            </span>
          </button>
        </div>
      </div>

      {/* 4 KPI Summary Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-border bg-gradient-to-br from-card via-card to-muted/60 p-5 shadow-xs hover:shadow-md transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">
              Total Rooms
            </span>
            <div className="w-8 h-8 rounded-xl bg-slate-900 dark:bg-slate-800 text-white flex items-center justify-center shadow-2xs">
              <Building2 className="w-4 h-4" />
            </div>
          </div>
          <strong className="block text-3xl font-extrabold text-foreground mt-2 tabular-nums">
            {workspace.rooms.length}
          </strong>
          <div className="text-[11px] font-medium text-muted-foreground mt-1">
            Across {floors.length} active {floors.length === 1 ? "floor" : "floors"}
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-900/60 bg-gradient-to-br from-card via-emerald-50/60 to-emerald-100/70 dark:via-emerald-950/25 dark:to-emerald-950/45 p-5 shadow-xs hover:shadow-md transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              Ready to Assign
            </span>
            <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-2xs">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <strong className="block text-3xl font-extrabold text-emerald-700 dark:text-emerald-300 mt-2 tabular-nums">
            {readyCount}
          </strong>
          <div className="text-[11px] font-medium text-emerald-700/80 dark:text-emerald-300/80 mt-1">
            Clean &amp; inspected
          </div>
        </div>

        <div className="rounded-2xl border border-blue-200/80 dark:border-blue-900/60 bg-gradient-to-br from-card via-blue-50/60 to-blue-100/70 dark:via-blue-950/25 dark:to-blue-950/45 p-5 shadow-xs hover:shadow-md transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-blue-700 dark:text-blue-300">
              Occupied
            </span>
            <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-2xs">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <strong className="block text-3xl font-extrabold text-blue-950 dark:text-blue-200 mt-2 tabular-nums">
            {occupiedCount}
          </strong>
          <div className="text-[11px] font-medium text-blue-700/80 dark:text-blue-300/80 mt-1">
            Active in-house guests
          </div>
        </div>

        <div className="rounded-2xl border border-rose-200/80 dark:border-rose-900/60 bg-gradient-to-br from-card via-rose-50/60 to-rose-100/70 dark:via-rose-950/25 dark:to-rose-950/45 p-5 shadow-xs hover:shadow-md transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-rose-700 dark:text-rose-300">
              Out of Order
            </span>
            <div className="w-8 h-8 rounded-xl bg-rose-600 text-white flex items-center justify-center shadow-2xs">
              <Wrench className="w-4 h-4" />
            </div>
          </div>
          <strong className="block text-3xl font-extrabold text-rose-600 dark:text-rose-400 mt-2 tabular-nums">
            {oooCount}
          </strong>
          <div className="text-[11px] font-medium text-rose-700/80 dark:text-rose-300/80 mt-1">
            Maintenance holds
          </div>
        </div>
      </section>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search room, type, or guest..."
            className="w-full rounded-xl border border-border bg-card pl-10 pr-4 py-2 text-xs sm:text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-blue-500 transition"
          />
        </div>
        <div className="flex items-center gap-2.5">
          <select
            value={floorFilter}
            onChange={(e) => setFloorFilter(e.target.value)}
            className="rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-semibold text-foreground dark:[&>option]:bg-card dark:[&>option]:text-foreground cursor-pointer"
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
            className="rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-semibold text-foreground dark:[&>option]:bg-card dark:[&>option]:text-foreground cursor-pointer"
          >
            <option value="">All Statuses</option>
            <option value="Ready">Ready</option>
            <option value="Occupied">Occupied</option>
            <option value="Turnaround">Turnaround</option>
            <option value="Out of Order">Out of Order</option>
          </select>
        </div>
      </div>

      {/* Floor Matrix */}
      <div className="space-y-6">
        {floors.map((f) => {
          const floorRooms = filteredRooms.filter((r) => r.floor === f);
          if (floorRooms.length === 0) return null;
          return (
            <section key={f} className="space-y-3">
              <div className="flex items-center gap-2.5">
                <h2 className="text-xs sm:text-sm font-bold text-foreground">
                  Floor {f}
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-muted text-muted-foreground border border-border">
                  {floorRooms.length} {floorRooms.length === 1 ? "room" : "rooms"}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3.5">
                {floorRooms.map((rm) => {
                  const st = getRoomDisplayStatus(rm);
                  const accentBarClass =
                    st === "Ready"
                      ? "bg-emerald-500"
                      : st === "Turnaround"
                      ? "bg-amber-400"
                      : st === "Out of Order"
                      ? "bg-rose-500"
                      : st === "Occupied"
                      ? "bg-blue-600"
                      : "bg-slate-300 dark:bg-slate-600";

                  return (
                    <button
                      key={rm.id}
                      type="button"
                      disabled={submitting}
                      onClick={() => {
                        if (rfidPowerMode) {
                          const nextMode =
                            rm.powerStatus === "POWER_ON"
                              ? "POWER_OFF"
                              : "POWER_ON";
                          void handleRfidAction({
                            action: "override_power",
                            roomId: rm.id,
                            mode: nextMode,
                          }).then(() => {
                            toast.success(
                              `Room ${rm.roomNumber} power relay switched ${
                                nextMode === "POWER_ON" ? "ON" : "OFF"
                              }.`
                            );
                          });
                          return;
                        }
                        setSelectedRoomId(rm.id);
                      }}
                      className={`group relative overflow-hidden bg-card text-card-foreground rounded-2xl border p-4 text-left flex flex-col justify-between min-h-[124px] shadow-2xs hover:shadow-md hover:-translate-y-0.5 transition-all cursor-pointer disabled:opacity-70 ${
                        rfidPowerMode
                          ? "border-blue-400 ring-2 ring-blue-500/15 hover:border-blue-500"
                          : "border-border hover:border-blue-400"
                      }`}
                    >
                      <div className={`absolute top-0 left-0 right-0 h-1 ${accentBarClass}`} />
                      <div className="w-full">
                        <div className="flex items-center justify-between gap-1">
                          <strong className="text-base font-extrabold text-foreground tracking-tight group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                            {rm.roomNumber}
                          </strong>
                          {rfidPowerMode ? (
                            <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400 shrink-0">
                              ⚡ Toggle
                            </span>
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-muted-foreground/50 group-hover:text-blue-500 transition-colors shrink-0" />
                          )}
                        </div>
                        <span className="block text-xs text-muted-foreground font-medium mt-0.5 truncate w-full">
                          {rm.roomType}
                        </span>
                        {rm.stay?.guestName ? (
                          <div className="text-[11px] font-semibold text-foreground/85 mt-1.5 truncate flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0" />
                            <span className="truncate">{rm.stay.guestName}</span>
                          </div>
                        ) : (
                          <div className="text-[11px] text-muted-foreground/70 mt-1.5 truncate">
                            No active guest
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 mt-3">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${getBadgeStyle(
                            st
                          )}`}
                        >
                          {st}
                        </span>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${getBadgeStyle(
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
