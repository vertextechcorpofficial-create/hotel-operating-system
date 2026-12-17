"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileWarning,
  Lock,
  Plus,
  Receipt,
  Search,
  Send,
  ShieldAlert,
  Wrench,
  X,
} from "lucide-react";
import { formatManilaTimeLabel, formatPeso } from "../lib/security-engine";
import type {
  IncidentCategory,
  IncidentSeverity,
  IncidentStatus,
  ReservationOption,
  RoomOption,
  SecurityIncident,
} from "../types";

interface IncidentsTabProps {
  incidents: SecurityIncident[];
  rooms: RoomOption[];
  reservations: ReservationOption[];
  canManageClosuresAndFolio: boolean;
  onFileIncident: (payload: {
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
  }) => Promise<boolean>;
  onIncidentAction: (
    incidentId: number,
    payload: Record<string, unknown>
  ) => Promise<SecurityIncident | null>;
}

const CATEGORIES: IncidentCategory[] = [
  "Medical",
  "Noise/Disturbance",
  "Property Damage",
  "Theft/Loss",
  "Fire/Safety",
  "Access Breach",
];

const STATUS_LABEL: Record<IncidentStatus, string> = {
  reported: "Reported",
  investigating: "Investigating",
  action_taken: "Action Taken",
  closed: "Closed",
};

