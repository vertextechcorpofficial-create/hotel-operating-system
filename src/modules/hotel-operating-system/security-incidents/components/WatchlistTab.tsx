"use client";

import { useMemo, useState } from "react";
import {
  AlertOctagon,
  Lock,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserX,
  X,
} from "lucide-react";
import { formatManilaTimeLabel } from "../lib/security-engine";
import type { WatchlistGuest } from "../types";

interface WatchlistTabProps {
  guests: WatchlistGuest[];
  canManageWatchlist: boolean;
  onFlagGuest: (payload: {
    guestId?: number;
    fullName?: string;
    email?: string;
    phone?: string;
    lastRoomNumber?: string | null;
    securityNote: string;
  }) => Promise<boolean>;
  onClearDnr: (guestId: number) => Promise<void>;
  onOverrideCheckIn: (payload: {
    guestId: number;
    managerPin: string;
    reason: string;
  }) => Promise<boolean>;
}

export function WatchlistTab({
  guests,
  canManageWatchlist,
  onFlagGuest,
  onClearDnr,
  onOverrideCheckIn,
}: WatchlistTabProps) {
  const [search, setSearch] = useState("");
  const [flagModalOpen, setFlagModalOpen] = useState(false);
  const [overrideTarget, setOverrideTarget] = useState<WatchlistGuest | null>(
    null
  );
  const [submitting, setSubmitting] = useState(false);

  // Flag modal state
  const [selectedExistingId, setSelectedExistingId] = useState<string>("new");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [lastRoomNumber, setLastRoomNumber] = useState("");
  const [securityNote, setSecurityNote] = useState("");

  // Override modal state
  const [managerPin, setManagerPin] = useState("");
  const [overrideReason, setOverrideReason] = useState("");

  const flaggedGuests = useMemo(() => {
    const q = search.trim().toLowerCase();
    return guests
      .filter((g) => g.doNotRent)
      .filter((g) => {
        if (!q) return true;
        return (
          g.fullName.toLowerCase().includes(q) ||
          g.email.toLowerCase().includes(q) ||
          g.phone.toLowerCase().includes(q)
        );
      });
  }, [guests, search]);

  const unflaggedGuests = useMemo(
    () => guests.filter((g) => !g.doNotRent),
    [guests]
  );

  async function handleFlagSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    const ok = await onFlagGuest(
      selectedExistingId !== "new"
        ? {
            guestId: Number(selectedExistingId),
            lastRoomNumber: lastRoomNumber || null,
            securityNote,
          }
        : {
            fullName,
            email,
            phone,
            lastRoomNumber: lastRoomNumber || null,
            securityNote,
          }
    );
    setSubmitting(false);
    if (ok) {
      setFlagModalOpen(false);
      setSelectedExistingId("new");
      setFullName("");
      setEmail("");
      setPhone("");
      setLastRoomNumber("");
      setSecurityNote("");
    }
  }

  async function handleOverrideSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!overrideTarget) return;
    setSubmitting(true);
    const ok = await onOverrideCheckIn({
      guestId: overrideTarget.id,
      managerPin,
      reason: overrideReason,
    });
    setSubmitting(false);
    if (ok) {
      setOverrideTarget(null);
      setManagerPin("");
      setOverrideReason("");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center">
              <UserX className="w-4 h-4" />
            </div>
            <h1 className="text-2xl font-extrabold text-foreground tracking-tight">
              Do-Not-Rent Watchlist
            </h1>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Guest screening registry enforced at booking &amp; check-in. Restricted security notes are protected by server-side RBAC.
          </p>
        </div>

        {canManageWatchlist && (
          <button
            type="button"
            onClick={() => setFlagModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-xl shadow-xs transition cursor-pointer self-start sm:self-auto"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Flag Guest Profile</span>
          </button>
        )}
      </div>

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search flagged guest name, email, or phone..."
          className="w-full pl-10 pr-4 py-2 text-xs sm:text-sm bg-card border border-border rounded-xl text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-rose-500 transition"
        />
      </div>

      {/* Cards Grid */}
      {flaggedGuests.length === 0 ? (
        <div className="bg-card border border-border rounded-2xl p-10 text-center text-xs text-muted-foreground">
          No flagged Do-Not-Rent guest profiles match your search.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {flaggedGuests.map((guest) => (
            <div
              key={guest.id}
              className="bg-card border border-rose-200/80 dark:border-rose-900/60 rounded-2xl p-5 shadow-xs flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-rose-100 text-rose-700 dark:bg-rose-950/80 dark:text-rose-300">
                      <AlertOctagon className="w-3 h-3" />
                      Do Not Rent
                    </span>
                    <h3 className="text-base font-bold text-foreground mt-1.5">
                      {guest.fullName}
                    </h3>
                    <p className="text-[11px] text-muted-foreground">
                      {[guest.email, guest.phone].filter(Boolean).join(" • ") ||
                        "No contact info on file"}
                    </p>
                  </div>
                  {guest.lastRoomNumber && (
                    <span className="px-2 py-1 rounded-lg bg-muted text-[11px] font-semibold text-foreground">
                      Prev Rm {guest.lastRoomNumber}
                    </span>
                  )}
                </div>

                {/* Confidentiality Shield Box */}
                <div className="rounded-xl border border-border bg-muted/40 p-3 text-xs">
                  {guest.securityNote ? (
                    <>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-1">
                        Restricted Security Note
                      </div>
                      <p className="text-foreground leading-relaxed">
                        {guest.securityNote}
                      </p>
                    </>
                  ) : (
                    <div className="flex items-center gap-2 text-muted-foreground py-1">
                      <Lock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      <span>
                        Security note redacted by RBAC Confidentiality Shield.
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-border flex items-center justify-between gap-2 text-[11px]">
                <span className="text-muted-foreground truncate">
                  Flagged{" "}
                  {guest.flaggedAt
                    ? formatManilaTimeLabel(guest.flaggedAt)
                    : "by Security"}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setOverrideTarget(guest)}
                    className="px-2.5 py-1.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 font-semibold hover:bg-amber-100 transition cursor-pointer"
                  >
                    Test Check-In Block
                  </button>
                  {canManageWatchlist && (
                    <button
                      type="button"
                      onClick={() => onClearDnr(guest.id)}
                      className="px-2.5 py-1.5 rounded-lg border border-border text-muted-foreground hover:text-foreground hover:bg-muted font-semibold transition cursor-pointer"
                    >
                      Clear Flag
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Flag Guest Modal */}
      {flagModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Flag Guest Profile"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 backdrop-blur-sm p-4 animate-in fade-in duration-200"
          onClick={(e) => {
            if (e.target === e.currentTarget) setFlagModalOpen(false);
          }}
        >
          <div className="bg-card border border-border rounded-2xl shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-200 ease-out">
            <div className="px-5 py-4 border-b border-border flex items-center justify-between">
              <h3 className="text-base font-bold text-foreground">
                Flag Guest on Do-Not-Rent Watchlist
              </h3>
              <button
                type="button"
                onClick={() => setFlagModalOpen(false)}
                className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleFlagSubmit} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-foreground mb-1">
                  Guest Profile Source
                </label>
                <select
                  value={selectedExistingId}
                  onChange={(e) => setSelectedExistingId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-background border border-border text-foreground focus:outline-none focus:border-rose-500"
                >
                  <option value="new">+ Create New Watchlist Entry</option>
                  {unflaggedGuests.map((g) => (
                    <option key={g.id} value={String(g.id)}>
                      {g.fullName} {g.email ? `(${g.email})` : ""}
                    </option>
                  ))}
                </select>
              </div>

              {selectedExistingId === "new" && (
                <>
                  <div>
                    <label className="block font-semibold text-foreground mb-1">
                      Guest Full Name <span className="text-red-500 dark:text-red-400">*</span>
                    </label>
                    <input
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g., Jordan Reyes"
                      className="w-full px-3 py-2 rounded-xl bg-background border border-border text-foreground focus:outline-none focus:border-rose-500"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-foreground mb-1">
                        Email
                      </label>
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="guest@example.com"
                        className="w-full px-3 py-2 rounded-xl bg-background border border-border text-foreground focus:outline-none focus:border-rose-500"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-foreground mb-1">
                        Phone
                      </label>
                      <input
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+63 917..."
                        className="w-full px-3 py-2 rounded-xl bg-background border border-border text-foreground focus:outline-none focus:border-rose-500"
                      />
                    </div>
                  </div>
                </>
              )}

              <div>
                <label className="block font-semibold text-foreground mb-1">
                  Last Occupied Room (Optional)
                </label>
                <input
                  value={lastRoomNumber}
                  onChange={(e) => setLastRoomNumber(e.target.value)}
                  placeholder="e.g., 412"
                  className="w-full px-3 py-2 rounded-xl bg-background border border-border text-foreground focus:outline-none focus:border-rose-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-foreground mb-1">
                  Restricted Security Note <span className="text-red-500 dark:text-red-400">*</span>
                </label>
                <textarea
                  required
                  rows={3}
                  value={securityNote}
                  onChange={(e) => setSecurityNote(e.target.value)}
                  placeholder="Reason for Do-Not-Rent restriction (visible only to Duty Manager & GM)..."
                  className="w-full px-3 py-2 rounded-xl bg-background border border-border text-foreground focus:outline-none focus:border-rose-500"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setFlagModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-border text-foreground font-semibold hover:bg-muted cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? "Flagging..." : "Flag Guest"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Front Desk DNR Hard-Warning Override Modal */}
      {overrideTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Do-Not-Rent Hard Warning"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 backdrop-blur-sm p-4 animate-in fade-in duration-200"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOverrideTarget(null);
          }}
        >
          <div className="bg-card border-2 border-rose-500 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-200 ease-out">
            <div className="px-5 py-4 bg-rose-600 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-5 h-5" />
                <h3 className="text-sm font-extrabold uppercase tracking-wide">
                  Watchlist Match — Check-In Blocked
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setOverrideTarget(null)}
                className="p-1 rounded-lg hover:bg-rose-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleOverrideSubmit}
              className="p-5 space-y-4 text-xs"
            >
              <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 p-3.5 text-rose-900 dark:text-rose-200">
                <div className="font-bold text-sm">
                  {overrideTarget.fullName}
                </div>
                <p className="mt-1">
                  This profile is flagged as <strong>Do Not Rent</strong>. Front Desk check-in cannot proceed without Duty Manager / GM PIN override and a logged reason.
                </p>
              </div>

              {canManageWatchlist ? (
                <>
                  <div>
                    <label className="block font-semibold text-foreground mb-1">
                      Manager Override PIN (4–6 digits) <span className="text-red-500 dark:text-red-400">*</span>
                    </label>
                    <input
                      required
                      type="password"
                      inputMode="numeric"
                      minLength={4}
                      maxLength={6}
                      value={managerPin}
                      onChange={(e) => setManagerPin(e.target.value)}
                      placeholder="Enter 4–6 digit PIN"
                      className="w-full px-3 py-2 rounded-xl bg-background border border-border text-foreground font-mono focus:outline-none focus:border-rose-500"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-foreground mb-1">
                      Logged Override Reason <span className="text-red-500 dark:text-red-400">*</span>
                    </label>
                    <textarea
                      required
                      rows={2}
                      value={overrideReason}
                      onChange={(e) => setOverrideReason(e.target.value)}
                      placeholder="e.g., Previous damage balance settled in full at Front Desk."
                      className="w-full px-3 py-2 rounded-xl bg-background border border-border text-foreground focus:outline-none focus:border-rose-500"
                    />
                  </div>
                  <div className="pt-2 flex items-center justify-end gap-2 border-t border-border">
                    <button
                      type="button"
                      onClick={() => setOverrideTarget(null)}
                      className="px-4 py-2 rounded-xl border border-border text-foreground font-semibold hover:bg-muted cursor-pointer"
                    >
                      Keep Blocked
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-semibold disabled:opacity-50 cursor-pointer"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      {submitting ? "Logging..." : "Authorize Override"}
                    </button>
                  </div>
                </>
              ) : (
                <div className="flex items-center justify-end pt-2 border-t border-border">
                  <button
                    type="button"
                    onClick={() => setOverrideTarget(null)}
                    className="px-4 py-2 rounded-xl bg-slate-900 text-white font-semibold cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              )}
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
