"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Plus,
  RefreshCw,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { STAFF_ROSTER_ROLE_EVENT } from "./components/header-role-switcher";
import { ShiftHandoverPanel } from "./components/shift-handover-panel";
import {
  ExceptionModal,
  RequestModal,
  ShiftModal,
} from "./components/roster-modals";
import {
  SHIFT_WINDOWS,
  buildAttendanceCsv,
  checkCriticalCoverage,
} from "./lib/roster-engine";
import type {
  AttendanceLog,
  AttendanceStatus,
  RequestStatus,
  RequestType,
  RosterDepartment,
  RosterRole,
  RosterWorkspaceState,
  ShiftTemplate,
} from "./types";

type ActiveTab = "roster" | "attendance" | "requests";

const TODAY_KEY = "2026-12-09";

export default function StaffRosterModule() {
  const [workspace, setWorkspace] = useState<RosterWorkspaceState | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [activeRole, setActiveRole] = useState<RosterRole>("Manager");
  const [activeTab, setActiveTab] = useState<ActiveTab>("roster");

  // Filters
  const [deptFilter, setDeptFilter] = useState<"ALL" | RosterDepartment>("ALL");
  const [shiftFilter, setShiftFilter] = useState<"ALL" | ShiftTemplate>("ALL");
  const [activeStaffFilter, setActiveStaffFilter] = useState<"ALL" | "ACTIVE">(
    "ALL"
  );
  const [attendanceStatusFilter, setAttendanceStatusFilter] = useState<
    "ALL" | AttendanceStatus
  >("ALL");

  // Live Clock-In / Out inputs
  const [clockStaffId, setClockStaffId] = useState("EMP-102");
  const [clockTime, setClockTime] = useState("06:18");
  const [liveServerClock, setLiveServerClock] = useState("09:35:00 AM");

  // Handover selectors
  const [handoverOutgoing, setHandoverOutgoing] = useState("EMP-103");
  const [handoverIncoming, setHandoverIncoming] = useState("EMP-101");

  // Modals
  const [editingCell, setEditingCell] = useState<{
    empId: string;
    dayKey: string;
  } | null>(null);
  const [editingLog, setEditingLog] = useState<AttendanceLog | null>(null);
  const [requestModalOpen, setRequestModalOpen] = useState(false);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch("/api/hos/staff-roster", { cache: "no-store" });
      if (!res.ok) {
        const errBody = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(errBody?.error || `Failed to load roster (${res.status})`);
      }
      const data = (await res.json()) as RosterWorkspaceState;
      setWorkspace(data);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : "Failed to load staff roster."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  useEffect(() => {
    const onRole = (e: Event) => {
      const custom = e as CustomEvent<RosterRole>;
      if (custom.detail) setActiveRole(custom.detail);
    };
    window.addEventListener(STAFF_ROSTER_ROLE_EVENT, onRole);
    return () => window.removeEventListener(STAFF_ROSTER_ROLE_EVENT, onRole);
  }, []);

  useEffect(() => {
    const updateClock = () => {
      setLiveServerClock(
        new Date().toLocaleTimeString("en-US", {
          timeZone: "Asia/Manila",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        })
      );
    };
    updateClock();
    const timer = setInterval(updateClock, 1000);
    return () => clearInterval(timer);
  }, []);

  const postAction = async (payload: Record<string, unknown>) => {
    setSubmitting(true);
    try {
      const res = await fetch("/api/hos/staff-roster", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, role: activeRole }),
      });
      const json = (await res.json().catch(() => null)) as {
        error?: string;
        message?: string;
        workspace?: RosterWorkspaceState;
      } | null;
      if (!res.ok) {
        throw new Error(json?.error || `Request failed (${res.status})`);
      }
      if (json?.workspace) setWorkspace(json.workspace);
      if (json?.message) toast.success(json.message);
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action failed.");
      return false;
    } finally {
      setSubmitting(false);
    }
  };

  const patchRecord = async (id: string, payload: Record<string, unknown>) => {
    setSubmitting(true);
    try {
      const res = await fetch(`/api/hos/staff-roster/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, role: activeRole }),
      });
      const json = (await res.json().catch(() => null)) as {
        error?: string;
        message?: string;
        workspace?: RosterWorkspaceState;
      } | null;
      if (!res.ok) {
        throw new Error(json?.error || `Request failed (${res.status})`);
      }
      if (json?.workspace) setWorkspace(json.workspace);
      if (json?.message) toast.success(json.message);
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed.");
      return false;
    } finally {
      setSubmitting(false);
    }
  };

  const coverageGaps = useMemo(() => {
    if (!workspace) return [];
    return checkCriticalCoverage(
      workspace.days,
      workspace.staffList,
      workspace.staffSchedules
    );
  }, [workspace]);

  const activeStaff = useMemo(
    () => (workspace ? workspace.staffList.filter((s) => s.active) : []),
    [workspace]
  );

  const filteredStaff = useMemo(() => {
    if (!workspace) return [];
    return workspace.staffList.filter((s) => {
      if (deptFilter !== "ALL" && s.dept !== deptFilter) return false;
      if (activeStaffFilter === "ACTIVE" && !s.active) return false;
      return true;
    });
  }, [workspace, deptFilter, activeStaffFilter]);

  const filteredAttendance = useMemo(() => {
    if (!workspace) return [];
    return workspace.attendanceLogs.filter(
      (a) =>
        attendanceStatusFilter === "ALL" || a.status === attendanceStatusFilter
    );
  }, [workspace, attendanceStatusFilter]);

  const exceptionCount = useMemo(
    () =>
      workspace
        ? workspace.attendanceLogs.filter(
            (a) => a.status === "Flagged Exception"
          ).length
        : 0,
    [workspace]
  );

  const pendingReqCount = useMemo(
    () =>
      workspace
        ? workspace.leaveSwapRequests.filter(
            (r) => r.status === "Submitted" || r.status === "Peer Accepted"
          ).length
        : 0,
    [workspace]
  );

  const handleCellClick = (empId: string, dayKey: string) => {
    if (!workspace) return;
    const emp = workspace.staffList.find((s) => s.id === empId);
    if (!emp || !emp.active) {
      toast.error(
        "Cannot edit shifts for a deactivated employee. Historical records are read-only."
      );
      return;
    }
    if (activeRole !== "Manager") {
      toast.warning(
        "View-Only Mode: Only Department Managers can assign or edit shifts directly."
      );
      return;
    }
    setEditingCell({ empId, dayKey });
  };

  const handleExportCsv = () => {
    if (!workspace) return;
    if (activeRole === "Staff") {
      toast.error(
        "Permission Denied: Only HR/Admin or Managers can export attendance summaries."
      );
      return;
    }
    const csv = buildAttendanceCsv(
      workspace.attendanceLogs,
      workspace.staffList
    );
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "VOS_HOS_Attendance_Summary_Dec2026.csv";
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Attendance summary exported to CSV.");
  };

  if (loading && !workspace) {
    return (
      <div className="max-w-[1440px] w-full mx-auto p-4 sm:p-6 space-y-4">
        <div className="h-20 rounded-2xl bg-card border border-border animate-pulse" />
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <div className="xl:col-span-8 h-96 rounded-2xl bg-card border border-border animate-pulse" />
          <div className="xl:col-span-4 h-96 rounded-2xl bg-card border border-border animate-pulse" />
        </div>
      </div>
    );
  }

  if (loadError && !workspace) {
    return (
      <div className="max-w-[1440px] w-full mx-auto p-6">
        <div className="rounded-2xl border border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/30 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-bold text-red-800 dark:text-red-300">
              Unable to load Staff Roster workspace
            </h2>
            <p className="text-xs text-red-700 dark:text-red-400">{loadError}</p>
          </div>
          <button
            type="button"
            onClick={() => void loadWorkspace()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!workspace) return null;

  const editingEmp = editingCell
    ? workspace.staffList.find((s) => s.id === editingCell.empId) || null
    : null;
  const editingDay = editingCell
    ? workspace.days.find((d) => d.key === editingCell.dayKey) || null
    : null;

  return (
    <div className="max-w-[1440px] w-full mx-auto p-2 sm:p-4 lg:p-6 space-y-6">
      {/* Upper Heading & Primary Tab Switcher */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-100 text-[#1a68ff] dark:bg-blue-950/50 dark:border-blue-800 flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </span>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-foreground">
              Staff Roster, Shift Planner & Attendance
            </h1>
            <span
              className={`px-2.5 py-0.5 text-[11px] font-bold rounded-full border ${
                workspace.rosterStatus === "Published"
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800"
                  : "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800"
              }`}
            >
              Roster: {workspace.rosterStatus}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1">
            Schedule Front Desk, Housekeeping, Security, Maintenance, and Spa /
            Concierge shifts aligned to occupancy forecasts, enforce 11h rest
            rules, and verify shift-ledger handovers.
          </p>
        </div>

        {/* Segmented Pill Tabs */}
        <div className="inline-flex flex-wrap items-center bg-muted p-1 rounded-xl border border-border self-start shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab("roster")}
            className={`px-3.5 py-1.5 rounded-lg text-xs transition shrink-0 whitespace-nowrap cursor-pointer ${
              activeTab === "roster"
                ? "font-semibold bg-card text-foreground shadow-sm"
                : "font-medium text-muted-foreground hover:text-foreground"
            }`}
          >
            Weekly Roster Grid
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("attendance")}
            className={`px-3.5 py-1.5 rounded-lg text-xs transition flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer ${
              activeTab === "attendance"
                ? "font-semibold bg-card text-foreground shadow-sm"
                : "font-medium text-muted-foreground hover:text-foreground"
            }`}
          >
            <span>Attendance & Exceptions</span>
            <span className="px-1.5 py-0.5 rounded-full bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300 text-[10px] font-bold leading-none">
              {exceptionCount}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("requests")}
            className={`px-3.5 py-1.5 rounded-lg text-xs transition flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer ${
              activeTab === "requests"
                ? "font-semibold bg-card text-foreground shadow-sm"
                : "font-medium text-muted-foreground hover:text-foreground"
            }`}
          >
            <span>Leave & Swaps</span>
            <span className="px-1.5 py-0.5 rounded-full bg-blue-100 text-[#1a68ff] dark:bg-blue-950 dark:text-blue-300 text-[10px] font-bold leading-none">
              {pendingReqCount}
            </span>
          </button>
        </div>
      </div>

      {/* Two-Column Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left 8 Columns */}
        <div className="xl:col-span-8 space-y-5">
          {activeTab === "roster" ? (
            <div className="space-y-5">
              {/* Occupancy Forecast Banner */}
              <div className="bg-card rounded-2xl border border-border shadow-sm p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    <h2 className="text-sm font-bold text-foreground">
                      7-Day Occupancy Forecast & Labor Demand Overlay
                    </h2>
                  </div>
                  <span className="text-[11px] text-muted-foreground font-mono">
                    {workspace.weekLabel}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2.5">
                  {workspace.days.map((d) => {
                    const scheduledCount = workspace.staffList.filter(
                      (s) => s.active && workspace.staffSchedules[s.id]?.[d.key]
                    ).length;
                    const isUnderstaffed = scheduledCount < d.recStaff;
                    const barColor =
                      d.occupancy >= 90
                        ? "bg-red-500"
                        : d.occupancy >= 80
                        ? "bg-amber-500"
                        : "bg-[#1a68ff]";

                    return (
                      <div
                        key={d.key}
                        className={`rounded-xl border p-2.5 ${
                          d.isToday
                            ? "border-[#1a68ff] bg-blue-50/40 dark:bg-blue-950/30"
                            : "border-border bg-muted/40"
                        }`}
                      >
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-bold text-foreground">
                            {d.label} {d.dateShort.split(" ")[1]}
                          </span>
                          <span
                            className={`font-extrabold ${
                              d.occupancy >= 90
                                ? "text-red-600 dark:text-red-400"
                                : "text-foreground"
                            }`}
                          >
                            {d.occupancy}%
                          </span>
                        </div>
                        <div className="w-full h-1.5 bg-muted rounded-full overflow-hidden my-1.5">
                          <div
                            className={`h-full ${barColor} rounded-full`}
                            style={{ width: `${d.occupancy}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="text-muted-foreground">Staff:</span>
                          <span
                            className={`font-bold ${
                              isUnderstaffed
                                ? "text-amber-600 dark:text-amber-400"
                                : "text-emerald-700 dark:text-emerald-400"
                            }`}
                          >
                            {scheduledCount}/{d.recStaff}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Filter & Publish Controls Bar */}
              <div className="bg-card rounded-2xl border border-border shadow-sm p-5 space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <div>
                      <label
                        htmlFor="dept-filter"
                        className="block text-[10px] font-bold text-muted-foreground uppercase mb-1"
                      >
                        Department
                      </label>
                      <select
                        id="dept-filter"
                        value={deptFilter}
                        onChange={(e) =>
                          setDeptFilter(
                            e.target.value as "ALL" | RosterDepartment
                          )
                        }
                        className="rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground focus:outline-none focus:border-[#1a68ff] dark:[&>option]:bg-card dark:[&>option]:text-foreground"
                      >
                        <option value="ALL">All Departments</option>
                        <option value="Front Desk">Front Desk (Critical)</option>
                        <option value="Housekeeping">Housekeeping</option>
                        <option value="Security">Security (Critical)</option>
                        <option value="Maintenance">Maintenance</option>
                        <option value="Spa & Concierge">Spa & Concierge</option>
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="shift-filter"
                        className="block text-[10px] font-bold text-muted-foreground uppercase mb-1"
                      >
                        Shift Template
                      </label>
                      <select
                        id="shift-filter"
                        value={shiftFilter}
                        onChange={(e) =>
                          setShiftFilter(
                            e.target.value as "ALL" | ShiftTemplate
                          )
                        }
                        className="rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground focus:outline-none focus:border-[#1a68ff] dark:[&>option]:bg-card dark:[&>option]:text-foreground"
                      >
                        <option value="ALL">All Shifts</option>
                        <option value="Morning">Morning (06:00–14:00)</option>
                        <option value="Swing">Swing (14:00–22:00)</option>
                        <option value="Graveyard">
                          Graveyard (22:00–06:00)
                        </option>
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="staff-status-filter"
                        className="block text-[10px] font-bold text-muted-foreground uppercase mb-1"
                      >
                        Staff Status
                      </label>
                      <select
                        id="staff-status-filter"
                        value={activeStaffFilter}
                        onChange={(e) =>
                          setActiveStaffFilter(
                            e.target.value as "ALL" | "ACTIVE"
                          )
                        }
                        className="rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground focus:outline-none focus:border-[#1a68ff] dark:[&>option]:bg-card dark:[&>option]:text-foreground"
                      >
                        <option value="ALL">Show Active & Historical</option>
                        <option value="ACTIVE">Active Staff Only</option>
                      </select>
                    </div>
                  </div>

                  {/* Publish / Fill Gaps Actions */}
                  <div className="flex flex-wrap items-center gap-2 self-end">
                    {coverageGaps.length > 0 ? (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void postAction({ action: "fill_gaps" })}
                        className="px-3 py-2 rounded-xl border border-border hover:bg-muted text-foreground text-xs font-semibold transition cursor-pointer"
                      >
                        Fill Critical Gaps
                      </button>
                    ) : null}
                    <button
                      type="button"
                      disabled={
                        submitting ||
                        coverageGaps.length > 0 ||
                        workspace.rosterStatus !== "Draft"
                      }
                      onClick={() =>
                        void postAction({ action: "publish_roster" })
                      }
                      className="px-4 py-2 rounded-xl bg-[#1a68ff] hover:bg-[#1557d6] disabled:bg-muted disabled:text-muted-foreground disabled:cursor-not-allowed text-white text-xs font-semibold shadow-sm transition cursor-pointer"
                    >
                      {workspace.rosterStatus === "Published"
                        ? "✓ Roster Published"
                        : "Publish Weekly Roster"}
                    </button>
                  </div>
                </div>

                {/* Critical Coverage Validation Alert */}
                {coverageGaps.length > 0 ? (
                  <div className="rounded-xl bg-red-50 border border-red-200 dark:bg-red-950/40 dark:border-red-900 p-3 text-xs text-red-700 dark:text-red-300 flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div className="leading-relaxed">
                      <strong>
                        Publish Disabled — Critical Shift Coverage Missing:
                      </strong>{" "}
                      {coverageGaps.join(", ")}. Assign coverage or click
                      &ldquo;Fill Critical Gaps&rdquo; before publishing.
                    </div>
                  </div>
                ) : null}

                {/* Legend */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border text-[11px] text-muted-foreground">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-sky-200 dark:bg-sky-800 border border-sky-300 dark:border-sky-700" />
                      Morning (06–14)
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-amber-200 dark:bg-amber-800 border border-amber-300 dark:border-amber-700" />
                      Swing (14–22)
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-indigo-200 dark:bg-indigo-800 border border-indigo-300 dark:border-indigo-700" />
                      Graveyard (22–06)
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-muted border border-border" />
                      Off / Unassigned
                    </span>
                  </div>
                  <span className="text-[11px]">
                    Click any cell to assign or edit shift (Min. 11h rest
                    enforced)
                  </span>
                </div>
              </div>

              {/* Weekly Department Shift Grid */}
              <div className="bg-card rounded-2xl border border-border shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[780px]">
                    <thead>
                      <tr className="border-b border-border bg-muted/60 text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                        <th className="py-3 px-4 w-56 sticky left-0 bg-muted z-10 border-r border-border">
                          Staff & Department
                        </th>
                        {workspace.days.map((d) => (
                          <th
                            key={d.key}
                            className={`py-3 px-2 text-center ${
                              d.isToday
                                ? "text-[#1a68ff] bg-blue-50/40 dark:bg-blue-950/30"
                                : ""
                            }`}
                          >
                            <div>{d.label}</div>
                            <div className="text-[10px] font-medium opacity-75">
                              {d.dateShort}
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border text-xs">
                      {filteredStaff.length === 0 ? (
                        <tr>
                          <td
                            colSpan={8}
                            className="py-10 text-center text-muted-foreground"
                          >
                            No staff members match your current department or
                            status filters.
                          </td>
                        </tr>
                      ) : (
                        filteredStaff.map((s) => (
                          <tr
                            key={s.id}
                            className={`hover:bg-muted/30 transition ${
                              !s.active ? "bg-muted/40" : ""
                            }`}
                          >
                            <td className="py-2.5 px-4 sticky left-0 bg-card z-10 border-r border-border">
                              <div className="flex items-center justify-between gap-2">
                                <div>
                                  <div className="font-bold text-foreground text-xs flex items-center gap-1.5">
                                    <span>{s.name}</span>
                                    {!s.active ? (
                                      <span className="px-1.5 py-0.5 rounded bg-muted text-muted-foreground text-[9px] font-semibold">
                                        Inactive
                                      </span>
                                    ) : null}
                                  </div>
                                  <div className="text-[10px] text-muted-foreground">
                                    {s.dept} • {s.roleTitle}
                                  </div>
                                </div>
                                {activeRole === "HR" ? (
                                  <button
                                    type="button"
                                    disabled={submitting}
                                    onClick={() =>
                                      void postAction({
                                        action: "toggle_staff_active",
                                        empId: s.id,
                                      })
                                    }
                                    className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border cursor-pointer ${
                                      s.active
                                        ? "border-border text-muted-foreground hover:text-red-600 hover:border-red-300"
                                        : "border-emerald-300 text-emerald-700 bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300 dark:bg-emerald-950/40"
                                    }`}
                                  >
                                    {s.active ? "Deact." : "React."}
                                  </button>
                                ) : null}
                              </div>
                            </td>

                            {workspace.days.map((d) => {
                              const shift =
                                workspace.staffSchedules[s.id]?.[d.key] || "";
                              const matchesFilter =
                                shiftFilter === "ALL" || shift === shiftFilter;

                              if (!shift) {
                                return (
                                  <td key={d.key} className="p-1.5 text-center">
                                    <button
                                      type="button"
                                      disabled={!s.active}
                                      onClick={() => handleCellClick(s.id, d.key)}
                                      className="w-full h-11 rounded-lg border border-dashed border-border hover:border-[#1a68ff] hover:bg-blue-50/40 dark:hover:bg-blue-950/30 text-muted-foreground/60 hover:text-[#1a68ff] text-[11px] font-medium transition disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                                    >
                                      {s.active ? "+ Assign" : "—"}
                                    </button>
                                  </td>
                                );
                              }

                              const meta = SHIFT_WINDOWS[shift];
                              return (
                                <td key={d.key} className="p-1.5 text-center">
                                  <button
                                    type="button"
                                    onClick={() => handleCellClick(s.id, d.key)}
                                    className={`w-full h-11 rounded-lg border ${
                                      meta.badge
                                    } px-1 flex flex-col items-center justify-center leading-tight transition hover:brightness-95 cursor-pointer ${
                                      !matchesFilter ? "opacity-25" : ""
                                    }`}
                                  >
                                    <span className="text-[11px] font-bold">
                                      {shift}
                                    </span>
                                    <span className="text-[9px] opacity-80">
                                      {meta.label}
                                    </span>
                                  </button>
                                </td>
                              );
                            })}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : null}

          {activeTab === "attendance" ? (
            <div className="space-y-5">
              {/* Clock-In / Clock-Out Terminal */}
              <div className="bg-card rounded-2xl border border-border shadow-sm p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border">
                  <div>
                    <h2 className="text-sm font-bold text-foreground">
                      Live Clock-In / Clock-Out Terminal
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      Captures server timestamps, flags late arrivals/early
                      outs, and attributes midnight-crossing Graveyard hours to
                      the originating shift date.
                    </p>
                  </div>
                  <div className="text-left sm:text-right shrink-0">
                    <div className="font-mono text-sm font-extrabold text-[#1a68ff]">
                      {liveServerClock}
                    </div>
                    <div className="text-[10px] text-muted-foreground">
                      Server Time (Asia/Manila) • Dec 9, 2026
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                  <div className="sm:col-span-5">
                    <label
                      htmlFor="clock-staff-select"
                      className="block text-[11px] font-semibold text-foreground mb-1"
                    >
                      Select Staff Member
                    </label>
                    <select
                      id="clock-staff-select"
                      value={clockStaffId}
                      onChange={(e) => setClockStaffId(e.target.value)}
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs font-medium text-foreground focus:outline-none focus:border-[#1a68ff] dark:[&>option]:bg-card dark:[&>option]:text-foreground"
                    >
                      {activeStaff.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.dept})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-3">
                    <label
                      htmlFor="clock-time-input"
                      className="block text-[11px] font-semibold text-foreground mb-1"
                    >
                      Simulated Punch Time
                    </label>
                    <input
                      id="clock-time-input"
                      type="time"
                      value={clockTime}
                      onChange={(e) => setClockTime(e.target.value)}
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs font-mono text-foreground focus:outline-none focus:border-[#1a68ff]"
                    />
                  </div>

                  <div className="sm:col-span-4 flex gap-2">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() =>
                        void postAction({
                          action: "clock_punch",
                          empId: clockStaffId,
                          punchType: "IN",
                          timeVal: clockTime,
                        })
                      }
                      className="flex-1 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold py-2 px-3 rounded-lg shadow-sm transition cursor-pointer"
                    >
                      Clock In
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() =>
                        void postAction({
                          action: "clock_punch",
                          empId: clockStaffId,
                          punchType: "OUT",
                          timeVal: clockTime,
                        })
                      }
                      className="flex-1 bg-foreground hover:opacity-90 disabled:opacity-50 text-background text-xs font-semibold py-2 px-3 rounded-lg shadow-sm transition cursor-pointer"
                    >
                      Clock Out
                    </button>
                  </div>
                </div>
              </div>

              {/* Attendance Logs Table */}
              <div className="bg-card rounded-2xl border border-border shadow-sm p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-foreground">
                      Attendance Records & Flagged Exceptions
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Status Flow: Clocked In → Clocked Out / Flagged
                      Exception. Edits require a logged reason.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Filter attendance status"
                      value={attendanceStatusFilter}
                      onChange={(e) =>
                        setAttendanceStatusFilter(
                          e.target.value as "ALL" | AttendanceStatus
                        )
                      }
                      className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-foreground focus:outline-none focus:border-[#1a68ff] dark:[&>option]:bg-card dark:[&>option]:text-foreground"
                    >
                      <option value="ALL">All Logs</option>
                      <option value="Flagged Exception">
                        Flagged Exceptions Only
                      </option>
                      <option value="Clocked In">Currently Clocked In</option>
                      <option value="Clocked Out">Clocked Out (Verified)</option>
                    </select>
                    <button
                      type="button"
                      onClick={handleExportCsv}
                      className="px-3 py-1.5 rounded-lg bg-foreground hover:opacity-90 text-background text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export CSV</span>
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[700px]">
                    <thead>
                      <tr className="border-b border-border bg-muted/60 text-[11px] font-bold text-muted-foreground uppercase">
                        <th className="py-2.5 px-3">Staff & Dept</th>
                        <th className="py-2.5 px-3">Shift Date & Template</th>
                        <th className="py-2.5 px-3">Clock In / Out</th>
                        <th className="py-2.5 px-3">Status & Flags</th>
                        <th className="py-2.5 px-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border text-xs">
                      {filteredAttendance.length === 0 ? (
                        <tr>
                          <td
                            colSpan={5}
                            className="py-8 text-center text-muted-foreground"
                          >
                            No attendance logs match this filter.
                          </td>
                        </tr>
                      ) : (
                        filteredAttendance.map((a) => {
                          const emp = workspace.staffList.find(
                            (s) => s.id === a.empId
                          ) || {
                            name: a.empId,
                            dept: "Unknown",
                            active: false,
                          };
                          const badgeStyle =
                            a.status === "Flagged Exception"
                              ? "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800"
                              : a.status === "Clocked In"
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800"
                              : "bg-muted text-muted-foreground border-border";

                          return (
                            <tr key={a.id} className="hover:bg-muted/30">
                              <td className="py-3 px-3">
                                <div className="font-bold text-foreground">
                                  {emp.name}{" "}
                                  {!emp.active ? (
                                    <span className="text-[10px] text-muted-foreground font-normal">
                                      (Historical)
                                    </span>
                                  ) : null}
                                </div>
                                <div className="text-[11px] text-muted-foreground">
                                  {emp.dept} • {a.id}
                                </div>
                              </td>
                              <td className="py-3 px-3">
                                <div className="font-semibold text-foreground">
                                  {a.shiftDate} • {a.shiftType}
                                </div>
                                {a.overnightAttr ? (
                                  <div className="text-[10px] text-indigo-600 dark:text-indigo-400 font-medium">
                                    Midnight-Cross Attributed to Originating
                                    Date
                                  </div>
                                ) : null}
                              </td>
                              <td className="py-3 px-3 font-mono text-foreground">
                                <span>
                                  IN: <strong>{a.clockIn}</strong>
                                </span>
                                <span className="mx-1 text-muted-foreground">
                                  |
                                </span>
                                <span>
                                  OUT: <strong>{a.clockOut || "—"}</strong>
                                </span>
                              </td>
                              <td className="py-3 px-3">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${badgeStyle}`}
                                >
                                  {a.status}
                                </span>
                                {a.flag ? (
                                  <div className="text-[11px] text-red-600 dark:text-red-400 font-semibold mt-0.5">
                                    {a.flag}
                                  </div>
                                ) : null}
                              </td>
                              <td className="py-3 px-3 text-right">
                                {activeRole === "Manager" ||
                                activeRole === "HR" ? (
                                  <button
                                    type="button"
                                    onClick={() => setEditingLog(a)}
                                    className="px-2.5 py-1 rounded-lg border border-border hover:bg-muted text-foreground text-[11px] font-semibold transition cursor-pointer"
                                  >
                                    {a.status === "Flagged Exception"
                                      ? "Resolve / Edit"
                                      : "Edit Punch"}
                                  </button>
                                ) : (
                                  <span className="text-[11px] text-muted-foreground">
                                    Read-Only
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
            </div>
          ) : null}

          {activeTab === "requests" ? (
            <div className="bg-card rounded-2xl border border-border shadow-sm p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border">
                <div>
                  <h2 className="text-sm font-bold text-foreground">
                    Leave & Shift-Swap Requests
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Shift swaps require{" "}
                    <strong className="text-foreground">Peer Acceptance</strong>{" "}
                    before a Department Manager can approve and update the
                    weekly roster.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setRequestModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1a68ff] hover:bg-[#1557d6] text-white text-xs font-semibold shadow-sm transition self-start sm:self-auto cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Submit Leave / Swap
                </button>
              </div>

              {workspace.leaveSwapRequests.length === 0 ? (
                <div className="py-8 text-center text-xs text-muted-foreground">
                  No leave or shift-swap requests submitted.
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {workspace.leaveSwapRequests.map((r) => {
                    const emp = workspace.staffList.find(
                      (s) => s.id === r.empId
                    );
                    const peer = r.peerId
                      ? workspace.staffList.find((s) => s.id === r.peerId)
                      : null;

                    const badgeStyles: Record<RequestStatus, string> = {
                      Submitted: "bg-muted text-muted-foreground border-border",
                      "Peer Accepted":
                        "bg-blue-50 text-[#1a68ff] border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800",
                      Approved:
                        "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800",
                      Rejected:
                        "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800",
                    };

                    return (
                      <div
                        key={r.id}
                        className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-bold text-foreground">
                              {r.id}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${badgeStyles[r.status]}`}
                            >
                              {r.status}
                            </span>
                            <span className="text-xs font-bold text-foreground">
                              {r.type}: {emp?.name || r.empId}{" "}
                              {peer ? `⇄ ${peer.name}` : ""}
                            </span>
                          </div>
                          <div className="text-xs text-muted-foreground">
                            Date:{" "}
                            <strong className="text-foreground">
                              {r.dateKey}
                            </strong>{" "}
                            • {r.notes}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
                          {r.type === "Shift Swap" &&
                          r.status === "Submitted" ? (
                            <>
                              <button
                                type="button"
                                disabled={submitting}
                                onClick={() =>
                                  void patchRecord(r.id, {
                                    action: "peer_accept_swap",
                                  })
                                }
                                className="px-3 py-1.5 rounded-lg bg-[#1a68ff] hover:bg-[#1557d6] text-white text-[11px] font-semibold transition cursor-pointer"
                              >
                                Peer Accept Swap
                              </button>
                              <button
                                type="button"
                                disabled={submitting}
                                onClick={() =>
                                  void patchRecord(r.id, {
                                    action: "decide_request",
                                    decision: "Rejected",
                                  })
                                }
                                className="px-2.5 py-1.5 rounded-lg border border-border hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 text-muted-foreground text-[11px] font-semibold cursor-pointer"
                              >
                                Reject
                              </button>
                            </>
                          ) : (r.type === "Shift Swap" &&
                              r.status === "Peer Accepted") ||
                            (r.type === "Leave" && r.status === "Submitted") ? (
                            <>
                              <button
                                type="button"
                                disabled={submitting}
                                onClick={() =>
                                  void patchRecord(r.id, {
                                    action: "decide_request",
                                    decision: "Approved",
                                  })
                                }
                                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold transition cursor-pointer"
                              >
                                Manager Approve
                              </button>
                              <button
                                type="button"
                                disabled={submitting}
                                onClick={() =>
                                  void patchRecord(r.id, {
                                    action: "decide_request",
                                    decision: "Rejected",
                                  })
                                }
                                className="px-2.5 py-1.5 rounded-lg border border-border hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 text-muted-foreground text-[11px] font-semibold cursor-pointer"
                              >
                                Reject
                              </button>
                            </>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground italic">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Finalized
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : null}
        </div>

        {/* Right Sticky 4 Columns */}
        <ShiftHandoverPanel
          staffList={workspace.staffList}
          staffSchedules={workspace.staffSchedules}
          attendanceLogs={workspace.attendanceLogs}
          auditTrail={workspace.auditTrail}
          todayKey={TODAY_KEY}
          handoverOutgoing={handoverOutgoing}
          handoverIncoming={handoverIncoming}
          submitting={submitting}
          onOutgoingChange={setHandoverOutgoing}
          onIncomingChange={setHandoverIncoming}
          onExecuteHandover={() =>
            void postAction({
              action: "handover",
              outId: handoverOutgoing,
              inId: handoverIncoming,
            })
          }
        />
      </div>

      {/* Modals */}
      {editingEmp && editingDay ? (
        <ShiftModal
          emp={editingEmp}
          day={editingDay}
          days={workspace.days}
          staffSchedules={workspace.staffSchedules}
          submitting={submitting}
          onClose={() => setEditingCell(null)}
          onSave={async (shift, overrideReason) => {
            const ok = await postAction({
              action: "assign_shift",
              empId: editingEmp.id,
              dayKey: editingDay.key,
              shift,
              overrideReason,
            });
            if (ok) setEditingCell(null);
          }}
        />
      ) : null}

      {editingLog ? (
        <ExceptionModal
          log={editingLog}
          empName={
            workspace.staffList.find((s) => s.id === editingLog.empId)?.name ||
            editingLog.empId
          }
          submitting={submitting}
          onClose={() => setEditingLog(null)}
          onSave={async (clockIn, clockOut, reason) => {
            const ok = await patchRecord(editingLog.id, {
              action: "resolve_exception",
              clockIn,
              clockOut,
              reason,
            });
            if (ok) setEditingLog(null);
          }}
        />
      ) : null}

      {requestModalOpen ? (
        <RequestModal
          activeStaff={activeStaff}
          days={workspace.days}
          submitting={submitting}
          onClose={() => setRequestModalOpen(false)}
          onSubmit={async (payload: {
            type: RequestType;
            empId: string;
            peerId: string | null;
            dateKey: string;
            notes: string;
          }) => {
            const ok = await postAction({
              action: "submit_request",
              ...payload,
            });
            if (ok) setRequestModalOpen(false);
          }}
        />
      ) : null}
    </div>
  );
}