export function IncidentsTab({
  incidents,
  rooms,
  reservations,
  canManageClosuresAndFolio,
  onFileIncident,
  onIncidentAction,
}: IncidentsTabProps) {
  const [search, setSearch] = useState("");
  const [severityFilter, setSeverityFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [confidentialOnly, setConfidentialOnly] = useState(false);

  const [fileModalOpen, setFileModalOpen] = useState(false);
  const [selectedIncidentId, setSelectedIncidentId] = useState<number | null>(
    null
  );
  const [submitting, setSubmitting] = useState(false);

  // File Incident form state
  const [category, setCategory] = useState<IncidentCategory>("Property Damage");
  const [severity, setSeverity] = useState<IncidentSeverity>("major");
  const [title, setTitle] = useState("");
  const [location, setLocation] = useState("");
  const [selectedRoomId, setSelectedRoomId] = useState("");
  const [selectedReservationId, setSelectedReservationId] = useState("");
  const [damageAmountInput, setDamageAmountInput] = useState("");
  const [isConfidential, setIsConfidential] = useState(false);
  const [description, setDescription] = useState("");

  // Drawer action state
  const [noteInput, setNoteInput] = useState("");
  const [closeNotes, setCloseNotes] = useState("");
  const [damageInput, setDamageInput] = useState("");
  const [drawerReservationId, setDrawerReservationId] = useState("");

  const activeIncident = useMemo(
    () => incidents.find((i) => i.id === selectedIncidentId) ?? null,
    [incidents, selectedIncidentId]
  );

  const stats = useMemo(() => {
    const open = incidents.filter((i) => i.status !== "closed");
    return {
      openCount: open.length,
      criticalCount: open.filter((i) => i.severity === "critical").length,
      damagePendingCount: incidents.filter(
        (i) => (i.damageAmount ?? 0) > 0 && !i.damagePosted
      ).length,
      closedCount: incidents.filter((i) => i.status === "closed").length,
    };
  }, [incidents]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return incidents.filter((inc) => {
      if (severityFilter !== "all" && inc.severity !== severityFilter)
        return false;
      if (categoryFilter !== "all" && inc.category !== categoryFilter)
        return false;
      if (statusFilter !== "all" && inc.status !== statusFilter) return false;
      if (confidentialOnly && !inc.isConfidential) return false;
      if (!q) return true;
      return (
        inc.incidentCode.toLowerCase().includes(q) ||
        inc.title.toLowerCase().includes(q) ||
        inc.location.toLowerCase().includes(q) ||
        (inc.roomNumber ?? "").toLowerCase().includes(q)
      );
    });
  }, [
    incidents,
    search,
    severityFilter,
    categoryFilter,
    statusFilter,
    confidentialOnly,
  ]);

  function openDrawer(inc: SecurityIncident) {
    setSelectedIncidentId(inc.id);
    setNoteInput("");
    setCloseNotes("");
    setDamageInput(inc.damageAmount ? String(inc.damageAmount) : "");
    setDrawerReservationId(
      inc.reservationId ? String(inc.reservationId) : ""
    );
  }

  async function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    const matchedRoom = rooms.find((r) => String(r.id) === selectedRoomId);
    const parsedDamage = Number(damageAmountInput);
    const ok = await onFileIncident({
      category,
      severity,
      title,
      description,
      location,
      roomId: matchedRoom ? matchedRoom.id : null,
      roomNumber: matchedRoom ? matchedRoom.roomNumber : null,
      reservationId: selectedReservationId
        ? Number(selectedReservationId)
        : null,
      isConfidential,
      damageAmount:
        Number.isFinite(parsedDamage) && parsedDamage > 0
          ? parsedDamage
          : null,
    });
    setSubmitting(false);
    if (ok) {
      setFileModalOpen(false);
      setTitle("");
      setLocation("");
      setDescription("");
      setSelectedRoomId("");
      setSelectedReservationId("");
      setDamageAmountInput("");
      setIsConfidential(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <FileWarning className="w-4 h-4" />
            </div>
            <h1 className="text-2xl font-extrabold text-foreground tracking-tight">
              Incident Logbook
            </h1>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Formal safety, medical, disturbance, and property damage reports with RBAC Confidentiality Shield &amp; Folio recovery.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setFileModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold rounded-xl shadow-xs transition cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>File Incident Report</span>
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-amber-200/80 dark:border-amber-900/60 bg-gradient-to-br from-white via-amber-50/40 to-amber-100/50 dark:from-card dark:via-amber-950/20 dark:to-amber-950/40 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">
              Open Incidents
            </span>
            <div className="w-8 h-8 rounded-xl bg-amber-500 text-white flex items-center justify-center">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-amber-950 dark:text-amber-100 mt-2">
            {stats.openCount}
          </div>
          <div className="text-[11px] font-medium text-amber-700/80 dark:text-amber-300/80 mt-1">
            Awaiting action or sign-off
          </div>
        </div>

        <div className="rounded-2xl border border-rose-200/80 dark:border-rose-900/60 bg-gradient-to-br from-white via-rose-50/40 to-rose-100/50 dark:from-card dark:via-rose-950/20 dark:to-rose-950/40 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-rose-700 dark:text-rose-400">
              Critical Escalations
            </span>
            <div className="w-8 h-8 rounded-xl bg-rose-600 text-white flex items-center justify-center">
              <ShieldAlert className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-rose-600 dark:text-rose-400 mt-2">
            {stats.criticalCount}
          </div>
          <div className="text-[11px] font-medium text-rose-700/80 dark:text-rose-300/80 mt-1">
            Immediate Duty Mgr + GM alert
          </div>
        </div>

        <div className="rounded-2xl border border-blue-200/80 dark:border-blue-900/60 bg-gradient-to-br from-white via-blue-50/40 to-blue-100/50 dark:from-card dark:via-blue-950/20 dark:to-blue-950/40 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-blue-700 dark:text-blue-400">
              Pending Damage Recovery
            </span>
            <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center">
              <Receipt className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-blue-950 dark:text-blue-100 mt-2">
            {stats.damagePendingCount}
          </div>
          <div className="text-[11px] font-medium text-blue-700/80 dark:text-blue-300/80 mt-1">
            Assessed damage awaiting folio post
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-900/60 bg-gradient-to-br from-white via-emerald-50/40 to-emerald-100/50 dark:from-card dark:via-emerald-950/20 dark:to-emerald-950/40 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              Closed &amp; Immutable
            </span>
            <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-emerald-700 dark:text-emerald-400 mt-2">
            {stats.closedCount}
          </div>
          <div className="text-[11px] font-medium text-emerald-700/80 dark:text-emerald-300/80 mt-1">
            SLA Target: ≥95% within 48h
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search incident code, title, location, or room..."
            className="w-full pl-10 pr-4 py-2 text-xs sm:text-sm bg-card border border-border rounded-xl text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-amber-500 transition"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="px-3 py-2 text-xs font-semibold bg-card border border-border rounded-xl text-foreground cursor-pointer"
          >
            <option value="all">All Severities</option>
            <option value="critical">Critical</option>
            <option value="major">Major</option>
            <option value="minor">Minor</option>
          </select>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 text-xs font-semibold bg-card border border-border rounded-xl text-foreground cursor-pointer"
          >
            <option value="all">All Categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs font-semibold bg-card border border-border rounded-xl text-foreground cursor-pointer"
          >
            <option value="all">All Statuses</option>
            <option value="reported">Reported</option>
            <option value="investigating">Investigating</option>
            <option value="action_taken">Action Taken</option>
            <option value="closed">Closed</option>
          </select>
          <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-card border border-border rounded-xl text-foreground cursor-pointer select-none">
            <input
              type="checkbox"
              checked={confidentialOnly}
              onChange={(e) => setConfidentialOnly(e.target.checked)}
              className="rounded accent-amber-600"
            />
            <span>Confidential Only</span>
          </label>
        </div>
      </div>

      {/* Incidents Table */}
      <div className="bg-card rounded-2xl border border-border shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-muted/50 border-b border-border text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Incident &amp; Location</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Severity</th>
                <th className="px-4 py-3">Damage / Links</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70 text-xs">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-10 text-center text-muted-foreground"
                  >
                    No incidents match your active filters.
                  </td>
                </tr>
              ) : (
                filtered.map((inc) => (
                  <tr
                    key={inc.id}
                    onClick={() => openDrawer(inc)}
                    className="transition hover:bg-muted/40 cursor-pointer"
                  >
                    <td className="px-4 py-3.5 font-mono font-bold text-foreground whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        {inc.isConfidential && (
                          <Lock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        )}
                        <span>{inc.incidentCode}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-foreground">
                        {inc.title}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {inc.location} • {formatManilaTimeLabel(inc.occurredAt)}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-muted text-foreground">
                        {inc.category}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      {inc.severity === "critical" ? (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-950/80 dark:text-rose-300">
                          Critical
                        </span>
                      ) : inc.severity === "major" ? (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-700 dark:bg-amber-950/80 dark:text-amber-300">
                          Major
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          Minor
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap text-[11px]">
                      {inc.damageAmount ? (
                        <span
                          className={
                            inc.damagePosted
                              ? "font-semibold text-emerald-600 dark:text-emerald-400"
                              : "font-semibold text-amber-600 dark:text-amber-400"
                          }
                        >
                          {formatPeso(inc.damageAmount)}{" "}
                          {inc.damagePosted ? "(Billed)" : "(Pending)"}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          inc.status === "closed"
                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300"
                            : inc.status === "action_taken"
                            ? "bg-blue-100 text-blue-700 dark:bg-blue-950/80 dark:text-blue-300"
                            : inc.status === "investigating"
                            ? "bg-amber-100 text-amber-700 dark:bg-amber-950/80 dark:text-amber-300"
                            : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                        }`}
                      >
                        {STATUS_LABEL[inc.status]}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openDrawer(inc);
                        }}
                        className="px-3 py-1.5 rounded-lg border border-border text-[11px] font-semibold text-foreground hover:bg-muted cursor-pointer"
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* File Incident Modal */}
      {fileModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="File Incident Report"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 backdrop-blur-sm p-4 animate-in fade-in duration-200"
          onClick={(e) => {
            if (e.target === e.currentTarget) setFileModalOpen(false);
          }}
        >
          <div className="bg-card border border-border rounded-2xl shadow-xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-200 ease-out">
            <div className="px-5 py-4 border-b border-border flex items-center justify-between">
              <h3 className="text-base font-bold text-foreground">
                File Formal Incident Report
              </h3>
              <button
                type="button"
                onClick={() => setFileModalOpen(false)}
                className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={handleCreateSubmit}
              className="p-5 space-y-4 text-xs max-h-[80vh] overflow-y-auto"
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-foreground mb-1">
                    Category <span className="text-red-500 dark:text-red-400">*</span>
                  </label>
                  <select
                    value={category}
                    onChange={(e) =>
                      setCategory(e.target.value as IncidentCategory)
                    }
                    className="w-full px-3 py-2 rounded-xl bg-background border border-border text-foreground"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-foreground mb-1">
                    Severity <span className="text-red-500 dark:text-red-400">*</span>
                  </label>
                  <select
                    value={severity}
                    onChange={(e) =>
                      setSeverity(e.target.value as IncidentSeverity)
                    }
                    className="w-full px-3 py-2 rounded-xl bg-background border border-border text-foreground"
                  >
                    <option value="minor">Minor</option>
                    <option value="major">Major</option>
                    <option value="critical">Critical</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-foreground mb-1">
                  Incident Title <span className="text-red-500 dark:text-red-400">*</span>
                </label>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Short descriptive title..."
                  className="w-full px-3 py-2 rounded-xl bg-background border border-border text-foreground"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-foreground mb-1">
                    Exact Location <span className="text-red-500 dark:text-red-400">*</span>
                  </label>
                  <input
                    required
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="e.g., 3rd Floor • Room 305"
                    className="w-full px-3 py-2 rounded-xl bg-background border border-border text-foreground"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-foreground mb-1">
                    Linked Room (Optional)
                  </label>
                  <select
                    value={selectedRoomId}
                    onChange={(e) => setSelectedRoomId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-background border border-border text-foreground"
                  >
                    <option value="">Common Area / Non-Room</option>
                    {rooms.map((r) => (
                      <option key={r.id} value={String(r.id)}>
                        Room {r.roomNumber} ({r.roomType})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-foreground mb-1">
                    Linked Reservation (Optional)
                  </label>
                  <select
                    value={selectedReservationId}
                    onChange={(e) => setSelectedReservationId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-background border border-border text-foreground"
                  >
                    <option value="">None</option>
                    {reservations.map((res) => (
                      <option key={res.id} value={String(res.id)}>
                        #{res.id} • {res.guestName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-foreground mb-1">
                    Assessed Damage (₱, Optional)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={damageAmountInput}
                    onChange={(e) => setDamageAmountInput(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-3 py-2 rounded-xl bg-background border border-border text-foreground"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-foreground mb-1">
                  Detailed Narrative <span className="text-red-500 dark:text-red-400">*</span>
                </label>
                <textarea
                  required
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe observations, witnesses, and immediate actions taken..."
                  className="w-full px-3 py-2 rounded-xl bg-background border border-border text-foreground"
                />
              </div>

              <label className="flex items-center gap-2 p-3 rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/60 dark:bg-amber-950/30 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isConfidential}
                  onChange={(e) => setIsConfidential(e.target.checked)}
                  className="accent-amber-600"
                />
                <span className="font-semibold text-foreground">
                  Mark Confidential (Restricted to Duty Manager &amp; GM)
                </span>
              </label>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setFileModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-border text-foreground font-semibold hover:bg-muted cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? "Filing..." : "Submit Incident"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Slide-Over Incident Detail Drawer */}
      {activeIncident && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Incident ${activeIncident.incidentCode}`}
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/45 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedIncidentId(null);
          }}
        >
          <div className="bg-card border-l border-border w-full max-w-xl h-full flex flex-col shadow-2xl animate-in slide-in-from-right duration-200 ease-out">
            <div className="px-5 py-4 border-b border-border flex items-center justify-between shrink-0">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-muted-foreground">
                    {activeIncident.incidentCode}
                  </span>
                  {activeIncident.isConfidential && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                      <Lock className="w-3 h-3" />
                      Confidential
                    </span>
                  )}
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-muted text-foreground">
                    {STATUS_LABEL[activeIncident.status]}
                  </span>
                </div>
                <h3 className="text-base font-extrabold text-foreground mt-1">
                  {activeIncident.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedIncidentId(null)}
                className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
              {/* Overview */}
              <div className="rounded-xl bg-muted/40 border border-border p-4 space-y-2">
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div>
                    <span className="text-muted-foreground">Category:</span>{" "}
                    <strong className="text-foreground">
                      {activeIncident.category}
                    </strong>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Severity:</span>{" "}
                    <strong className="text-foreground uppercase">
                      {activeIncident.severity}
                    </strong>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Location:</span>{" "}
                    <strong className="text-foreground">
                      {activeIncident.location}
                    </strong>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Reported By:</span>{" "}
                    <strong className="text-foreground">
                      {activeIncident.reportedBy}
                    </strong>
                  </div>
                </div>
                <p className="text-foreground leading-relaxed pt-2 border-t border-border/70">
                  {activeIncident.description}
                </p>
              </div>

              {/* Cross-Module Actions (only when open) */}
              {activeIncident.status !== "closed" && (
                <div className="space-y-3">
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Investigation &amp; Cross-Module Actions
                  </h4>

                  <div className="flex flex-wrap gap-2">
                    {(["reported", "investigating", "action_taken"] as const).map(
                      (st) => (
                        <button
                          key={st}
                          type="button"
                          disabled={activeIncident.status === st}
                          onClick={() =>
                            onIncidentAction(activeIncident.id, {
                              action: "update_status",
                              status: st,
                            })
                          }
                          className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                            activeIncident.status === st
                              ? "bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900"
                              : "bg-background border-border text-foreground hover:bg-muted"
                          }`}
                        >
                          {STATUS_LABEL[st]}
                        </button>
                      )
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      disabled={Boolean(activeIncident.linkedMaintenanceId)}
                      onClick={() =>
                        onIncidentAction(activeIncident.id, {
                          action: "spawn_maintenance",
                        })
                      }
                      className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-background hover:bg-muted font-semibold disabled:opacity-60 cursor-pointer"
                    >
                      <Wrench className="w-3.5 h-3.5 text-blue-600" />
                      {activeIncident.linkedMaintenanceId
                        ? `Linked: ${activeIncident.linkedMaintenanceId}`
                        : "Spawn Engineering Ticket"}
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(activeIncident.linkedGuestRelationsId)}
                      onClick={() =>
                        onIncidentAction(activeIncident.id, {
                          action: "link_guest_relations",
                        })
                      }
                      className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-background hover:bg-muted font-semibold disabled:opacity-60 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5 text-amber-600" />
                      {activeIncident.linkedGuestRelationsId
                        ? `Linked: ${activeIncident.linkedGuestRelationsId}`
                        : "Link Guest Relations Case"}
                    </button>
                  </div>

                  {/* Property Damage Folio Recovery */}
                  <div className="rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/40 dark:bg-blue-950/20 p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-foreground">
                        Property Damage Folio Recovery
                      </span>
                      {activeIncident.damagePosted && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                          Posted to Folio
                        </span>
                      )}
                    </div>
                    {activeIncident.damagePosted ? (
                      <div className="text-[11px] text-emerald-700 dark:text-emerald-300 font-semibold">
                        Approved charge of{" "}
                        {formatPeso(activeIncident.damageAmount)} posted (double-billing guard active).
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="number"
                          min={1}
                          step="0.01"
                          value={damageInput}
                          onChange={(e) => setDamageInput(e.target.value)}
                          placeholder="Amount (₱)"
                          className="px-2.5 py-1.5 rounded-lg bg-background border border-border text-foreground"
                        />
                        <select
                          value={drawerReservationId}
                          onChange={(e) =>
                            setDrawerReservationId(e.target.value)
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-background border border-border text-foreground"
                        >
                          <option value="">
                            {activeIncident.roomNumber
                              ? `Room ${activeIncident.roomNumber}`
                              : "Select Reservation..."}
                          </option>
                          {reservations.map((res) => (
                            <option key={res.id} value={String(res.id)}>
                              #{res.id} • {res.guestName}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={!canManageClosuresAndFolio}
                          onClick={() =>
                            onIncidentAction(activeIncident.id, {
                              action: "post_damage_folio",
                              damageAmount: Number(damageInput),
                              reservationId: drawerReservationId
                                ? Number(drawerReservationId)
                                : null,
                            })
                          }
                          className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold disabled:opacity-50 cursor-pointer"
                        >
                          Post to Folio
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Timeline */}
              <div className="space-y-2.5">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Audit Timeline &amp; Statements
                </h4>
                <div className="space-y-2">
                  {activeIncident.timeline.map((entry) => (
                    <div
                      key={entry.id}
                      className="rounded-xl border border-border bg-background p-3"
                    >
                      <div className="flex items-center justify-between text-[10px] text-muted-foreground mb-1">
                        <span className="font-bold text-foreground">
                          {entry.actor}
                        </span>
                        <span>{formatManilaTimeLabel(entry.timestamp)}</span>
                      </div>
                      <p className="text-foreground leading-relaxed">
                        {entry.message}
                      </p>
                    </div>
                  ))}
                </div>

                {/* Add Statement or Addendum */}
                <div className="flex gap-2">
                  <input
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    placeholder={
                      activeIncident.status === "closed"
                        ? "Append immutable addendum note..."
                        : "Add statement or investigation note..."
                    }
                    className="flex-1 px-3 py-2 rounded-xl bg-background border border-border text-foreground"
                  />
                  <button
                    type="button"
                    disabled={!noteInput.trim()}
                    onClick={async () => {
                      const updated = await onIncidentAction(
                        activeIncident.id,
                        {
                          action:
                            activeIncident.status === "closed"
                              ? "append_addendum"
                              : "add_statement",
                          message: noteInput.trim(),
                        }
                      );
                      if (updated) setNoteInput("");
                    }}
                    className="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    {activeIncident.status === "closed"
                      ? "Add Addendum"
                      : "Add Note"}
                  </button>
                </div>
              </div>

              {/* Close Incident Section */}
              {activeIncident.status !== "closed" ? (
                canManageClosuresAndFolio && (
                  <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/40 dark:bg-emerald-950/20 p-4 space-y-2.5">
                    <div className="font-bold text-foreground">
                      Duty Manager Sign-Off &amp; Closure
                    </div>
                    <textarea
                      rows={2}
                      value={closeNotes}
                      onChange={(e) => setCloseNotes(e.target.value)}
                      placeholder="Final resolution notes (closing makes the record immutable)..."
                      className="w-full px-3 py-2 rounded-xl bg-background border border-border text-foreground"
                    />
                    <button
                      type="button"
                      disabled={closeNotes.trim().length < 6}
                      onClick={() =>
                        onIncidentAction(activeIncident.id, {
                          action: "close_incident",
                          resolutionNotes: closeNotes.trim(),
                        })
                      }
                      className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold disabled:opacity-50 cursor-pointer"
                    >
                      Sign Off &amp; Close Incident
                    </button>
                  </div>
                )
              ) : (
                <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/40 dark:bg-emerald-950/20 p-3.5 text-[11px]">
                  <div className="font-bold text-emerald-700 dark:text-emerald-300">
                    Closed by {activeIncident.reviewedBy} •{" "}
                    {formatManilaTimeLabel(activeIncident.closedAt)}
                  </div>
                  <div className="text-foreground mt-1">
                    {activeIncident.resolutionNotes}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
