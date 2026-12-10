import type {
  ChannelRole,
  IngestedOtaReservation,
  RoomInventoryRow,
} from "../types";

export interface SellableCalculation {
  netPhysicalAvailable: number;
  sellableToOta: number;
  stopSell: boolean;
  cap: number;
}

export function canRoleManageChannels(role: ChannelRole): boolean {
  return role === "Manager" || role === "SysAdmin";
}

export function canRoleResolveOverbooking(role: ChannelRole): boolean {
  return role === "Manager" || role === "SysAdmin" || role === "Supervisor";
}

export function computeSellableOtaInventory(
  roomRow: RoomInventoryRow,
  dateStr: string
): SellableCalculation {
  const cell = roomRow.dates[dateStr];
  if (!cell) {
    return {
      netPhysicalAvailable: 0,
      sellableToOta: 0,
      stopSell: false,
      cap: 0,
    };
  }

  const netPhysicalAvailable = Math.max(
    0,
    roomRow.physicalRooms - roomRow.outOfOrder - cell.confirmed - cell.groupHolds
  );

  if (cell.stopSell) {
    return {
      netPhysicalAvailable,
      sellableToOta: 0,
      stopSell: true,
      cap: cell.cap,
    };
  }

  return {
    netPhysicalAvailable,
    sellableToOta: Math.min(netPhysicalAvailable, cell.cap),
    stopSell: false,
    cap: cell.cap,
  };
}

export function computeCommissionBreakdown(
  grossAmount: number,
  commissionPct: number
): {
  grossAmount: number;
  commissionPct: number;
  commissionAmount: number;
  netPayout: number;
} {
  const safeGross = Math.max(0, grossAmount);
  const safePct = Math.max(0, Math.min(100, commissionPct));
  const commissionAmount = Math.round(safeGross * (safePct / 100));
  return {
    grossAmount: safeGross,
    commissionPct: safePct,
    commissionAmount,
    netPayout: Math.max(0, safeGross - commissionAmount),
  };
}

export function findDuplicateExternalBooking(
  reservations: IngestedOtaReservation[],
  externalId: string
): IngestedOtaReservation | undefined {
  const needle = externalId.trim().toLowerCase();
  if (!needle) return undefined;
  return reservations.find((r) => r.externalId.trim().toLowerCase() === needle);
}

export function formatMatrixDateHeader(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return dateStr;
  const month = d.toLocaleString("en-US", { month: "short", timeZone: "UTC" });
  const day = String(d.getUTCDate()).padStart(2, "0");
  const weekday = d.toLocaleString("en-US", {
    weekday: "short",
    timeZone: "UTC",
  });
  return `${month} ${day} (${weekday})`;
}

export function computeExponentialBackoffMs(attempt: number): number {
  const clamped = Math.max(1, Math.min(attempt, 5));
  return Math.min(30000, 1000 * 2 ** (clamped - 1));
}

export function validateOtaPartnerName(value: string): {
  ok: boolean;
  error?: string;
} {
  const trimmed = value.trim();
  if (trimmed.length < 2 || trimmed.length > 80) {
    return {
      ok: false,
      error: "Partner / Business Name must be between 2 and 80 characters.",
    };
  }
  const letters = trimmed.match(/[A-Za-z]/g) || [];
  if (letters.length < 2) {
    return {
      ok: false,
      error: "Partner / Business Name must include at least 2 letters.",
    };
  }
  if (/^\d+$/.test(trimmed.replace(/[\s\-_.]/g, ""))) {
    return {
      ok: false,
      error: "Partner / Business Name cannot be numbers only.",
    };
  }
  if (/(.)\1{3,}/i.test(trimmed) || /[bcdfghjklmnpqrstvwxz]{5,}/i.test(trimmed)) {
    return {
      ok: false,
      error: "Enter a real Partner / Business Name (avoid random characters).",
    };
  }
  return { ok: true };
}

export function validateOtaIcalUrl(value: string): {
  ok: boolean;
  error?: string;
} {
  const trimmed = value.trim();
  if (!trimmed) {
    return { ok: false, error: "iCal / Sync Endpoint Link is required." };
  }
  if (/\s/.test(trimmed)) {
    return {
      ok: false,
      error: "iCal / Sync Endpoint Link cannot contain spaces.",
    };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      ok: false,
      error:
        "iCal / Sync Endpoint Link must be a valid https:// URL (e.g. https://admin.booking.com/ical/...).",
    };
  }
  if (parsed.protocol !== "https:") {
    return {
      ok: false,
      error: "iCal / Sync Endpoint Link must use https://.",
    };
  }
  if (!parsed.hostname || !parsed.hostname.includes(".")) {
    return {
      ok: false,
      error: "iCal / Sync Endpoint Link must include a valid domain host.",
    };
  }
  return { ok: true };
}

export function validateOtaWebhookSecret(value?: string): {
  ok: boolean;
  error?: string;
} {
  const trimmed = (value || "").trim();
  if (!trimmed) return { ok: true };
  if (!/^whsec_[A-Za-z0-9_-]{8,110}$/.test(trimmed)) {
    return {
      ok: false,
      error:
        "Webhook Secret must start with whsec_ followed by at least 8 alphanumeric/underscore/hyphen characters.",
    };
  }
  return { ok: true };
}
