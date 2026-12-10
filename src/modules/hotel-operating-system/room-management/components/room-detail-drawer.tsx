"use client";

import { useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";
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
  const [localError, setLocalError] = useState<string | null>(null);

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

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-2xs z-50 flex justify-end">
      <div className="bg-card text-card-foreground border-l border-border w-full max-w-[520px] h-full flex flex-col shadow-2xl">
        <div className="px-5 py-4 bg-muted/40 border-b border-border flex items-center justify-between">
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
                    <div>
                      <div className="font-bold text-foreground">
                        {room.stay?.guestName || "In-House Guest"}{" "}
                        <span className="font-mono text-muted-foreground font-normal">
                          • {room.stay?.reservationId || `ROOM-${room.roomNumber}`}
                        </span>
                      </div>
                      <div className="text-muted-foreground mt-0.5">
                        {room.stay?.checkOutAt
                          ? `Checkout ${formatManilaDateTime(
                              room.stay.checkOutAt
                            )}`
                          : "Active Stay"}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() =>
                          void onRoomAction({
                            action: "extend",
                            roomId: room.id,
                          })
                        }
                        className="px-3 py-1.5 rounded-lg border border-border bg-card hover:bg-muted font-semibold text-foreground cursor-pointer"
                      >
                        Extend 1 Day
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
                        className="px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 text-rose-700 dark:text-rose-300 font-semibold cursor-pointer"
                      >
                        Check Out
                      </button>
                    </div>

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
                        Guest Name *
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
                          Reason *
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
                          min="2025-01-01"
                          max="2028-12-31"
                          value={oooUntil}
                          onChange={(e) => setOooUntil(e.target.value)}
                          className="w-full rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs text-foreground"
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
