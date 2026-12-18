"use client";

import { useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import {
  formatManilaDateTime,
  getActiveCardsForRoom,
  getRoomDisplayStatus,
  MAX_GUEST_CARDS_PER_ROOM,
  OVERRIDE_REASON_LABELS,
  REVOKE_REASON_LABELS,
  validateGuestName,
  validateMeaningfulReason,
} from "../lib/room-ops-engine";
import type {
  PowerOverrideReason,
  RfidActionResult,
  RfidCardRecord,
  RfidRevokeReason,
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
  onRfidAction: (
    payload: Record<string, unknown>
  ) => Promise<RfidActionResult | void>;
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
  // Card the staff member is about to revoke or report lost (asks first).
  const [pendingCard, setPendingCard] = useState<{
    card: RfidCardRecord;
    lost: boolean;
  } | null>(null);
  const [revokeReason, setRevokeReason] = useState<RfidRevokeReason | "">("");
  // Last answer of the power slot, shown right under the Insert button.
  const [slotResult, setSlotResult] = useState<RfidActionResult | null>(null);
  const [drawerResult, setDrawerResult] = useState<RfidActionResult | null>(
    null
  );
  const [overrideReason, setOverrideReason] = useState<
    PowerOverrideReason | ""
  >("");

  if (!room) return null;

  const displayStatus = getRoomDisplayStatus(room);
  const activeCards = getActiveCardsForRoom(allCards, room.id);
  const readyTransferRooms = allRooms.filter(
    (r) => r.id !== room.id && getRoomDisplayStatus(r) === "Ready"
  );
  // Every card can be tried in the slot. Lost, revoked, expired and
  // wrong-room cards must be refused, so they have to be selectable.
  const slotCards = allCards.filter(
    (c) => c.roomId === room.id || c.status === "active"
  );
  // eslint-disable-next-line react-hooks/purity -- status as of this render; any action re-renders
  const nowMs = Date.now();
  const cardState = (c: RfidCardRecord): string =>
    c.status === "active" && c.validUntil <= nowMs ? "expired" : c.status;
  const guestCardLimitReached =
    activeCards.length >= MAX_GUEST_CARDS_PER_ROOM;
  // Plain-words reason why a button is greyed out, so it never looks broken.
  const issueBlockedWhy = !room.stay
    ? "No active reservation in this room."
    : room.isOoo
    ? "Room is out of order."
    : room.cleanStatus !== "Clean"
    ? "Room is dirty. Clean it first."
    : !room.online
    ? "Controller is offline."
    : guestCardLimitReached
    ? `Limit reached: ${MAX_GUEST_CARDS_PER_ROOM} active cards per room.`
    : "";

  const runDrawerRfidAction = async (payload: Record<string, unknown>) => {
    setDrawerResult(null);
    const result = await onRfidAction(payload);
    if (result) setDrawerResult(result);
  };

  const confirmRevoke = async () => {
    if (!pendingCard) return;
    const { card, lost } = pendingCard;
    if (!lost && !revokeReason) {
      setLocalError("Choose a reason before revoking.");
      return;
    }
    setLocalError(null);
    setPendingCard(null);
    await runDrawerRfidAction(
      lost
        ? { action: "report_lost", roomId: room.id, cardId: card.id }
        : {
            action: "revoke_card",
            roomId: room.id,
            cardId: card.id,
            reason: revokeReason,
          }
    );
    setRevokeReason("");
  };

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
    setDrawerResult(null);
    setSlotResult(null);
    const result = await onRfidAction({
      action: "insert_card",
      roomId: room.id,
      cardId: selectedCardId,
    });
    if (result) setSlotResult(result);
  };

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-2xs z-50 flex justify-end">
      {pendingCard ? (
        <div
          className="fixed inset-0 z-[60] bg-black/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={pendingCard.lost ? "Report card lost" : "Revoke card"}
        >
          <div className="w-full max-w-sm rounded-xl border border-border bg-card text-card-foreground p-5 shadow-2xl space-y-3 text-xs">
            <h3 className="text-sm font-bold text-foreground">
              {pendingCard.lost ? "Report card lost" : "Revoke card"}{" "}
              <span className="font-mono">{pendingCard.card.id}</span>?
            </h3>
            <p className="text-muted-foreground">
              Room {pendingCard.card.roomNumber}. This cannot be undone.
              {pendingCard.lost
                ? " The room key generation goes up and every older guest card of this room stops working."
                : " The card stops working at the door and the power slot right away."}
            </p>
            {pendingCard.lost ? (
              <p className="font-semibold text-foreground">
                Reason: Lost card
              </p>
            ) : (
              <div>
                <label className="block text-[11px] font-semibold text-muted-foreground mb-1">
                  Reason (required)
                </label>
                <select
                  autoFocus
                  value={revokeReason}
                  onChange={(e) =>
                    setRevokeReason(e.target.value as RfidRevokeReason | "")
                  }
                  className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-foreground dark:[&>option]:bg-card dark:[&>option]:text-foreground"
                >
                  <option value="">Choose a reason</option>
                  {(
                    Object.keys(REVOKE_REASON_LABELS) as Array<
                      keyof typeof REVOKE_REASON_LABELS
                    >
                  ).map((k) => (
                    <option key={k} value={k}>
                      {REVOKE_REASON_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {localError ? (
              <p className="text-rose-600 dark:text-rose-400 font-semibold">
                {localError}
              </p>
            ) : null}
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setPendingCard(null);
                  setLocalError(null);
                }}
                className="px-3 py-1.5 rounded-lg border border-border bg-card hover:bg-muted font-semibold text-foreground cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void confirmRevoke()}
                className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-45 text-white font-semibold cursor-pointer"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      ) : null}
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
          {drawerResult ? (
            <p
              role={drawerResult.ok ? "status" : "alert"}
              className={`px-3 py-2 rounded-lg border font-semibold ${
                drawerResult.ok
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800"
                  : "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800"
              }`}
            >
              {drawerResult.message}
            </p>
          ) : null}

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
                  href="/hos/room-management/rfid"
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
                {!room.online ? (
                  <p className="px-3 py-2 rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200 font-medium">
                    Controller is offline. Reconnect it to revoke cards or
                    report a lost card.
                  </p>
                ) : null}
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
                            onClick={() => {
                              setLocalError(null);
                              setRevokeReason("");
                              setPendingCard({ card: c, lost: true });
                            }}
                            className="px-2.5 py-1 rounded-md border border-border hover:bg-muted disabled:opacity-40 font-semibold text-foreground cursor-pointer"
                          >
                            Report Lost
                          </button>
                          <button
                            type="button"
                            disabled={submitting || !room.online}
                            onClick={() => {
                              setLocalError(null);
                              setRevokeReason("");
                              setPendingCard({ card: c, lost: false });
                            }}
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
                    Key generation {room.keyGeneration} •{" "}
                    {activeCards.length}/{MAX_GUEST_CARDS_PER_ROOM} guest cards
                  </p>
                  {issueBlockedWhy ? (
                    <p className="text-amber-700 dark:text-amber-300 font-medium mt-0.5">
                      Cannot issue: {issueBlockedWhy}
                    </p>
                  ) : null}
                </div>
                <button
                  type="button"
                  disabled={
                    submitting ||
                    !room.stay ||
                    room.isOoo ||
                    room.cleanStatus !== "Clean" ||
                    !room.online ||
                    guestCardLimitReached
                  }
                  title={
                    guestCardLimitReached
                      ? `Limit reached: ${MAX_GUEST_CARDS_PER_ROOM} active cards per room`
                      : undefined
                  }
                  onClick={() =>
                    void runDrawerRfidAction({
                      action: "issue_card",
                      roomId: room.id,
                    })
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
                      {slotCards.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.id} · Room {c.roomNumber} · {cardState(c)}
                        </option>
                      ))}
                      <option value="UNVERIFIED-CARD">
                        Unregistered / dummy card
                      </option>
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
                {slotResult ? (
                  <p
                    role="alert"
                    className={`px-3 py-2 rounded-lg border font-semibold ${
                      slotResult.ok
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800"
                        : "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800"
                    }`}
                  >
                    {slotResult.message}
                  </p>
                ) : null}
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
                      void runDrawerRfidAction({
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
                  Always-on circuits (fire detectors, fridge, Wi-Fi) stay on
                  during outages. Remote override needs a reason and is logged
                  with your name.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() =>
                      void runDrawerRfidAction({
                        action: "toggle_connection",
                        roomId: room.id,
                      })
                    }
                    className="px-2.5 py-1.5 rounded-lg border border-border bg-card hover:bg-muted font-semibold text-foreground cursor-pointer"
                  >
                    {room.online ? "Simulate Outage" : "Reconnect"}
                  </button>
                  <select
                    aria-label="Override reason"
                    value={overrideReason}
                    onChange={(e) =>
                      setOverrideReason(e.target.value as PowerOverrideReason | "")
                    }
                    className="rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs text-foreground dark:[&>option]:bg-card dark:[&>option]:text-foreground"
                  >
                    <option value="">Reason (required)</option>
                    {(
                      Object.keys(OVERRIDE_REASON_LABELS) as PowerOverrideReason[]
                    ).map((k) => (
                      <option key={k} value={k}>
                        {OVERRIDE_REASON_LABELS[k]}
                      </option>
                    ))}
                  </select>
                  {(["POWER_ON", "POWER_OFF", "ECO_SETBACK"] as RoomPowerStatus[]).map(
                    (pm) => (
                      <button
                        key={pm}
                        type="button"
                        disabled={submitting || !room.online}
                        title={
                          overrideReason ? undefined : "Choose a reason first"
                        }
                        onClick={() => {
                          if (!overrideReason) {
                            setDrawerResult({
                              ok: false,
                              message: "Choose a reason before overriding the power.",
                            });
                            return;
                          }
                          void runDrawerRfidAction({
                            action: "override_power",
                            roomId: room.id,
                            mode: pm,
                            reason: overrideReason,
                          });
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-border bg-card hover:bg-muted disabled:opacity-40 font-semibold text-foreground cursor-pointer"
                      >
                        {pm === "POWER_ON"
                          ? "Power ON"
                          : pm === "POWER_OFF"
                          ? "Power OFF"
                          : "Eco setback"}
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
