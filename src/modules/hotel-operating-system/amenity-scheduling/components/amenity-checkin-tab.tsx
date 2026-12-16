"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, Clock, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import {
  canActorTransition,
  getAmenityStatusBadgeClasses,
  getBookingSessionWindow,
} from "../lib/slot-engine";
import { OverrideModal } from "./override-modal";
import type {
  AmenityBooking,
  AmenityBookingStatus,
  AmenityResource,
  AmenityRole,
  AmenitySchedulingPayload,
} from "../types";

interface AmenityCheckinBoardProps {
  bookings: AmenityBooking[];
  resources: AmenityResource[];
  activeRole: AmenityRole;
  mutatingId: string | null;
  dateFilter?: string;
  statusFilter?: string;
  onAdvanceStatus: (
    booking: AmenityBooking,
    targetState: AmenityBookingStatus
  ) => void;
}

function formatCountdown(secsLeft: number): string {
  const safe = Math.max(0, Math.floor(secsLeft));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function AmenityCheckinBoard({
  bookings,
  resources,
  activeRole,
  mutatingId,
  dateFilter,
  statusFilter = "ACTIVE",
  onAdvanceStatus,
}: AmenityCheckinBoardProps) {
  const [search, setSearch] = useState("");
  const [tabStatus, setTabStatus] = useState(statusFilter);
  const [nowMs, setNowMs] = useState(0);

  useEffect(() => {
    const init = setTimeout(() => setNowMs(Date.now()), 0);
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => {
      clearTimeout(init);
      clearInterval(timer);
    };
  }, []);

  const dayBookings = bookings.filter(
    (b) => !dateFilter || b.date === dateFilter
  );

  const isActiveStatus = (status: AmenityBookingStatus) =>
    status === "Reserved" ||
    status === "Checked In" ||
    status === "In Session";

  const visibleBookings = dayBookings.filter((b) => {
    if (tabStatus === "ACTIVE") {
      if (!isActiveStatus(b.status)) return false;
    } else if (tabStatus !== "ALL" && b.status !== tabStatus) {
      return false;
    }
    const q = search.trim().toLowerCase();
    if (q) {
      const hay = `${b.id} ${b.guest} ${b.serviceName}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const activeCount = dayBookings.filter((b) =>
    isActiveStatus(b.status)
  ).length;
  const reservedCount = dayBookings.filter(
    (b) => b.status === "Reserved"
  ).length;
  const checkedInCount = dayBookings.filter(
    (b) => b.status === "Checked In"
  ).length;
  const inSessionCount = dayBookings.filter(
    (b) => b.status === "In Session"
  ).length;
  const completedCount = dayBookings.filter(
    (b) => b.status === "Completed"
  ).length;

  return (
    <div className="bg-card text-card-foreground rounded-2xl border border-border shadow-xs p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-border">
        <div>
          <h3 className="text-sm font-bold text-foreground">
            Amenity Check-In &amp; Check-Out Execution
          </h3>
          <p className="text-xs text-muted-foreground">
            Real-time guest arrivals, session timers, check-out &amp; automatic
            folio posting: Reserved → Checked In → In Session → Completed
            (unlocks once session + buffer finish)
          </p>
        </div>
        <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full whitespace-nowrap shrink-0 bg-blue-50 dark:bg-blue-950/60 text-[#1a68ff] dark:text-blue-300">
          Real-Time Lifecycle Queue
        </span>
      </div>

      {/* Live Status Counters + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { key: "ACTIVE", label: `Active (${activeCount})` },
            { key: "Reserved", label: `Arrivals (${reservedCount})` },
            { key: "Checked In", label: `Checked In (${checkedInCount})` },
            { key: "In Session", label: `In Session (${inSessionCount})` },
            { key: "Completed", label: `Checked Out (${completedCount})` },
            { key: "ALL", label: `All (${dayBookings.length})` },
          ].map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTabStatus(item.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                tabStatus === item.key
                  ? "bg-[#1a68ff] text-white shadow-2xs"
                  : "bg-muted text-muted-foreground hover:text-foreground"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search guest, booking ID, or service..."
          className="w-full sm:w-64 rounded-lg border border-border bg-background px-3 py-1.5 text-xs text-foreground focus:outline-none focus:border-[#1a68ff]"
        />
      </div>

      <div className="divide-y divide-border">
        {visibleBookings.length === 0 ? (
          <div className="py-8 text-center text-xs text-muted-foreground">
            No amenity reservations match your active filters.
          </div>
        ) : (
          visibleBookings.map((b) => {
            const resObj = resources.find((r) => r.id === b.resourceId);
            const therapistNames = (b.therapistIds || [])
              .map((tid) =>
                resources
                  .find((r) => r.id === tid)
                  ?.name.replace("Therapist: ", "")
              )
              .filter(Boolean)
              .join(", ");
            const isBusy = mutatingId === b.id;

            const sessionWindow = nowMs
              ? getBookingSessionWindow(b, nowMs)
              : null;
            const canFinalize =
              sessionWindow === null ? false : sessionWindow.canComplete;

            return (
              <div
                key={b.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-foreground">
                      {b.id}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full whitespace-nowrap shrink-0 text-[11px] font-semibold border ${getAmenityStatusBadgeClasses(
                        b.status
                      )}`}
                    >
                      {b.status}
                    </span>
                    <span className="text-xs font-semibold text-foreground">
                      {b.guest}
                    </span>
                    {sessionWindow &&
                    (b.status === "Checked In" || b.status === "In Session") ? (
                      sessionWindow.phase === "finished" ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                          Session + Buffer Done
                        </span>
                      ) : sessionWindow.secsRemaining !== null &&
                        (sessionWindow.phase === "in_session" ||
                          sessionWindow.phase === "in_buffer") ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 text-[10px] font-bold tabular-nums">
                          <Clock className="w-3 h-3" />
                          {sessionWindow.phase === "in_buffer"
                            ? "Buffer"
                            : "Session"}{" "}
                          • {formatCountdown(sessionWindow.secsRemaining)}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-muted border border-border text-muted-foreground text-[10px] font-semibold tabular-nums">
                          <Clock className="w-3 h-3" />
                          Ends {sessionWindow.bufferEndLabel}
                        </span>
                      )
                    ) : null}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    <span className="font-medium text-foreground/90">
                      {b.serviceName}
                    </span>{" "}
                    • {resObj ? resObj.name : b.resourceId}
                    {therapistNames ? (
                      <>
                        {" "}
                        • Staff:{" "}
                        <span className="text-foreground/90 font-medium">
                          {therapistNames}
                        </span>
                      </>
                    ) : null}{" "}
                    • {b.date} at {String(b.startHour).padStart(2, "0")}:00 (+
                    {b.bufferMins}m buffer)
                  </div>
                </div>

                <div className="flex items-center gap-3 self-end sm:self-center">
                  <span className="text-xs font-bold text-foreground">
                    ₱{b.price.toLocaleString()}
                  </span>

                  <div className="flex items-center gap-1.5">
                    {b.status === "Reserved" ? (
                      <>
                        <button
                          type="button"
                          disabled={
                            isBusy ||
                            !canActorTransition(activeRole, "Checked In")
                          }
                          onClick={() => onAdvanceStatus(b, "Checked In")}
                          className="px-2.5 py-1 rounded-lg bg-[#1a68ff] hover:bg-[#1557d6] text-white text-[11px] font-semibold transition disabled:opacity-50 cursor-pointer"
                        >
                          Check In
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onAdvanceStatus(b, "Cancelled")}
                          className="px-2.5 py-1 rounded-lg border border-border hover:bg-red-50 dark:hover:bg-red-950/50 hover:text-red-600 dark:hover:text-red-400 text-muted-foreground text-[11px] font-semibold transition disabled:opacity-50 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </>
                    ) : b.status === "Checked In" ? (
                      <>
                        <button
                          type="button"
                          disabled={
                            isBusy ||
                            !canActorTransition(activeRole, "In Session")
                          }
                          onClick={() => onAdvanceStatus(b, "In Session")}
                          className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-semibold transition disabled:opacity-50 cursor-pointer"
                        >
                          Start Session
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onAdvanceStatus(b, "No-Show")}
                          className="px-2.5 py-1 rounded-lg border border-border hover:bg-amber-50 dark:hover:bg-amber-950/50 hover:text-amber-700 dark:hover:text-amber-300 text-muted-foreground text-[11px] font-semibold transition disabled:opacity-50 cursor-pointer"
                        >
                          No-Show
                        </button>
                      </>
                    ) : b.status === "In Session" ? (
                      <button
                        type="button"
                        disabled={
                          isBusy ||
                          !canActorTransition(activeRole, "Completed") ||
                          !canFinalize
                        }
                        title={
                          !canFinalize && sessionWindow
                            ? `Session and buffer must finish first (ready at ${sessionWindow.bufferEndLabel})`
                            : "Finalize schedule and post charge to guest folio"
                        }
                        onClick={() => onAdvanceStatus(b, "Completed")}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                          canFinalize
                            ? "bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                            : "bg-muted border border-border text-muted-foreground cursor-not-allowed opacity-75"
                        } disabled:opacity-60`}
                      >
                        {!canFinalize && sessionWindow
                          ? `Awaiting Buffer (${sessionWindow.bufferEndLabel})`
                          : "Check Out & Post Folio"}
                      </button>
                    ) : (
                      <span className="text-[11px] text-muted-foreground italic">
                        Closed State
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

export default function AmenityCheckinStandaloneModule() {
  const [data, setData] = useState<AmenitySchedulingPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dateFilter, setDateFilter] = useState("");
  const [mutatingId, setMutatingId] = useState<string | null>(null);
  const [overrideTarget, setOverrideTarget] = useState<{
    bookingId: string;
    targetState: AmenityBookingStatus;
  } | null>(null);
  const [submittingOverride, setSubmittingOverride] = useState(false);

  const activeRole: AmenityRole = "Manager";

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/hos/amenity-scheduling", {
        cache: "no-store",
      });
      const json = (await res.json()) as {
        success?: boolean;
        data?: AmenitySchedulingPayload;
        error?: string;
      };
      if (!res.ok || !json.success || !json.data) {
        throw new Error(json.error || "Failed to load amenity reservations.");
      }
      setData(json.data);
      setDateFilter((prev) => prev || json.data!.meta.businessDate);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to load amenity reservations."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  const applyTransition = async (
    bookingId: string,
    targetState: AmenityBookingStatus,
    reason?: string
  ) => {
    setMutatingId(bookingId);
    try {
      const res = await fetch(
        `/api/hos/amenity-scheduling/${encodeURIComponent(bookingId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role: activeRole, targetState, reason }),
        }
      );
      const json = (await res.json()) as {
        success?: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok || !json.success) {
        toast.error(json.error || "Failed to update amenity status.");
        return;
      }
      toast.success(json.message || `Updated ${bookingId} to ${targetState}`);
      await fetchData();
    } catch {
      toast.error("Network error updating amenity booking.");
    } finally {
      setMutatingId(null);
    }
  };

  const handleAdvanceStatus = (
    booking: AmenityBooking,
    targetState: AmenityBookingStatus
  ) => {
    if (targetState === "Cancelled" || targetState === "No-Show") {
      setOverrideTarget({ bookingId: booking.id, targetState });
      return;
    }
    void applyTransition(booking.id, targetState);
  };

  if (loading && !data) {
    return (
      <div className="flex min-h-[320px] items-center justify-center">
        <Loader2 className="h-5 w-5 animate-spin text-[#1a68ff]" />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="max-w-xl mx-auto mt-10 p-6 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-center space-y-3">
        <AlertCircle className="w-6 h-6 text-red-600 dark:text-red-400 mx-auto" />
        <p className="text-xs text-red-700 dark:text-red-300">{error}</p>
        <button
          type="button"
          onClick={() => void fetchData()}
          className="px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!data) return null;

  return (
    <div className="max-w-[1440px] w-full mx-auto px-2 sm:px-4 py-2 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
            Amenity Check-In &amp; Check-Out
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
            Real-time guest arrivals, active sessions, and folio checkout queue.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="date"
            min={new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" })}
            max={new Date(Date.now() + 365 * 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Manila" })}
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="rounded-lg border border-border bg-card px-3 py-2 text-xs font-medium text-foreground"
          />
          <button
            type="button"
            onClick={() => void fetchData()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border bg-card hover:bg-muted text-xs font-semibold text-foreground cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
          <Link
            href="/hos/amenity-scheduling"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1a68ff] hover:bg-[#1557d6] text-white text-xs font-semibold"
          >
            Amenity Scheduling
          </Link>
        </div>
      </div>

      <AmenityCheckinBoard
        bookings={data.bookings}
        resources={data.resources}
        activeRole={activeRole}
        mutatingId={mutatingId}
        dateFilter={dateFilter}
        onAdvanceStatus={handleAdvanceStatus}
      />

      {overrideTarget ? (
        <OverrideModal
          key={`${overrideTarget.bookingId}-${overrideTarget.targetState}`}
          bookingId={overrideTarget.bookingId}
          targetState={overrideTarget.targetState}
          submitting={submittingOverride}
          onClose={() => setOverrideTarget(null)}
          onConfirm={async (reason) => {
            setSubmittingOverride(true);
            await applyTransition(
              overrideTarget.bookingId,
              overrideTarget.targetState,
              reason
            );
            setSubmittingOverride(false);
            setOverrideTarget(null);
          }}
        />
      ) : null}
    </div>
  );
}
