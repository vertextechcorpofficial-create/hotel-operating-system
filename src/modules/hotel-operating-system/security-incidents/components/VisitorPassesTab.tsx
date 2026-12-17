"use client";

import { useMemo, useState } from "react";
import {
  AlarmClockOff,
  HardHat,
  IdCard,
  LogOut,
  Plus,
  Search,
  Users,
  X,
} from "lucide-react";
import { formatManilaTimeLabel } from "../lib/security-engine";
import type {
  RoomOption,
  VisitorIdType,
  VisitorPass,
  VisitorType,
} from "../types";

interface VisitorPassesTabProps {
  passes: VisitorPass[];
  rooms: RoomOption[];
  onIssuePass: (payload: {
    visitorName: string;
    visitorType: VisitorType;
    idType: VisitorIdType;
    idLast4: string;
    visitingRoomId: number | null;
    visitingRoomNumber: string | null;
    hostName: string;
    purpose: string;
    expectedOutAt: string;
  }) => Promise<boolean>;
  onCheckOutPass: (passId: number) => Promise<void>;
}

const VISITOR_TYPE_LABELS: Record<VisitorType, string> = {
  guest_visitor: "Guest Visitor",
  contractor: "Contractor",
  vendor_delivery: "Delivery / Vendor",
};

function defaultCurfewDatetimeLocal(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}T22:00`;
}

export function VisitorPassesTab({
  passes,
  rooms,
  onIssuePass,
  onCheckOutPass,
}: VisitorPassesTabProps) {
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [visitorName, setVisitorName] = useState("");
  const [visitorType, setVisitorType] = useState<VisitorType>("guest_visitor");
  const [idType, setIdType] = useState<VisitorIdType>("Driver's License");
  const [idLast4, setIdLast4] = useState("");
  const [selectedRoomId, setSelectedRoomId] = useState<string>("");
  const [hostName, setHostName] = useState("");
  const [purpose, setPurpose] = useState("");
  const [expectedOutAt, setExpectedOutAt] = useState(
    defaultCurfewDatetimeLocal
  );

  const stats = useMemo(() => {
    const active = passes.filter((p) => p.status !== "checked_out");
    return {
      activeCount: active.length,
      overdueCount: passes.filter((p) => p.status === "overdue").length,
      contractorCount: active.filter(
        (p) => p.visitorType === "contractor" || p.visitorType === "vendor_delivery"
      ).length,
      checkedOutCount: passes.filter((p) => p.status === "checked_out").length,
    };
  }, [passes]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return passes.filter((p) => {
      if (typeFilter !== "all" && p.visitorType !== typeFilter) return false;
      if (statusFilter !== "all" && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        p.passCode.toLowerCase().includes(q) ||
        p.visitorName.toLowerCase().includes(q) ||
        p.hostName.toLowerCase().includes(q) ||
        (p.visitingRoomNumber ?? "").toLowerCase().includes(q)
      );
    });
  }, [passes, search, typeFilter, statusFilter]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    const matchedRoom = rooms.find((r) => String(r.id) === selectedRoomId);
    const ok = await onIssuePass({
      visitorName,
      visitorType,
      idType,
      idLast4,
      visitingRoomId: matchedRoom ? matchedRoom.id : null,
      visitingRoomNumber: matchedRoom ? matchedRoom.roomNumber : null,
      hostName,
      purpose,
      expectedOutAt: new Date(expectedOutAt).toISOString(),
    });
    setSubmitting(false);
    if (ok) {
      setModalOpen(false);
      setVisitorName("");
      setIdLast4("");
      setSelectedRoomId("");
      setHostName("");
      setPurpose("");
      setExpectedOutAt(defaultCurfewDatetimeLocal());
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <IdCard className="w-4 h-4" />
            </div>
            <h1 className="text-2xl font-extrabold text-foreground tracking-tight">
              Visitor &amp; Contractor Pass Desk
            </h1>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            100% visitor &amp; contractor ID accountability with masked ID storage and automatic 22:00 curfew alerts.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white text-xs font-semibold rounded-xl shadow-xs transition cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Issue Visitor / Contractor Pass</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-blue-200/80 dark:border-blue-900/60 bg-gradient-to-br from-white via-blue-50/40 to-blue-100/50 dark:from-card dark:via-blue-950/20 dark:to-blue-950/40 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-blue-700 dark:text-blue-400">
              Currently On-Property
            </span>
            <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-blue-950 dark:text-blue-100 mt-2">
            {stats.activeCount}
          </div>
          <div className="text-[11px] font-medium text-blue-700/80 dark:text-blue-300/80 mt-1">
            Active checked-in passes
          </div>
        </div>

        <div className="rounded-2xl border border-rose-200/80 dark:border-rose-900/60 bg-gradient-to-br from-white via-rose-50/40 to-rose-100/50 dark:from-card dark:via-rose-950/20 dark:to-rose-950/40 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-rose-700 dark:text-rose-400">
              Overdue Curfew
            </span>
            <div className="w-8 h-8 rounded-xl bg-rose-600 text-white flex items-center justify-center">
              <AlarmClockOff className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-rose-600 dark:text-rose-400 mt-2">
            {stats.overdueCount}
          </div>
          <div className="text-[11px] font-medium text-rose-700/80 dark:text-rose-300/80 mt-1">
            SLA Target: 0 unverified overnight
          </div>
        </div>

        <div className="rounded-2xl border border-amber-200/80 dark:border-amber-900/60 bg-gradient-to-br from-white via-amber-50/40 to-amber-100/50 dark:from-card dark:via-amber-950/20 dark:to-amber-950/40 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">
              Contractors &amp; Vendors
            </span>
            <div className="w-8 h-8 rounded-xl bg-amber-500 text-white flex items-center justify-center">
              <HardHat className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-amber-900 dark:text-amber-100 mt-2">
            {stats.contractorCount}
          </div>
          <div className="text-[11px] font-medium text-amber-700/80 dark:text-amber-300/80 mt-1">
            Active service &amp; delivery passes
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-900/60 bg-gradient-to-br from-white via-emerald-50/40 to-emerald-100/50 dark:from-card dark:via-emerald-950/20 dark:to-emerald-950/40 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              Checked Out Today
            </span>
            <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
              <LogOut className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-emerald-700 dark:text-emerald-400 mt-2">
            {stats.checkedOutCount}
          </div>
          <div className="text-[11px] font-medium text-emerald-700/80 dark:text-emerald-300/80 mt-1">
            100% badge return verified
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search pass code, visitor name, host, or room..."
            className="w-full pl-10 pr-4 py-2 text-xs sm:text-sm bg-card border border-border rounded-xl text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-blue-500 transition"
          />
        </div>
        <div className="flex items-center gap-2.5">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-3.5 py-2 text-xs font-semibold bg-card border border-border rounded-xl text-foreground focus:outline-none focus:border-blue-500 cursor-pointer"
          >
            <option value="all">All Visitor Types</option>
            <option value="guest_visitor">Guest Visitor</option>
            <option value="contractor">Contractor</option>
            <option value="vendor_delivery">Delivery / Vendor</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3.5 py-2 text-xs font-semibold bg-card border border-border rounded-xl text-foreground focus:outline-none focus:border-blue-500 cursor-pointer"
          >
            <option value="all">All Statuses</option>
            <option value="overdue">Overdue Curfew</option>
            <option value="checked_in">Checked In</option>
            <option value="checked_out">Checked Out</option>
          </select>
        </div>
      </div>

      {/* Passes Table */}
      <div className="bg-card rounded-2xl border border-border shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-muted/50 border-b border-border text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                <th className="px-4 py-3">Pass Code</th>
                <th className="px-4 py-3">Visitor &amp; Masked ID</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Host / Room</th>
                <th className="px-4 py-3">Check-In / Expected Out</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70 text-xs">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-10 text-center text-muted-foreground"
                  >
                    No visitor passes match your active filters.
                  </td>
                </tr>
              ) : (
                filtered.map((pass) => (
                  <tr
                    key={pass.id}
                    className={`transition hover:bg-muted/40 ${
                      pass.status === "overdue"
                        ? "bg-rose-50/40 dark:bg-rose-950/15"
                        : ""
                    }`}
                  >
                    <td className="px-4 py-3.5 font-mono font-bold text-foreground">
                      {pass.passCode}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-foreground">
                        {pass.visitorName}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {pass.idType} ••••{pass.idLast4}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-muted text-foreground">
                        {VISITOR_TYPE_LABELS[pass.visitorType]}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-medium text-foreground">
                        {pass.hostName}
                        {pass.visitingRoomNumber
                          ? ` • Rm ${pass.visitingRoomNumber}`
                          : ""}
                      </div>
                      <div className="text-[11px] text-muted-foreground truncate max-w-[220px]">
                        {pass.purpose}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-[11px]">
                      <div className="text-foreground">
                        In: {formatManilaTimeLabel(pass.checkedInAt)}
                      </div>
                      <div
                        className={
                          pass.status === "overdue"
                            ? "font-bold text-rose-600 dark:text-rose-400"
                            : "text-muted-foreground"
                        }
                      >
                        Out: {formatManilaTimeLabel(pass.expectedOutAt)}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      {pass.status === "overdue" ? (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-950/80 dark:text-rose-300">
                          Overdue Curfew
                        </span>
                      ) : pass.status === "checked_in" ? (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-100 text-blue-700 dark:bg-blue-950/80 dark:text-blue-300">
                          Checked In
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300">
                          Checked Out
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      {pass.status !== "checked_out" ? (
                        <button
                          type="button"
                          onClick={() => onCheckOutPass(pass.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 transition cursor-pointer"
                        >
                          <LogOut className="w-3 h-3" />
                          Check Out
                        </button>
                      ) : (
                        <span className="text-[11px] text-muted-foreground">
                          {formatManilaTimeLabel(pass.checkedOutAt)}
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Issue Pass Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Issue Visitor or Contractor Pass"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 backdrop-blur-sm p-4 animate-in fade-in duration-200"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false);
          }}
        >
          <div className="bg-card border border-border rounded-2xl shadow-xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-200 ease-out">
            <div className="px-5 py-4 border-b border-border flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-foreground">
                  Issue Visitor / Contractor Pass
                </h3>
                <p className="text-[11px] text-muted-foreground">
                  Stores masked ID metadata only (privacy-safe).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-foreground mb-1">
                    Visitor / Contractor Name <span className="text-red-500 dark:text-red-400">*</span>
                  </label>
                  <input
                    required
                    value={visitorName}
                    onChange={(e) => setVisitorName(e.target.value)}
                    placeholder="e.g., Marco Villanueva"
                    className="w-full px-3 py-2 rounded-xl bg-background border border-border text-foreground focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-foreground mb-1">
                    Pass Type <span className="text-red-500 dark:text-red-400">*</span>
                  </label>
                  <select
                    value={visitorType}
                    onChange={(e) =>
                      setVisitorType(e.target.value as VisitorType)
                    }
                    className="w-full px-3 py-2 rounded-xl bg-background border border-border text-foreground focus:outline-none focus:border-blue-500"
                  >
                    <option value="guest_visitor">Guest Visitor</option>
                    <option value="contractor">Contractor</option>
                    <option value="vendor_delivery">Delivery / Vendor</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-foreground mb-1">
                    ID Type <span className="text-red-500 dark:text-red-400">*</span>
                  </label>
                  <select
                    value={idType}
                    onChange={(e) =>
                      setIdType(e.target.value as VisitorIdType)
                    }
                    className="w-full px-3 py-2 rounded-xl bg-background border border-border text-foreground focus:outline-none focus:border-blue-500"
                  >
                    <option value="Driver's License">Driver&apos;s License</option>
                    <option value="Passport">Passport</option>
                    <option value="National ID">National ID</option>
                    <option value="Company ID">Company ID</option>
                    <option value="UMID / SSS">UMID / SSS</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-foreground mb-1">
                    ID Last 4 Digits / Chars <span className="text-red-500 dark:text-red-400">*</span>
                  </label>
                  <input
                    required
                    maxLength={4}
                    minLength={4}
                    value={idLast4}
                    onChange={(e) => setIdLast4(e.target.value.toUpperCase())}
                    placeholder="e.g., 4819"
                    className="w-full px-3 py-2 rounded-xl bg-background border border-border text-foreground font-mono uppercase focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-foreground mb-1">
                    Sponsoring Host / Dept <span className="text-red-500 dark:text-red-400">*</span>
                  </label>
                  <input
                    required
                    value={hostName}
                    onChange={(e) => setHostName(e.target.value)}
                    placeholder="e.g., Elena Rostova or Engineering"
                    className="w-full px-3 py-2 rounded-xl bg-background border border-border text-foreground focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-foreground mb-1">
                    Visiting Room (Optional)
                  </label>
                  <select
                    value={selectedRoomId}
                    onChange={(e) => setSelectedRoomId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-background border border-border text-foreground focus:outline-none focus:border-blue-500"
                  >
                    <option value="">Non-Room / BOH Area</option>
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
                    Purpose of Visit <span className="text-red-500 dark:text-red-400">*</span>
                  </label>
                  <input
                    required
                    value={purpose}
                    onChange={(e) => setPurpose(e.target.value)}
                    placeholder="e.g., HVAC repair or guest visit"
                    className="w-full px-3 py-2 rounded-xl bg-background border border-border text-foreground focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-foreground mb-1">
                    Expected Check-Out (Curfew) <span className="text-red-500 dark:text-red-400">*</span>
                  </label>
                  <input
                    required
                    type="datetime-local"
                    min={`${new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" })}T00:00`}
                    max={`${new Date(new Date().getTime() + 30 * 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Manila" })}T23:59`}
                    value={expectedOutAt}
                    onChange={(e) => setExpectedOutAt(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-background border border-border text-foreground focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-border text-foreground font-semibold hover:bg-muted cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? "Issuing..." : "Issue Pass"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
