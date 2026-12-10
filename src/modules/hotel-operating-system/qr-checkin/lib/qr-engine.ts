import type {
  PortalRequestStatus,
  QrReservationRecord,
  QrRoomInventory,
} from "../types";

export const EXPRESS_STEPS = [
  "QR Issued",
  "Scanned at Desk",
  "ID Verified",
  "Checked In",
] as const;

export const ID_TYPES = [
  "Philippine Passport",
  "Driver's License",
  "PhilSys National ID",
  "UMID",
] as const;

export const HOUSEKEEPING_CATEGORIES = [
  "Towel / Linen Refresh",
  "Toiletries Replenishment",
  "Room Make-Up",
] as const;

export const MAINTENANCE_CATEGORIES = [
  "AC / Temp",
  "Plumbing",
  "Wi-Fi",
  "Lighting",
] as const;

export function formatPeso(n: number): string {
  const abs = Math.abs(n).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return n < 0 ? `-₱${abs}` : `₱${abs}`;
}

export function generateDeterministicToken(seed: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b1;
  for (let i = 0; i < seed.length; i++) {
    const c = seed.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + i * 31;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const p1 = (h1 >>> 0).toString(16).toUpperCase().padStart(8, "0");
  const p2 = (h2 >>> 0).toString(16).toUpperCase().padStart(8, "0");
  return `VOS-QR-${p1.slice(0, 4)}-${p2.slice(0, 4)}-${p1.slice(4, 8)}`;
}

export function generateDeterministicPin(seed: string): string {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const num = 1000 + ((h >>> 0) % 9000);
  return String(num);
}

export function computeFolioBalance(res: QrReservationRecord): number {
  return res.folio.reduce((sum, item) => sum + item.amount, 0);
}

export function validatePortalCredentials(
  res: QrReservationRecord | undefined,
  credential: string
): { ok: boolean; error?: string } {
  if (!res) {
    return { ok: false, error: "Room reservation not found." };
  }
  if (res.status !== "Checked In") {
    return {
      ok: false,
      error: "Session expired. This room has already been checked out.",
    };
  }
  const cleaned = credential.trim();
  if (!cleaned) {
    return { ok: false, error: "Enter your Last Name or 4-digit Check-In PIN." };
  }
  if (
    cleaned.toLowerCase() === res.lastName.toLowerCase() ||
    cleaned === res.pin
  ) {
    return { ok: true };
  }
  return {
    ok: false,
    error: "Invalid Last Name or Check-In PIN. Please try again.",
  };
}

export function validatePortalNotes(notes: string): {
  ok: boolean;
  error?: string;
} {
  const trimmed = notes.trim();
  if (trimmed.length < 3 || trimmed.length > 240) {
    return { ok: false, error: "Request notes must be 3–240 characters." };
  }
  if (!/[A-Za-z]{2,}/.test(trimmed) || /(.)\1{5,}/.test(trimmed)) {
    return {
      ok: false,
      error: "Please describe the request with meaningful text.",
    };
  }
  return { ok: true };
}

export function getCleanRoomsForType(
  rooms: QrRoomInventory[],
  roomType: string
): QrRoomInventory[] {
  return rooms.filter(
    (rm) => rm.type === roomType && rm.status === "Inspected / Clean"
  );
}

export function getUpgradeRoomCandidate(
  rooms: QrRoomInventory[],
  currentType: string
): QrRoomInventory | undefined {
  return (
    rooms.find(
      (rm) =>
        rm.isUpgradeTarget &&
        rm.status === "Inspected / Clean" &&
        rm.type !== currentType
    ) ||
    rooms.find(
      (rm) => rm.status === "Inspected / Clean" && rm.type !== currentType
    )
  );
}

export function getNextTicketStatus(
  current: PortalRequestStatus
): PortalRequestStatus | null {
  switch (current) {
    case "Submitted":
      return "Routed to Department";
    case "Routed to Department":
      return "In Progress";
    case "In Progress":
      return "Resolved";
    default:
      return null;
  }
}
