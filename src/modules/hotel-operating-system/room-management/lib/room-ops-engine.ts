import type {
  RfidCardRecord,
  RoomOperationalDisplay,
  RoomOpsRecord,
} from "../types";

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
