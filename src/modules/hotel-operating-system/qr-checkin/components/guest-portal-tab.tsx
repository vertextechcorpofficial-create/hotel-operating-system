"use client";

import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Lock, ShieldCheck } from "lucide-react";
import {
  computeFolioBalance,
  formatPeso,
  HOUSEKEEPING_CATEGORIES,
  MAINTENANCE_CATEGORIES,
  validatePortalNotes,
} from "../lib/qr-engine";
import type {
  PortalDepartment,
  PortalDispatchTicket,
  QrReservationRecord,
} from "../types";

interface GuestPortalTabProps {
  reservations: QrReservationRecord[];
  dispatchTickets: PortalDispatchTicket[];
  selectedRoom: string;
  portalAuthMap: Record<string, boolean>;
  submitting: boolean;
  onSelectRoom: (roomNum: string) => void;
  onVerifyPortal: (roomNum: string, credential: string) => Promise<string | null>;
  onLockPortal: (roomNum: string) => void;
  onCheckoutRoom: (reservationId: string) => Promise<void>;
  onSubmitTicket: (payload: {
    roomNumber: string;
    dept: PortalDepartment;
    category: string;
    urgency: "Standard" | "High";
    notes: string;
  }) => Promise<boolean>;
}

function getStatusClasses(status: string): string {
  switch (status) {
    case "Checked In":
    case "Resolved":
      return "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800";
    case "Checked Out":
    case "Expired":
      return "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800";
    case "Routed to Department":
      return "bg-blue-50 text-[#2563EB] border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800";
    case "In Progress":
      return "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800";
    default:
      return "bg-muted text-muted-foreground border-border";
  }
}

