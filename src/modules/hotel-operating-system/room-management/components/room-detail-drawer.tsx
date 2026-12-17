"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarClock, CalendarPlus, X } from "lucide-react";
import {
  formatManilaDateTime,
  getActiveCardsForRoom,
  getRoomDisplayStatus,
  validateGuestName,
  validateMeaningfulReason,
} from "../lib/room-ops-engine";
import type {
  RfidCardRecord,
  RoomOpsRecord,
  RoomPowerStatus,
} from "../types";

interface RoomDetailDrawerProps {
  mode: "rooms" | "rfid";
  room: RoomOpsRecord | null;
  allRooms: RoomOpsRecord[];
  allCards: RfidCardRecord[];
  submitting: boolean;
  onClose: () => void;
  onRoomAction: (payload: Record<string, unknown>) => Promise<void>;
  onStatusPatch: (
    roomId: number,
    payload: Record<string, unknown>
  ) => Promise<void>;
  onRfidAction: (payload: Record<string, unknown>) => Promise<void>;
}

function getStatusPillClass(status: string): string {
  switch (status) {
    case "Ready":
    case "Clean":
    case "POWER_ON":
    case "Online":
      return "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800";
    case "Turnaround":
    case "Dirty":
    case "GRACE_DELAY":
    case "ECO_SETBACK":
      return "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800";
    case "Out of Order":
    case "DEVICE_OFFLINE":
    case "Offline":
      return "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800";
    default:
      return "bg-muted text-foreground border-border";
  }
}

