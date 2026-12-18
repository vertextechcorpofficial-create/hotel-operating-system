import type {
  PowerOverrideReason,
  RfidCardRecord,
  RfidRevokeReason,
  RoomOperationalDisplay,
  RoomOpsAuditEntry,
  RoomOpsRecord,
} from "../types";

/** A room can hold at most this many active guest cards. */
export const MAX_GUEST_CARDS_PER_ROOM = 4;
/** Security alert: this many denied cards in a row on one room ... */
export const DENIED_ALERT_COUNT = 3;
/** ... inside this many milliseconds (5 minutes). */
export const DENIED_ALERT_WINDOW_MS = 5 * 60 * 1000;

export const REVOKE_REASON_LABELS: Record<
  Exclude<RfidRevokeReason, "lost_card">,
  string
> = {
  manual: "Manual",
  checkout: "Checkout",
  room_transfer: "Room transfer",
  expired: "Expired",
};

export const OVERRIDE_REASON_LABELS: Record<PowerOverrideReason, string> = {
  pre_arrival_cool: "Pre-arrival cool",
  emergency: "Emergency",
  maintenance_test: "Maintenance test",
  guest_request: "Guest request",
};

export function getRoomDisplayStatus(
  room: RoomOpsRecord
): RoomOperationalDisplay {
  if (room.isOoo) return "Out of Order";
  if (room.stay || room.operationalStatusId === 2) return "Occupied";
  if (room.cleanStatus === "Clean" && room.housekeepingStatusId === 1) {
    return "Ready";
  }
  return "Turnaround";
}

export function getActiveCardsForRoom(
  cards: RfidCardRecord[],
  roomId: number,
  now = Date.now()
): RfidCardRecord[] {
  return cards.filter(
    (c) => c.roomId === roomId && c.status === "active" && c.validUntil > now
  );
}

export function validateMeaningfulReason(
  text: string,
  label = "Reason"
): { ok: boolean; error?: string } {
  const trimmed = text.trim();
  if (trimmed.length < 3 || trimmed.length > 200) {
    return {
      ok: false,
      error: `${label} must be between 3 and 200 characters.`,
    };
  }
  if (!/[A-Za-z]{2,}/.test(trimmed) || /(.)\1{5,}/.test(trimmed)) {
    return {
      ok: false,
      error: `${label} must include meaningful words (not only numbers or spam).`,
    };
  }
  return { ok: true };
}

export function validateGuestName(name: string): {
  ok: boolean;
  error?: string;
} {
  const trimmed = name.trim();
  if (trimmed.length < 2 || trimmed.length > 80) {
    return { ok: false, error: "Guest name must be 2–80 characters." };
  }
  if (
    !/[A-Za-z]{2,}/.test(trimmed) ||
    /\d/.test(trimmed) ||
    /(.)\1{5,}/.test(trimmed)
  ) {
    return {
      ok: false,
      error:
        "Guest name must contain valid letters without numbers or spam characters.",
    };
  }
  return { ok: true };
}

export function formatManilaDateTime(ms: number | null | undefined): string {
  if (!ms) return "—";
  return new Intl.DateTimeFormat("en-PH", {
    timeZone: "Asia/Manila",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(ms));
}

/**
 * Why a card must be refused at this room, or null when it is allowed in.
 * Order matters: the most specific, most useful reason is returned first.
 */
export function getCardDenialReason(
  card: RfidCardRecord | undefined,
  room: Pick<RoomOpsRecord, "id" | "keyGeneration">,
  now = Date.now()
): string | null {
  if (!card) return "unregistered card";
  if (card.status === "lost") return "lost card";
  if (card.status === "revoked") return "revoked card";
  if (card.status === "expired" || card.validUntil <= now) return "expired card";
  if (card.roomId !== room.id) return "wrong room";
  if (card.keyGeneration !== room.keyGeneration) return "old key generation";
  return null;
}

export interface DenialAlert {
  roomId: number;
  roomNumber: string;
  count: number;
  lastAt: number;
}

/**
 * Security alert: 3 or more denied cards on one room within 5 minutes,
 * with no accepted card in between. Newest log entries come first.
 */
export function getDenialAlerts(
  logs: RoomOpsAuditEntry[],
  now = Date.now()
): DenialAlert[] {
  const byRoom = new Map<number, DenialAlert>();
  const closed = new Set<number>();
  for (const l of logs) {
    if (now - l.time > DENIED_ALERT_WINDOW_MS) break;
    if (closed.has(l.roomId)) continue;
    if (l.event === "card_inserted") {
      closed.add(l.roomId);
      continue;
    }
    if (l.event !== "access_denied") continue;
    const cur = byRoom.get(l.roomId);
    if (cur) cur.count += 1;
    else byRoom.set(l.roomId, { roomId: l.roomId, roomNumber: l.roomNumber, count: 1, lastAt: l.time });
  }
  return [...byRoom.values()].filter((a) => a.count >= DENIED_ALERT_COUNT);
}