export function GuestPortalTab({
  reservations,
  dispatchTickets,
  selectedRoom,
  portalAuthMap,
  submitting,
  onSelectRoom,
  onVerifyPortal,
  onLockPortal,
  onCheckoutRoom,
  onSubmitTicket,
}: GuestPortalTabProps) {
  const [credential, setCredential] = useState("");
  const [authErr, setAuthErr] = useState<string | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [subView, setSubView] = useState<
    "housekeeping" | "issue" | "folio" | null
  >(null);

  const [hkCat, setHkCat] = useState<string>(HOUSEKEEPING_CATEGORIES[0]);
  const [hkNotes, setHkNotes] = useState("");
  const [issCat, setIssCat] = useState<string>(MAINTENANCE_CATEGORIES[0]);
  const [issUrg, setIssUrg] = useState<"Standard" | "High">("Standard");
  const [issNotes, setIssNotes] = useState("");
  const [ticketErr, setTicketErr] = useState<string | null>(null);

  const roomsWithReservations = reservations.filter((r) => r.assignedRoom);
  const activeRes =
    roomsWithReservations.find((r) => r.assignedRoom === selectedRoom) ||
    roomsWithReservations[0] ||
    null;

  const isAuthenticated = activeRes?.assignedRoom
    ? Boolean(portalAuthMap[activeRes.assignedRoom])
    : false;

  const folioBal = activeRes ? computeFolioBalance(activeRes) : 0;
  const myTickets = activeRes?.assignedRoom
    ? dispatchTickets.filter((t) => t.room === activeRes.assignedRoom)
    : [];

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRes?.assignedRoom) return;
    setAuthErr(null);
    const err = await onVerifyPortal(activeRes.assignedRoom, credential);
    if (err) {
      setAuthErr(err);
    } else {
      setCredential("");
    }
  };

  const handleTicketSubmit = async (
    e: React.FormEvent,
    dept: PortalDepartment
  ) => {
    e.preventDefault();
    if (!activeRes?.assignedRoom) return;
    const notes = dept === "Housekeeping" ? hkNotes : issNotes;
    const check = validatePortalNotes(notes);
    if (!check.ok) {
      setTicketErr(check.error || "Invalid request notes.");
      return;
    }
    setTicketErr(null);
    const ok = await onSubmitTicket({
      roomNumber: activeRes.assignedRoom,
      dept,
      category: dept === "Housekeeping" ? hkCat : issCat,
      urgency: dept === "Housekeeping" ? "Standard" : issUrg,
      notes: notes.trim(),
    });
    if (ok) {
      setHkNotes("");
      setIssNotes("");
      setSubView(null);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* LEFT (5/12): Simulate In-Room QR Scan Selector */}
      <div className="lg:col-span-5 space-y-4">
        <div className="bg-card text-card-foreground rounded-xl border border-border shadow-xs p-5 space-y-4">
          <div>
            <h2 className="text-sm font-bold text-foreground">
              Simulate In-Room QR Scan
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Select any occupied or checked-out room to test bedside QR portal
              authentication and session isolation.
            </p>
          </div>

          <div>
            <label
              htmlFor="portalRoomSelect"
              className="block text-xs font-semibold text-foreground mb-1.5"
            >
              Bedside Room QR
            </label>
            <select
              id="portalRoomSelect"
              value={activeRes?.assignedRoom || ""}
              onChange={(e) => {
                onSelectRoom(e.target.value);
                setSubView(null);
                setAuthErr(null);
                setCredential("");
              }}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs font-medium text-foreground focus:outline-none focus:border-[#2563EB] dark:[&>option]:bg-card dark:[&>option]:text-foreground"
            >
              {roomsWithReservations.map((r) => (
                <option key={r.id} value={r.assignedRoom || ""}>
                  Room {r.assignedRoom} — {r.guestName} [{r.status}]
                </option>
              ))}
            </select>
          </div>

          {activeRes ? (
            <div className="p-4 rounded-xl bg-muted/50 border border-border flex items-center gap-4">
              <div className="bg-white p-1.5 rounded-lg border border-slate-200 shrink-0">
                <QRCodeSVG
                  value={`ROOM-${activeRes.assignedRoom}-${activeRes.qrToken}`}
                  size={78}
                />
              </div>
              <div className="text-xs space-y-1 min-w-0">
                <div className="font-bold text-foreground">
                  Room {activeRes.assignedRoom} Bedside QR
                </div>
                <div className="font-mono text-[11px] text-muted-foreground truncate">
                  /guest-portal/room-{activeRes.assignedRoom}
                </div>
                <div>
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${getStatusClasses(
                      activeRes.status
                    )}`}
                  >
                    {activeRes.status}
                  </span>
                </div>
              </div>
            </div>
          ) : null}

          <div className="pt-3 border-t border-border flex items-center justify-between gap-2 text-xs">
            <span className="text-muted-foreground">
              Test checkout invalidation:
            </span>
            <button
              type="button"
              disabled={
                submitting || !activeRes || activeRes.status !== "Checked In"
              }
              onClick={() => activeRes && void onCheckoutRoom(activeRes.id)}
              className="px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-950/70 disabled:opacity-40 disabled:cursor-not-allowed text-rose-700 dark:text-rose-300 font-semibold transition cursor-pointer"
            >
              Check Out Room
            </button>
          </div>
        </div>
      </div>

      {/* RIGHT (7/12): Mobile Phone Frame */}
      <div className="lg:col-span-7 flex justify-center">
        <div className="w-full max-w-[400px] bg-slate-900 rounded-[2.25rem] p-3 shadow-xl border-4 border-slate-800">
          <div className="bg-card text-card-foreground rounded-[1.75rem] overflow-hidden flex flex-col min-h-[620px] max-h-[760px]">
            <div className="px-5 pt-3 pb-2.5 bg-slate-900 text-white flex items-center justify-between text-[11px] font-mono">
              <span>9:41</span>
              <span className="font-sans font-semibold text-xs tracking-tight">
                Manila Bayfront Hotel
              </span>
              <span className="text-emerald-400">5G</span>
            </div>

            <div className="flex-1 overflow-y-auto bg-muted/30">
              {!activeRes ? (
                <div className="p-8 text-center text-xs text-muted-foreground">
                  No assigned rooms available.
                </div>
              ) : activeRes.status !== "Checked In" ? (
                <div className="p-8 text-center space-y-3 mt-10">
                  <div className="w-12 h-12 rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
                    <Lock className="w-5 h-5" />
                  </div>
                  <div className="font-mono text-[11px] font-bold text-rose-600 dark:text-rose-400 uppercase">
                    Session Expired · Room {activeRes.assignedRoom}
                  </div>
                  <h3 className="text-base font-bold text-foreground">
                    Guest Portal Locked
                  </h3>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    This room has been checked out. Prior guest folios and
                    self-service controls are automatically invalidated for
                    privacy.
                  </p>
                </div>
              ) : !isAuthenticated ? (
                <div className="p-6 space-y-5">
                  <div className="text-center space-y-1 pt-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/60 text-[#2563EB] dark:text-blue-300 font-mono text-[11px] font-bold">
                      ROOM {activeRes.assignedRoom}
                    </span>
                    <h3 className="text-base font-bold text-foreground pt-1">
                      Welcome to Manila Bayfront
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Verify with your <strong>Last Name</strong> or{" "}
                      <strong>4-digit Check-In PIN</strong> to access in-room
                      services and your live folio.
                    </p>
                  </div>

                  <form
                    onSubmit={handleAuthSubmit}
                    className="bg-card rounded-xl border border-border p-4 space-y-3 shadow-xs"
                  >
                    <div>
                      <label className="block text-[11px] font-semibold text-muted-foreground mb-1">
                        Last Name or 4-Digit PIN
                      </label>
                      <input
                        type="text"
                        value={credential}
                        onChange={(e) => setCredential(e.target.value)}
                        placeholder={`e.g. ${activeRes.lastName} or ${activeRes.pin}`}
                        className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground focus:outline-none focus:border-[#2563EB]"
                      />
                    </div>
                    {authErr ? (
                      <div className="rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 p-2.5 text-[11px] text-rose-700 dark:text-rose-300 font-medium">
                        {authErr}
                      </div>
                    ) : null}
                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white text-xs font-semibold transition cursor-pointer"
                    >
                      Unlock Room Portal
                    </button>
                  </form>

                  <div className="text-center text-[11px] text-muted-foreground">
                    <button
                      type="button"
                      onClick={() => setShowHint((v) => !v)}
                      className="underline hover:text-foreground cursor-pointer"
                    >
                      {showHint ? "Hide QA Hint" : "Show QA Test Credentials"}
                    </button>
                    {showHint ? (
                      <div className="mt-1 font-mono text-foreground">
                        Last Name: <strong>{activeRes.lastName}</strong> · PIN:{" "}
                        <strong>{activeRes.pin}</strong>
                      </div>
                    ) : null}
                  </div>
                </div>
              ) : (
                <div className="p-4 space-y-4">
                  {/* Guest Banner */}
                  <div className="bg-card rounded-xl border border-border p-4 flex items-center justify-between shadow-xs">
                    <div>
                      <div className="font-mono text-[10px] font-bold text-[#2563EB] dark:text-blue-400">
                        ROOM {activeRes.assignedRoom} · {activeRes.roomType}
                      </div>
                      <div className="text-sm font-bold text-foreground flex items-center gap-1.5">
                        <span>{activeRes.guestName}</span>
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                      </div>
                      <div className="font-mono text-[10px] text-muted-foreground">
                        {activeRes.checkIn} → {activeRes.checkOut}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (activeRes.assignedRoom) {
                          onLockPortal(activeRes.assignedRoom);
                        }
                        setSubView(null);
                      }}
                      className="text-[11px] font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      Lock
                    </button>
                  </div>

                  {/* 3 Equal-Height Action Tiles */}
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setSubView((s) =>
                          s === "housekeeping" ? null : "housekeeping"
                        )
                      }
                      className={`p-3 rounded-xl border text-left flex flex-col justify-between h-24 transition cursor-pointer ${
                        subView === "housekeeping"
                          ? "bg-blue-50 dark:bg-blue-950/40 border-[#2563EB]"
                          : "bg-card border-border hover:border-slate-400"
                      }`}
                    >
                      <span className="w-6 h-6 rounded-md bg-blue-100 dark:bg-blue-950/70 text-[#2563EB] dark:text-blue-300 flex items-center justify-center text-[11px] font-bold">
                        HK
                      </span>
                      <span className="text-[11px] font-bold text-foreground leading-tight">
                        Request Housekeeping
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setSubView((s) => (s === "issue" ? null : "issue"))
                      }
                      className={`p-3 rounded-xl border text-left flex flex-col justify-between h-24 transition cursor-pointer ${
                        subView === "issue"
                          ? "bg-blue-50 dark:bg-blue-950/40 border-[#2563EB]"
                          : "bg-card border-border hover:border-slate-400"
                      }`}
                    >
                      <span className="w-6 h-6 rounded-md bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 flex items-center justify-center text-[11px] font-bold">
                        !
                      </span>
                      <span className="text-[11px] font-bold text-foreground leading-tight">
                        Report Room Issue
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setSubView((s) => (s === "folio" ? null : "folio"))
                      }
                      className={`p-3 rounded-xl border text-left flex flex-col justify-between h-24 transition cursor-pointer ${
                        subView === "folio"
                          ? "bg-blue-50 dark:bg-blue-950/40 border-[#2563EB]"
                          : "bg-card border-border hover:border-slate-400"
                      }`}
                    >
                      <span className="w-6 h-6 rounded-md bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 flex items-center justify-center text-[11px] font-bold">
                        ₱
                      </span>
                      <div>
                        <div className="text-[11px] font-bold text-foreground leading-tight">
                          Live Folio
                        </div>
                        <div className="font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                          {formatPeso(folioBal)}
                        </div>
                      </div>
                    </button>
                  </div>

                  {/* Active Drawer */}
                  {subView === "housekeeping" ? (
                    <form
                      onSubmit={(e) => void handleTicketSubmit(e, "Housekeeping")}
                      className="bg-card rounded-xl border border-border p-3.5 space-y-2.5 text-xs shadow-xs"
                    >
                      <div className="font-bold text-foreground">
                        Request Housekeeping
                      </div>
                      <select
                        value={hkCat}
                        onChange={(e) => setHkCat(e.target.value)}
                        className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-foreground dark:[&>option]:bg-card dark:[&>option]:text-foreground"
                      >
                        {HOUSEKEEPING_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        required
                        maxLength={240}
                        value={hkNotes}
                        onChange={(e) => setHkNotes(e.target.value)}
                        placeholder="Notes (e.g. 2 bath towels, dental kit)"
                        className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-foreground"
                      />
                      {ticketErr ? (
                        <div className="text-[11px] text-rose-600 dark:text-rose-400 font-medium">
                          {ticketErr}
                        </div>
                      ) : null}
                      <button
                        type="submit"
                        disabled={submitting}
                        className="w-full py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white font-semibold cursor-pointer"
                      >
                        Submit to Housekeeping
                      </button>
                    </form>
                  ) : null}

                  {subView === "issue" ? (
                    <form
                      onSubmit={(e) => void handleTicketSubmit(e, "Maintenance")}
                      className="bg-card rounded-xl border border-border p-3.5 space-y-2.5 text-xs shadow-xs"
                    >
                      <div className="font-bold text-foreground">
                        Report Room Issue
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          value={issCat}
                          onChange={(e) => setIssCat(e.target.value)}
                          className="rounded-lg border border-border bg-background px-2 py-1.5 text-xs text-foreground dark:[&>option]:bg-card dark:[&>option]:text-foreground"
                        >
                          {MAINTENANCE_CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                        <select
                          value={issUrg}
                          onChange={(e) =>
                            setIssUrg(e.target.value as "Standard" | "High")
                          }
                          className="rounded-lg border border-border bg-background px-2 py-1.5 text-xs text-foreground dark:[&>option]:bg-card dark:[&>option]:text-foreground"
                        >
                          <option value="Standard">Standard</option>
                          <option value="High">High</option>
                        </select>
                      </div>
                      <input
                        type="text"
                        required
                        maxLength={240}
                        value={issNotes}
                        onChange={(e) => setIssNotes(e.target.value)}
                        placeholder="Describe the issue..."
                        className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-foreground"
                      />
                      {ticketErr ? (
                        <div className="text-[11px] text-rose-600 dark:text-rose-400 font-medium">
                          {ticketErr}
                        </div>
                      ) : null}
                      <button
                        type="submit"
                        disabled={submitting}
                        className="w-full py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white font-semibold cursor-pointer"
                      >
                        Dispatch Maintenance
                      </button>
                    </form>
                  ) : null}

                  {subView === "folio" ? (
                    <div className="bg-card rounded-xl border border-border overflow-hidden text-xs shadow-xs">
                      <div className="px-3.5 py-2.5 bg-muted/50 border-b border-border flex items-center justify-between">
                        <span className="font-bold text-foreground">
                          Live Folio (folios_hos)
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-muted text-muted-foreground text-[10px] font-bold">
                          READ-ONLY
                        </span>
                      </div>
                      <div className="divide-y divide-border">
                        {activeRes.folio.map((f, idx) => (
                          <div
                            key={`${f.item}-${idx}`}
                            className="px-3.5 py-2 flex items-center justify-between gap-2 text-[11px]"
                          >
                            <div>
                              <div className="font-medium text-foreground">
                                {f.item}
                              </div>
                              <div className="font-mono text-[10px] text-muted-foreground">
                                {f.date} · {f.cat}
                              </div>
                            </div>
                            <span
                              className={`font-mono font-semibold tabular-nums ${
                                f.amount < 0
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : "text-foreground"
                              }`}
                            >
                              {formatPeso(f.amount)}
                            </span>
                          </div>
                        ))}
                      </div>
                      <div className="px-3.5 py-2.5 bg-blue-50/70 dark:bg-blue-950/40 border-t border-border flex items-center justify-between">
                        <span className="font-bold text-foreground">
                          Balance Due
                        </span>
                        <span className="font-mono font-extrabold text-sm text-[#2563EB] dark:text-blue-400 tabular-nums">
                          {formatPeso(folioBal)}
                        </span>
                      </div>
                    </div>
                  ) : null}

                  {/* Live Request Tracker */}
                  <div className="bg-card rounded-xl border border-border p-3.5 space-y-2.5 shadow-xs">
                    <div className="text-xs font-bold text-foreground">
                      Your Live Requests
                    </div>
                    {myTickets.length === 0 ? (
                      <div className="text-[11px] text-muted-foreground">
                        No active requests for Room {activeRes.assignedRoom}.
                      </div>
                    ) : (
                      myTickets.map((t) => (
                        <div
                          key={t.id}
                          className="p-2.5 rounded-lg bg-muted/40 border border-border space-y-1 text-[11px]"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-foreground">
                              {t.category}
                            </span>
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${getStatusClasses(
                                t.status
                              )}`}
                            >
                              {t.status}
                            </span>
                          </div>
                          <div className="text-muted-foreground">{t.notes}</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
