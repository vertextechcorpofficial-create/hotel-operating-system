"use client";

import { Fragment, useEffect, useState } from "react";
import { Calendar } from "lucide-react";
import {
  AMENITY_HOURS,
  AMENITY_PACKAGES,
  getSlotOccupancy,
} from "../lib/slot-engine";
import type {
  AmenityBooking,
  AmenityResource,
  ResourceCategory,
} from "../types";

interface AvailabilityGridProps {
  dateFilter: string;
  categoryFilter: string;
  statusFilter: string;
  resources: AmenityResource[];
  bookings: AmenityBooking[];
  selectedSlot?: {
    entityId: string;
    category: ResourceCategory;
    hour: number;
  } | null;
  onDateFilterChange: (val: string) => void;
  onCategoryFilterChange: (val: string) => void;
  onStatusFilterChange: (val: string) => void;
  onFocusQuickBooking: () => void;
  onSelectOpenSlot: (
    entityId: string,
    category: ResourceCategory,
    hour: number
  ) => void;
}

function getManilaNowSeconds(nowMs: number, dateStr: string): number | null {
  if (!nowMs || !dateStr) return null;
  const manila = new Date(nowMs + 8 * 60 * 60 * 1000);
  const todayManila = manila.toISOString().split("T")[0];
  if (todayManila !== dateStr) return null;
  return (
    manila.getUTCHours() * 3600 +
    manila.getUTCMinutes() * 60 +
    manila.getUTCSeconds()
  );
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

function formatHourMinutes(totalMins: number): string {
  const h = Math.floor(totalMins / 60) % 24;
  const m = totalMins % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function AvailabilityGrid({
  dateFilter,
  categoryFilter,
  statusFilter,
  resources,
  bookings,
  selectedSlot,
  onDateFilterChange,
  onCategoryFilterChange,
  onStatusFilterChange,
  onFocusQuickBooking,
  onSelectOpenSlot,
}: AvailabilityGridProps) {
  const [nowMs, setNowMs] = useState(0);

  useEffect(() => {
    const init = setTimeout(() => setNowMs(Date.now()), 0);
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => {
      clearTimeout(init);
      clearInterval(timer);
    };
  }, []);

  const manilaNowSecs = getManilaNowSeconds(nowMs, dateFilter);

  const filteredResources = resources.filter(
    (r) => categoryFilter === "ALL" || r.category === categoryFilter
  );

  return (
    <div className="space-y-5">
      {/* Filter & Date Controls Card */}
      <div className="bg-card text-card-foreground rounded-2xl border border-border shadow-xs p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-muted-foreground" />
            <h2 className="text-sm font-bold text-foreground">
              Resource &amp; Therapist Availability Matrix
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-400 dark:border-emerald-700" />{" "}
              Open Slot
            </span>
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <span className="w-2.5 h-2.5 rounded-sm bg-blue-600" /> Reserved /
              In Session
            </span>
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <span className="w-2.5 h-2.5 rounded-sm bg-amber-100 dark:bg-amber-950/60 border border-amber-400 dark:border-amber-700" />{" "}
              Sanitization Buffer
            </span>
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <span className="w-2.5 h-2.5 rounded-sm bg-muted border border-border" />{" "}
              Off Shift / Past
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-4">
          <div>
            <label className="block text-[11px] font-semibold text-foreground mb-1">
              Schedule Date
            </label>
            <input
              type="date"
              min={new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" })}
              max={new Date(new Date().getTime() + 365 * 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Manila" })}
              value={dateFilter}
              onChange={(e) => onDateFilterChange(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs font-medium text-foreground focus:outline-none focus:border-[#1a68ff] dark:[color-scheme:dark] dark:[&>option]:bg-card dark:[&>option]:text-foreground"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-foreground mb-1">
              Facility Category
            </label>
            <select
              value={categoryFilter}
              onChange={(e) => onCategoryFilterChange(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs font-medium text-foreground focus:outline-none focus:border-[#1a68ff] dark:[color-scheme:dark] dark:[&>option]:bg-card dark:[&>option]:text-foreground"
            >
              <option value="ALL">All Facilities &amp; Staff</option>
              <option value="Spa Room">Massage &amp; Spa Suites</option>
              <option value="Therapist">Spa Therapists</option>
              <option value="Recreation">Tennis &amp; Gym Cabanas</option>
              <option value="Entertainment">VIP KTV Rooms</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-foreground mb-1">
              Booking Status
            </label>
            <select
              value={statusFilter}
              onChange={(e) => onStatusFilterChange(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs font-medium text-foreground focus:outline-none focus:border-[#1a68ff] dark:[color-scheme:dark] dark:[&>option]:bg-card dark:[&>option]:text-foreground"
            >
              <option value="ALL">All Statuses</option>
              <option value="Reserved">Reserved</option>
              <option value="Checked In">Checked In</option>
              <option value="In Session">In Session</option>
              <option value="Completed">Completed</option>
            </select>
          </div>
          <div className="flex items-end">
            <button
              type="button"
              onClick={onFocusQuickBooking}
              className="w-full bg-[#1a68ff] hover:bg-[#1557d6] text-white text-xs font-semibold py-2 px-3 rounded-lg shadow-xs transition flex items-center justify-center gap-1.5"
            >
              <span>+ New Slot Booking</span>
            </button>
          </div>
        </div>
      </div>

      {/* Interactive Time-Slot Grid Card */}
      <div className="bg-card text-card-foreground rounded-2xl border border-border shadow-xs overflow-hidden">
        <div className="px-5 py-3.5 bg-muted/50 border-b border-border flex items-center justify-between">
          <span className="text-xs font-semibold text-foreground">
            Click any open slot to lock room + therapist simultaneously
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full table-fixed text-left border-collapse min-w-[1040px]">
            <thead>
              <tr className="border-b border-border bg-muted/60 text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                <th className="py-3.5 px-4 w-[240px] sticky left-0 bg-muted/95 z-10 border-r border-border">
                  Resource / Therapist
                </th>
                {AMENITY_HOURS.map((h) => (
                  <th key={h} className="py-3.5 px-2 text-center">
                    {String(h).padStart(2, "0")}:00
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-xs">
              {filteredResources.length === 0 ? (
                <tr>
                  <td
                    colSpan={10}
                    className="py-8 text-center text-muted-foreground"
                  >
                    No resources match the current filter criteria.
                  </td>
                </tr>
              ) : (
                filteredResources.map((res, idx) => {
                  const prevRes = idx > 0 ? filteredResources[idx - 1] : null;
                  const startsTherapistGroup =
                    idx > 0 &&
                    res.category === "Therapist" &&
                    prevRes?.category !== "Therapist";
                  const endsTherapistGroup =
                    idx > 0 &&
                    res.category !== "Therapist" &&
                    prevRes?.category === "Therapist";

                  return (
                    <Fragment key={res.id}>
                      {startsTherapistGroup || endsTherapistGroup ? (
                        <tr aria-hidden="true">
                          <td
                            colSpan={10}
                            className="px-4 py-2 bg-muted/40 border-y border-border/80 text-xs font-normal text-muted-foreground"
                          >
                            {startsTherapistGroup
                              ? "Spa Therapists"
                              : "Facilities & Venues"}
                          </td>
                        </tr>
                      ) : null}
                      <tr
                        key={res.id}
                        className="hover:bg-muted/30 transition"
                      >
                        <td className="py-4 px-4 sticky left-0 bg-card z-10 border-r border-border">
                          <div className="font-bold text-foreground text-sm leading-snug flex items-center gap-1.5">
                            <span>{res.name}</span>
                            {!res.active ? (
                              <span className="px-1.5 py-0.5 bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300 rounded text-[9px]">
                                Inactive
                              </span>
                            ) : null}
                          </div>
                          <div className="text-xs text-muted-foreground mt-1">
                            {res.category} • Cap: {res.capacity}
                          </div>
                        </td>

                        {AMENITY_HOURS.map((h) => {
                          const occ = getSlotOccupancy(
                            res.id,
                            dateFilter,
                            h,
                            resources,
                            bookings,
                            nowMs || undefined
                          );

                          if (
                            statusFilter !== "ALL" &&
                            occ.state === "booked" &&
                            occ.booking?.status !== statusFilter
                          ) {
                            return (
                              <td key={h} className="p-2.5 text-center">
                                <div className="h-11 rounded-lg bg-muted/30 border border-border/50 opacity-40" />
                              </td>
                            );
                          }

                          if (occ.state === "open") {
                            const isSelected =
                              selectedSlot?.entityId === res.id &&
                              selectedSlot?.hour === h;
                            return (
                              <td key={h} className="p-2.5 text-center">
                            <button
                              type="button"
                              aria-pressed={isSelected}
                              onClick={() =>
                                onSelectOpenSlot(res.id, res.category, h)
                              }
                              title={occ.label}
                              className={`w-full h-11 rounded-lg border font-semibold text-xs transition flex items-center justify-center cursor-pointer ${
                                isSelected
                                  ? "bg-emerald-600 hover:bg-emerald-700 border-emerald-700 text-white shadow-xs ring-2 ring-emerald-500/30"
                                  : "bg-emerald-50/80 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300"
                              }`}
                            >
                              {isSelected ? "✓ Selected" : "+"}
                            </button>
                          </td>
                        );
                      }

                      if (occ.state === "booked" && occ.booking) {
                        return (
                          <td key={h} className="p-2.5 text-center">
                            <div
                              title={occ.label}
                              className="w-full h-11 rounded-lg bg-[#1a68ff] text-white px-2 flex flex-col items-center justify-center leading-tight cursor-not-allowed shadow-2xs"
                            >
                              <span className="text-[10px] font-bold truncate w-full">
                                {occ.booking.status}
                              </span>
                              <span className="text-[9px] opacity-85 truncate w-full">
                                {occ.booking.guest.split("—")[0]}
                              </span>
                            </div>
                          </td>
                        );
                      }

                      if (occ.state === "buffer") {
                        const b = occ.booking;
                        const durationMins = b
                          ? (AMENITY_PACKAGES.find(
                              (p) => p.id === b.packageId
                            )?.durationMins ?? 60)
                          : 60;
                        const sessionEndMins = b
                          ? b.startHour * 60 + durationMins
                          : h * 60;
                        const bufferEndMins = b
                          ? sessionEndMins + b.bufferMins
                          : (h + 1) * 60;
                        const freeLabel = formatHourMinutes(bufferEndMins);
                        const secsLeft =
                          b &&
                          manilaNowSecs !== null &&
                          manilaNowSecs >= b.startHour * 3600 &&
                          manilaNowSecs < bufferEndMins * 60
                            ? bufferEndMins * 60 - manilaNowSecs
                            : null;
                        return (
                          <td key={h} className="p-2.5 text-center">
                            <div
                              title={
                                b
                                  ? `${occ.label} • Available again at ${freeLabel}`
                                  : occ.label
                              }
                              className="w-full h-11 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 px-1.5 flex flex-col items-center justify-center leading-tight cursor-not-allowed"
                            >
                              <span className="text-[10px] font-bold tabular-nums">
                                {secsLeft !== null
                                  ? `Buffer • ${formatCountdown(secsLeft)}`
                                  : "Buffer"}
                              </span>
                              <span className="text-[9px] font-medium tabular-nums opacity-90 truncate w-full">
                                Free {freeLabel}
                              </span>
                            </div>
                          </td>
                        );
                      }

                      return (
                        <td key={h} className="p-2.5 text-center">
                          <div
                            title={occ.label}
                            className={`w-full h-11 rounded-lg border flex items-center justify-center text-[10px] font-medium cursor-not-allowed ${
                              occ.state === "past"
                                ? "bg-muted/40 border-border/70 text-muted-foreground/75"
                                : "bg-muted border-border text-muted-foreground"
                            }`}
                          >
                            {occ.state === "inactive"
                              ? "Inactive"
                              : res.category === "Therapist"
                                ? "Off Shift"
                                : "Closed"}
                          </div>
                        </td>
                      );
                    })}
                      </tr>
                    </Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