export function RoomDetailDrawer({
  mode,
  room,
  allRooms,
  allCards,
  submitting,
  onClose,
  onRoomAction,
  onStatusPatch,
  onRfidAction,
}: RoomDetailDrawerProps) {
  const [guestName, setGuestName] = useState("");
  const [transferTargetId, setTransferTargetId] = useState("");
  const [oooReason, setOooReason] = useState("");
  const [oooUntil, setOooUntil] = useState("");
  const [selectedCardId, setSelectedCardId] = useState("");
  const [extendOpen, setExtendOpen] = useState(false);
  const [extendNights, setExtendNights] = useState<number | "">(1);
  const [customExtendDate, setCustomExtendDate] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const currentCheckOutIso = room?.stay?.checkOutAt
    ? new Date(room.stay.checkOutAt + 8 * 3_600_000)
        .toISOString()
        .split("T")[0]
    : "";

  const minExtendDate = (() => {
    if (!currentCheckOutIso) return "";
    const [y, m, d] = currentCheckOutIso.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + 1));
    return dt.toISOString().split("T")[0];
  })();

  const addDaysToIso = (iso: string, days: number) => {
    const [y, m, d] = iso.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + days));
    return dt.toISOString().split("T")[0];
  };

  useEffect(() => {
    setExtendOpen(false);
    setExtendNights(1);
    setCustomExtendDate(minExtendDate);
    setLocalError(null);
  }, [room?.id, minExtendDate]);

  useEffect(() => {
    if (!room) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [room, onClose]);

  if (!room) return null;

  const displayStatus = getRoomDisplayStatus(room);
  const activeCards = getActiveCardsForRoom(allCards, room.id);
  const readyTransferRooms = allRooms.filter(
    (r) => r.id !== room.id && getRoomDisplayStatus(r) === "Ready"
  );
  const eligibleSlotCards = allCards.filter((c) => c.status === "active");

  const handleCheckInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateGuestName(guestName);
    if (!check.ok) {
      setLocalError(check.error || "Enter a valid guest name.");
      return;
    }
    setLocalError(null);
    await onRoomAction({
      action: "checkin",
      roomId: room.id,
      guestName: guestName.trim(),
    });
    setGuestName("");
  };

  const handleTransferSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferTargetId) {
      setLocalError("Choose a ready room to transfer into.");
      return;
    }
    setLocalError(null);
    await onRoomAction({
      action: "transfer",
      roomId: room.id,
      targetRoomId: Number(transferTargetId),
    });
    setTransferTargetId("");
  };

  const handleOooSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateMeaningfulReason(oooReason, "Hold Reason");
    if (!check.ok) {
      setLocalError(check.error || "Enter a valid Out-of-Order reason.");
      return;
    }
    setLocalError(null);
    await onStatusPatch(room.id, {
      action: "place_ooo",
      reason: oooReason.trim(),
      ...(oooUntil ? { oooUntil } : {}),
    });
    setOooReason("");
    setOooUntil("");
  };

  const handleSlotInsert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCardId) {
      setLocalError("Choose a credential to insert.");
      return;
    }
    setLocalError(null);
    await onRfidAction({
      action: "insert_card",
      roomId: room.id,
      cardId: selectedCardId,
    });
  };

  const isCenteredModal = mode === "rooms";

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className={
        isCenteredModal
          ? "fixed inset-0 bg-slate-900/40 dark:bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200"
          : "fixed inset-0 bg-slate-950/45 backdrop-blur-sm z-50 flex justify-end animate-in fade-in duration-200"
      }
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Room ${room.roomNumber} Details`}
        className={
          isCenteredModal
            ? "bg-card text-card-foreground border border-border rounded-2xl w-full max-w-lg max-h-[90vh] my-auto flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200"
            : "bg-card text-card-foreground border-l border-border w-full max-w-[520px] h-full flex flex-col shadow-2xl animate-in slide-in-from-right duration-200 ease-out"
        }
      >
        <div
          className={
            isCenteredModal
              ? "px-6 py-4 bg-card border-b border-border/80 flex items-start justify-between shrink-0"
              : "px-5 py-4 bg-muted/40 border-b border-border flex items-center justify-between shrink-0"
          }
        >
          <div>
            <h2 className="text-base font-bold text-foreground">
              Room {room.roomNumber}
            </h2>
            <p className="text-xs text-muted-foreground">
              {room.roomType} • Floor {room.floor}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close room details"
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {/* Status Pills */}
          <div className="flex flex-wrap gap-2">
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${getStatusPillClass(
                displayStatus
              )}`}
            >
              {displayStatus}
            </span>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${getStatusPillClass(
                room.cleanStatus
              )}`}
            >
              {room.cleanStatus}
            </span>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${getStatusPillClass(
                room.powerStatus
              )}`}
            >
              {room.powerStatus === "POWER_OFF"
                ? "Power Off"
                : room.powerStatus === "POWER_ON"
                ? "Power On"
                : room.powerStatus}
            </span>
          </div>

          {localError ? (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 font-medium">
              {localError}
            </div>
          ) : null}

          {mode === "rooms" ? (
            <>
              {/* Front Desk */}
              <section className="p-4 rounded-xl border border-border bg-background space-y-3">
                <h3 className="text-sm font-bold text-foreground">Front Desk</h3>
                {displayStatus === "Occupied" || room.stay ? (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2.5 p-3.5 rounded-xl bg-muted/50 border border-border">
                      <div>
                        <div className="text-muted-foreground text-[11px] font-medium">
                          Current In-House Guest
                        </div>
                        <div className="font-bold text-foreground text-sm mt-0.5">
                          {room.stay?.guestName || "In-House Guest"}{" "}
                          <span className="font-mono text-xs text-muted-foreground font-normal">
                            • {room.stay?.reservationId || `ROOM-${room.roomNumber}`}
                          </span>
                        </div>
                        <div className="text-[11px] text-muted-foreground mt-0.5 flex items-center gap-1.5">
                          <CalendarClock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                          <span>
                            {room.stay?.checkOutAt
                              ? `Check-Out: ${formatManilaDateTime(room.stay.checkOutAt)}`
                              : "Active Stay"}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => {
                            if (!extendOpen && room.stay?.checkOutAt && !customExtendDate) {
                              setCustomExtendDate(
                                new Date(room.stay.checkOutAt + 8 * 60 * 60 * 1000)
                                  .toISOString()
                                  .split("T")[0]
                              );
                            }
                            setExtendOpen((prev) => !prev);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold shadow-2xs transition cursor-pointer"
                        >
                          <CalendarPlus className="w-3.5 h-3.5" />
                          <span>Extend</span>
                        </button>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() =>
                            void onRoomAction({
                              action: "checkout",
                              roomId: room.id,
                            })
                          }
                          className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-semibold shadow-2xs transition cursor-pointer"
                        >
                          Check Out
                        </button>
                      </div>
                    </div>

                    {extendOpen ? (
                      <div className="rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50/60 dark:bg-blue-950/30 p-3.5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-blue-900 dark:text-blue-200 flex items-center gap-1.5">
                            <CalendarPlus className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                            Extend Guest Stay
                          </span>
                          {room.stay?.checkOutAt ? (
                            <span className="text-[11px] font-semibold text-blue-700 dark:text-blue-300 bg-background px-2 py-0.5 rounded-full border border-blue-200 dark:border-blue-800">
                              Current: {formatManilaDateTime(room.stay.checkOutAt)}
                            </span>
                          ) : null}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {[1, 2, 3].map((n) => {
                            const selected = extendNights === n;
                            return (
                              <button
                                key={n}
                                type="button"
                                disabled={submitting}
                                onClick={() => {
                                  setLocalError(null);
                                  setExtendNights(n);
                                  if (currentCheckOutIso) {
                                    setCustomExtendDate(
                                      addDaysToIso(currentCheckOutIso, n)
                                    );
                                  }
                                }}
                                className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition cursor-pointer disabled:opacity-50 ${
                                  selected
                                    ? "bg-blue-600 text-white border-blue-600"
                                    : "bg-background hover:bg-blue-600/10 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300"
                                }`}
                              >
                                +{n} {n === 1 ? "Night" : "Nights"}
                              </button>
                            );
                          })}

                          <div className="flex items-center gap-1.5">
                            <label
                              htmlFor="extend-custom-nights"
                              className="text-[11px] font-semibold text-blue-900 dark:text-blue-200"
                            >
                              Nights:
                            </label>
                            <input
                              id="extend-custom-nights"
                              type="number"
                              min={1}
                              max={30}
                              value={extendNights}
                              onChange={(e) => {
                                setLocalError(null);
                                const raw = e.target.value;
                                if (raw === "") {
                                  setExtendNights("");
                                  return;
                                }
                                const parsed = Math.min(
                                  30,
                                  Math.max(1, Math.floor(Number(raw) || 1))
                                );
                                setExtendNights(parsed);
                                if (currentCheckOutIso) {
                                  setCustomExtendDate(
                                    addDaysToIso(currentCheckOutIso, parsed)
                                  );
                                }
                              }}
                              className="w-16 px-2 py-1 text-xs bg-background border border-blue-200 dark:border-blue-800 rounded-lg text-foreground focus:outline-none focus:border-blue-500 tabular-nums"
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-blue-200/70 dark:border-blue-800/70">
                          <div className="flex items-center gap-2">
                            <label
                              htmlFor="extend-checkout-date"
                              className="text-[11px] font-semibold text-blue-900 dark:text-blue-200"
                            >
                              New Check-Out:
                            </label>
                            <input
                              id="extend-checkout-date"
                              type="date"
                              min={minExtendDate || undefined}
                              value={customExtendDate}
                              onChange={(e) => {
                                const nextDate = e.target.value;
                                setLocalError(null);
                                setCustomExtendDate(nextDate);
                                if (currentCheckOutIso && nextDate) {
                                  const diffDays = Math.round(
                                    (Date.parse(`${nextDate}T00:00:00Z`) -
                                      Date.parse(
                                        `${currentCheckOutIso}T00:00:00Z`
                                      )) /
                                      86_400_000
                                  );
                                  setExtendNights(
                                    diffDays >= 1 && diffDays <= 30
                                      ? diffDays
                                      : ""
                                  );
                                } else {
                                  setExtendNights("");
                                }
                              }}
                              className="px-2.5 py-1 text-xs bg-background border border-blue-200 dark:border-blue-800 rounded-lg text-foreground focus:outline-none focus:border-blue-500 dark:[color-scheme:dark]"
                            />
                          </div>

                          <button
                            type="button"
                            disabled={
                              submitting ||
                              (!customExtendDate && extendNights === "")
                            }
                            onClick={() => {
                              if (
                                customExtendDate &&
                                minExtendDate &&
                                customExtendDate < minExtendDate
                              ) {
                                setLocalError(
                                  "New check-out date must be after the current check-out date."
                                );
                                return;
                              }
                              if (customExtendDate) {
                                setLocalError(null);
                                void onRoomAction({
                                  action: "extend",
                                  roomId: room.id,
                                  newCheckOutDate: customExtendDate,
                                });
                                return;
                              }
                              if (
                                typeof extendNights === "number" &&
                                extendNights >= 1
                              ) {
                                setLocalError(null);
                                void onRoomAction({
                                  action: "extend",
                                  roomId: room.id,
                                  nights: extendNights,
                                });
                                return;
                              }
                              setLocalError(
                                "Please select nights or a valid new check-out date."
                              );
                            }}
                            className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold transition cursor-pointer"
                          >
                            Apply
                          </button>
                        </div>
                      </div>
                    ) : null}

                    <form
                      onSubmit={handleTransferSubmit}
                      className="pt-2 border-t border-border flex flex-wrap items-end gap-2"
                    >
                      <div className="flex-1 min-w-[160px]">
                        <label className="block text-[11px] font-semibold text-muted-foreground mb-1">
                          Transfer to Ready Room
                        </label>
                        <select
                          value={transferTargetId}
                          onChange={(e) => setTransferTargetId(e.target.value)}
                          className="w-full rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs text-foreground dark:[&>option]:bg-card dark:[&>option]:text-foreground"
                        >
                          <option value="">Choose room</option>
                          {readyTransferRooms.map((rm) => (
                            <option key={rm.id} value={rm.id}>
                              Room {rm.roomNumber} ({rm.roomType})
                            </option>
                          ))}
                        </select>
                      </div>
                      <button
                        type="submit"
                        disabled={submitting || readyTransferRooms.length === 0}
                        className="px-3 py-1.5 rounded-lg border border-border bg-card hover:bg-muted disabled:opacity-40 font-semibold text-foreground cursor-pointer"
                      >
                        Transfer
                      </button>
                    </form>
                  </div>
                ) : (
                  <form
                    onSubmit={handleCheckInSubmit}
                    className="flex flex-wrap items-end gap-2"
                  >
                    <div className="flex-1 min-w-[180px]">
                      <label className="block text-[11px] font-semibold text-muted-foreground mb-1">
                        Guest Name <span className="text-red-500 dark:text-red-400">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={80}
                        value={guestName}
                        onChange={(e) => setGuestName(e.target.value)}
                        placeholder="e.g. Elena Mendoza"
                        className="w-full rounded-lg border border-border bg-card px-3 py-1.5 text-xs text-foreground focus:outline-none focus:border-[#244ddc]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={submitting || displayStatus !== "Ready"}
                      className="px-3.5 py-1.5 rounded-lg bg-[#244ddc] hover:bg-[#1d3eb8] disabled:opacity-45 text-white font-semibold cursor-pointer"
                    >
                      Check In
                    </button>
                    {displayStatus !== "Ready" ? (
                      <p className="w-full text-[11px] text-amber-700 dark:text-amber-300">
                        Check-in requires status{" "}
                        <span className="font-semibold">Ready</span> (currently{" "}
                        <span className="font-semibold">{displayStatus}</span>).
                      </p>
                    ) : null}
                  </form>
                )}
              </section>

              {/* Housekeeping */}
              <section className="p-4 rounded-xl border border-border bg-background flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-foreground">
                    Housekeeping
                  </h3>
                  <p className="text-muted-foreground">
                    Current status: {room.cleanStatus}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() =>
                    void onStatusPatch(room.id, { action: "toggle_clean" })
                  }
                  className="px-3 py-1.5 rounded-lg border border-border bg-card hover:bg-muted font-semibold text-foreground cursor-pointer"
                >
                  {room.cleanStatus === "Clean" ? "Mark Dirty" : "Mark Clean"}
                </button>
              </section>

              {/* Out-of-Order Hold */}
              <section className="p-4 rounded-xl border border-border bg-background space-y-2.5">
                <h3 className="text-sm font-bold text-foreground">
                  Out-of-Order Hold
                </h3>
                {room.isOoo ? (
                  <div className="space-y-2">
                    <p className="text-foreground font-medium">
                      {room.oooReason || "Maintenance Hold"}
                      {room.oooUntil ? ` (Until ${room.oooUntil})` : ""}
                    </p>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() =>
                        void onStatusPatch(room.id, { action: "release_ooo" })
                      }
                      className="px-3 py-1.5 rounded-lg border border-border bg-card hover:bg-muted font-semibold text-foreground cursor-pointer"
                    >
                      Release Hold
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleOooSubmit} className="space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-muted-foreground mb-1">
                          Reason <span className="text-red-500 dark:text-red-400">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={200}
                          value={oooReason}
                          onChange={(e) => setOooReason(e.target.value)}
                          placeholder="e.g. HVAC inspection"
                          className="w-full rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs text-foreground"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-muted-foreground mb-1">
                          Expected Release Date
                        </label>
                        <input
                          type="date"
                          min={new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" })}
                          max={new Date(Date.now() + 365 * 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Manila" })}
                          value={oooUntil}
                          onChange={(e) => setOooUntil(e.target.value)}
                          className="w-full rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs text-foreground dark:[color-scheme:dark]"
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={submitting || Boolean(room.stay)}
                      className="px-3 py-1.5 rounded-lg border border-border bg-card hover:bg-muted disabled:opacity-45 font-semibold text-foreground cursor-pointer"
                    >
                      Place Hold
                    </button>
                  </form>
                )}
              </section>

              {/* Cross-link to RFID & Power Control */}
              <section className="p-4 rounded-xl border border-border bg-background flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-foreground">
                    RFID &amp; Room Power
                  </h3>
                  <p className="text-muted-foreground">
                    {activeCards.length} active guest card(s) • Key Gen{" "}
                    {room.keyGeneration}
                  </p>
                </div>
                <Link
                  href={`/hos/rfid-power?room=${room.id}`}
                  className="px-3 py-1.5 rounded-lg bg-[#244ddc] hover:bg-[#1d3eb8] text-white font-semibold shrink-0"
                >
                  Open RFID &amp; Power
                </Link>
              </section>
            </>
          ) : (
            <>
              {/* RFID Mode: Guest Cards */}
              <section className="p-4 rounded-xl border border-border bg-background space-y-2.5">
                <h3 className="text-sm font-bold text-foreground">
                  Guest Cards
                </h3>
                {activeCards.length === 0 ? (
                  <p className="text-muted-foreground">No active guest cards.</p>
                ) : (
                  <div className="space-y-2">
                    {activeCards.map((c) => (
                      <div
                        key={c.id}
                        className="p-3 rounded-lg border border-border bg-card flex items-center justify-between gap-2"
                      >
                        <div>
                          <div className="font-mono font-bold text-foreground">
                            {c.id}
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            Expires {formatManilaDateTime(c.validUntil)}
                          </div>
                        </div>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            disabled={submitting || !room.online}
                            onClick={() =>
                              void onRfidAction({
                                action: "report_lost",
                                roomId: room.id,
                                cardId: c.id,
                              })
                            }
                            className="px-2.5 py-1 rounded-md border border-border hover:bg-muted disabled:opacity-40 font-semibold text-foreground cursor-pointer"
                          >
                            Report Lost
                          </button>
                          <button
                            type="button"
                            disabled={submitting || !room.online}
                            onClick={() =>
                              void onRfidAction({
                                action: "revoke_card",
                                roomId: room.id,
                                cardId: c.id,
                              })
                            }
                            className="px-2.5 py-1 rounded-md border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 disabled:opacity-40 font-semibold text-rose-700 dark:text-rose-300 cursor-pointer"
                          >
                            Revoke
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Issue Credential */}
              <section className="p-4 rounded-xl border border-border bg-background flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-foreground">
                    Issue Credential
                  </h3>
                  <p className="text-muted-foreground">
                    Key generation {room.keyGeneration}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={
                    submitting ||
                    !room.stay ||
                    room.isOoo ||
                    room.cleanStatus !== "Clean" ||
                    !room.online
                  }
                  onClick={() =>
                    void onRfidAction({ action: "issue_card", roomId: room.id })
                  }
                  className="px-3.5 py-1.5 rounded-lg bg-[#244ddc] hover:bg-[#1d3eb8] disabled:opacity-45 text-white font-semibold cursor-pointer"
                >
                  Issue Guest Card
                </button>
              </section>

              {/* Power Slot */}
              <section className="p-4 rounded-xl border border-border bg-background space-y-2.5">
                <h3 className="text-sm font-bold text-foreground">
                  Power Slot
                </h3>
                <form
                  onSubmit={handleSlotInsert}
                  className="flex flex-wrap items-end gap-2"
                >
                  <div className="flex-1 min-w-[160px]">
                    <label className="block text-[11px] font-semibold text-muted-foreground mb-1">
                      Credential
                    </label>
                    <select
                      value={selectedCardId}
                      onChange={(e) => setSelectedCardId(e.target.value)}
                      className="w-full rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs text-foreground dark:[&>option]:bg-card dark:[&>option]:text-foreground"
                    >
                      <option value="">Choose a card</option>
                      {eligibleSlotCards.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.id} (Room {c.roomNumber})
                        </option>
                      ))}
                      <option value="UNVERIFIED-CARD">Unverified card</option>
                    </select>
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-3 py-1.5 rounded-lg bg-[#244ddc] hover:bg-[#1d3eb8] text-white font-semibold cursor-pointer"
                  >
                    Insert Card
                  </button>
                </form>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-muted-foreground">
                    {room.insertedCardId
                      ? `In slot: ${room.insertedCardId}`
                      : "Slot is empty"}
                    {room.cutoffAt
                      ? ` • Cutoff ${formatManilaDateTime(room.cutoffAt)}`
                      : ""}
                  </span>
                  <button
                    type="button"
                    disabled={submitting || !room.insertedCardId}
                    onClick={() =>
                      void onRfidAction({
                        action: "remove_card",
                        roomId: room.id,
                      })
                    }
                    className="px-3 py-1 rounded-lg border border-border bg-card hover:bg-muted disabled:opacity-40 font-semibold text-foreground cursor-pointer"
                  >
                    Remove Card
                  </button>
                </div>
              </section>

              {/* Controller */}
              <section className="p-4 rounded-xl border border-border bg-background space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-foreground">
                    Controller
                  </h3>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${getStatusPillClass(
                      room.online ? "Online" : "Offline"
                    )}`}
                  >
                    {room.online ? "Online" : "Offline"}
                  </span>
                </div>
                <p className="text-muted-foreground">
                  Always-on circuits remain energized during outages.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() =>
                      void onRfidAction({
                        action: "toggle_connection",
                        roomId: room.id,
                      })
                    }
                    className="px-2.5 py-1.5 rounded-lg border border-border bg-card hover:bg-muted font-semibold text-foreground cursor-pointer"
                  >
                    {room.online ? "Simulate Outage" : "Reconnect"}
                  </button>
                  {(["POWER_ON", "POWER_OFF", "ECO_SETBACK"] as RoomPowerStatus[]).map(
                    (pm) => (
                      <button
                        key={pm}
                        type="button"
                        disabled={submitting || !room.online}
                        onClick={() =>
                          void onRfidAction({
                            action: "override_power",
                            roomId: room.id,
                            mode: pm,
                          })
                        }
                        className="px-2.5 py-1.5 rounded-lg border border-border bg-card hover:bg-muted disabled:opacity-40 font-semibold text-foreground cursor-pointer"
                      >
                        {pm === "POWER_ON"
                          ? "ON"
                          : pm === "POWER_OFF"
                          ? "OFF"
                          : "PRE_COOL"}
                      </button>
                    )
                  )}
                </div>
              </section>

              {/* Cross-link back to Room Management */}
              <section className="p-4 rounded-xl border border-border bg-background flex items-center justify-between">
                <span className="font-semibold text-foreground">
                  Room Operations
                </span>
                <Link
                  href={`/hos/room-management?room=${room.id}`}
                  className="px-3 py-1.5 rounded-lg border border-border bg-card hover:bg-muted font-semibold text-foreground"
                >
                  Open Room Management
                </Link>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
