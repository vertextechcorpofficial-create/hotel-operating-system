import { cookies } from "next/headers";
import { COOKIE_NAME, decodeJwtPayload } from "@/lib/auth-utils";
import type {
  AmenityBooking,
  AmenityFolioPosting,
  AmenityReservationOption,
  AmenityResource,
} from "../types";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL || process.env.API_BASE_URL || "";

export function getManilaBusinessDate(now: Date = new Date()): string {
  const manilaMs = now.getTime() + 8 * 60 * 60 * 1000 - 2 * 60 * 60 * 1000;
  return new Date(manilaMs).toISOString().split("T")[0];
}

export function getManilaTimestamp(now: Date = new Date()): string {
  const manilaMs = now.getTime() + 8 * 60 * 60 * 1000;
  const iso = new Date(manilaMs).toISOString();
  return `${iso.slice(0, 10)} ${iso.slice(11, 16)}`;
}

export async function getAuthActor(fallbackRole = "Receptionist"): Promise<{
  authenticated: boolean;
  userId: number | null;
  actorName: string;
}> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) {
    return { authenticated: false, userId: null, actorName: fallbackRole };
  }
  const payload = decodeJwtPayload(token);
  if (!payload) {
    return { authenticated: false, userId: null, actorName: fallbackRole };
  }
  if (typeof payload.exp === "number" && payload.exp * 1000 <= Date.now()) {
    return { authenticated: false, userId: null, actorName: fallbackRole };
  }

  const rawSub = payload.sub;
  const userId =
    typeof rawSub === "number"
      ? rawSub
      : typeof rawSub === "string" && /^\d+$/.test(rawSub)
      ? parseInt(rawSub, 10)
      : null;

  const first =
    (typeof payload.Firstname === "string" && payload.Firstname) ||
    (typeof payload.first_name === "string" && payload.first_name) ||
    "";
  const last =
    (typeof payload.LastName === "string" && payload.LastName) ||
    (typeof payload.last_name === "string" && payload.last_name) ||
    "";
  const name =
    [first, last].filter(Boolean).join(" ") ||
    (typeof payload.name === "string" && payload.name) ||
    (typeof payload.email === "string" && payload.email) ||
    "Staff User";

  return { authenticated: true, userId, actorName: name };
}

export function getDirectusHeaders(): Record<string, string> {
  const staticToken = process.env.DIRECTUS_STATIC_TOKEN;
  return {
    "Content-Type": "application/json",
    ...(staticToken ? { Authorization: `Bearer ${staticToken}` } : {}),
  };
}

interface AmenityMemoryStore {
  resources: AmenityResource[];
  bookings: AmenityBooking[];
  folioPostings: AmenityFolioPosting[];
}

const globalForAmenity = globalThis as unknown as {
  __hosAmenityStore?: AmenityMemoryStore;
};

function buildInitialStore(today: string): AmenityMemoryStore {
  return {
    resources: [
      {
        id: "RES-SPA-01",
        name: "Hilot Suite 1 (Couples)",
        category: "Spa Room",
        capacity: 2,
        active: true,
        shiftStart: 9,
        shiftEnd: 18,
      },
      {
        id: "RES-SPA-02",
        name: "Serenity Massage Room 2",
        category: "Spa Room",
        capacity: 1,
        active: true,
        shiftStart: 9,
        shiftEnd: 18,
      },
      {
        id: "RES-REC-01",
        name: "Championship Tennis Court A",
        category: "Recreation",
        capacity: 4,
        active: true,
        shiftStart: 9,
        shiftEnd: 18,
      },
      {
        id: "RES-REC-02",
        name: "Poolside Gym Cabana #1",
        category: "Recreation",
        capacity: 2,
        active: true,
        shiftStart: 9,
        shiftEnd: 18,
      },
      {
        id: "RES-ENT-01",
        name: "VIP KTV Lounge Sapphire",
        category: "Entertainment",
        capacity: 8,
        active: true,
        shiftStart: 11,
        shiftEnd: 18,
      },
      {
        id: "STF-TH-01",
        name: "Therapist: Maya Santos",
        category: "Therapist",
        capacity: 1,
        active: true,
        shiftStart: 9,
        shiftEnd: 17,
      },
      {
        id: "STF-TH-02",
        name: "Therapist: Liam Cruz",
        category: "Therapist",
        capacity: 1,
        active: true,
        shiftStart: 10,
        shiftEnd: 18,
      },
      {
        id: "STF-TH-03",
        name: "Therapist: Sofia Reyes",
        category: "Therapist",
        capacity: 1,
        active: true,
        shiftStart: 9,
        shiftEnd: 16,
      },
    ],
    bookings: [
      {
        id: "AMN-2026-101",
        date: today,
        guest: "Room 305 — Marcus Vance",
        reservationId: "RES-305",
        numericReservationId: null,
        billingMode: "inhouse",
        packageId: "signature_massage",
        serviceName: "Signature Hilot Massage",
        resourceId: "RES-SPA-02",
        therapistIds: ["STF-TH-01"],
        startHour: 10,
        durationHours: 1,
        bufferHours: 1,
        bufferMins: 30,
        price: 3200,
        status: "In Session",
        billed: false,
        billingRef: null,
        auditLog: [],
      },
      {
        id: "AMN-2026-102",
        date: today,
        guest: "Room 512 — Clara Lindqvist",
        reservationId: "RES-512",
        numericReservationId: null,
        billingMode: "inhouse",
        packageId: "tennis_court",
        serviceName: "Floodlit Tennis Court Rental",
        resourceId: "RES-REC-01",
        therapistIds: [],
        startHour: 9,
        durationHours: 1,
        bufferHours: 0,
        bufferMins: 15,
        price: 1200,
        status: "Completed",
        billed: true,
        billingRef: "FOL-8841",
        auditLog: [],
      },
      {
        id: "AMN-2026-103",
        date: today,
        guest: "Walk-In — Jericho Rosales",
        reservationId: "WALK-IN",
        numericReservationId: null,
        billingMode: "walkin",
        packageId: "couples_retreat",
        serviceName: "Couples Aromatherapy Retreat",
        resourceId: "RES-SPA-01",
        therapistIds: ["STF-TH-02", "STF-TH-03"],
        startHour: 14,
        durationHours: 1,
        bufferHours: 1,
        bufferMins: 30,
        price: 6800,
        status: "Reserved",
        billed: false,
        billingRef: null,
        auditLog: [],
      },
    ],
    folioPostings: [
      {
        folioId: "FOL-8841",
        sourceBookingId: "AMN-2026-102",
        targetAccount: "Room 512 — Clara Lindqvist (Guest Folio)",
        description: "Amenity Charge: Floodlit Tennis Court Rental",
        amount: 1200,
        settlementType: "Auto-Posted to Guest Folio",
        timestamp: `${today} 10:05`,
      },
    ],
  };
}

export function getAmenityStore(): AmenityMemoryStore {
  const today = getManilaBusinessDate();
  if (!globalForAmenity.__hosAmenityStore) {
    globalForAmenity.__hosAmenityStore = buildInitialStore(today);
  }
  return globalForAmenity.__hosAmenityStore;
}

export const FALLBACK_AMENITY_RESERVATIONS: AmenityReservationOption[] = [
  {
    id: "RES-408",
    numericReservationId: null,
    guestName: "Elena Rostova",
    room: "Room 408",
    status: "In-House",
  },
  {
    id: "RES-305",
    numericReservationId: null,
    guestName: "Marcus Vance",
    room: "Room 305",
    status: "In-House",
  },
  {
    id: "RES-512",
    numericReservationId: null,
    guestName: "Clara Lindqvist",
    room: "Room 512",
    status: "In-House",
  },
];

function extractNum(val: unknown): number | null {
  if (typeof val === "number") return val;
  if (typeof val === "string" && /^\d+$/.test(val)) return parseInt(val, 10);
  if (val && typeof val === "object" && "id" in val) {
    return extractNum((val as { id: unknown }).id);
  }
  return null;
}

function parseJsonArray<T>(val: unknown): T[] {
  if (Array.isArray(val)) return val as T[];
  if (typeof val === "string") {
    try {
      const parsed = JSON.parse(val);
      return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
      return [];
    }
  }
  return [];
}

export function mapDirectusAmenityRow(
  row: Record<string, unknown>,
  fallbackDate: string,
  idx = 0
): AmenityBooking {
  const rawDate = String(row.date || fallbackDate);
  const bufferMins = Number(row.buffer_mins ?? 15);
  return {
    id: String(row.booking_code || row.id || `AMN-LIVE-${idx + 1}`),
    date: rawDate.split("T")[0].split(" ")[0] || fallbackDate,
    guest: String(row.guest || "Guest"),
    reservationId: String(row.reservation_id || "WALK-IN"),
    numericReservationId: extractNum(row.reservation_id),
    billingMode: row.billing_mode === "walkin" ? "walkin" : "inhouse",
    packageId: String(row.package_id || ""),
    serviceName: String(row.package_name || row.service_name || "Amenity Session"),
    resourceId: String(row.resource_id || ""),
    therapistIds: parseJsonArray<string>(row.therapist_ids).map(String),
    startHour: Number(row.start_hour ?? 9),
    durationHours: Number(row.duration_hours ?? 1),
    bufferHours: Number(row.buffer_hours ?? (bufferMins > 0 ? 1 : 0)),
    bufferMins,
    price: Number(row.price ?? 0),
    status: (row.status as AmenityBooking["status"]) || "Reserved",
    billed: Boolean(row.billed),
    billingRef: row.billing_ref ? String(row.billing_ref) : null,
    auditLog: parseJsonArray<AmenityBooking["auditLog"][number]>(row.audit_log),
  };
}

export function toDirectusAmenityPayload(booking: AmenityBooking): Record<string, unknown> {
  return {
    booking_code: booking.id,
    date: booking.date,
    guest: booking.guest,
    reservation_id: booking.reservationId,
    billing_mode: booking.billingMode,
    package_id: booking.packageId,
    package_name: booking.serviceName,
    duration_hours: booking.durationHours,
    resource_id: booking.resourceId,
    therapist_ids: booking.therapistIds,
    start_hour: booking.startHour,
    status: booking.status,
    price: booking.price,
    billed: booking.billed ? 1 : 0,
    audit_log: booking.auditLog,
  };
}

export async function fetchDirectusAmenityBookings(
  fallbackDate: string
): Promise<{ ok: boolean; bookings: AmenityBooking[] }> {
  if (!API_BASE_URL) return { ok: false, bookings: [] };
  try {
    const res = await fetch(
      `${API_BASE_URL}/items/amenity_bookings_hos?limit=200&sort=-id`,
      {
        headers: getDirectusHeaders(),
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      }
    );
    if (!res.ok) return { ok: false, bookings: [] };
    const json = (await res.json()) as { data?: Record<string, unknown>[] };
    const rows = Array.isArray(json.data) ? json.data : [];
    return {
      ok: true,
      bookings: rows.map((row, idx) => mapDirectusAmenityRow(row, fallbackDate, idx)),
    };
  } catch {
    return { ok: false, bookings: [] };
  }
}

export async function findDirectusAmenityByCode(
  bookingCode: string,
  fallbackDate: string
): Promise<{ rowId: number | string; booking: AmenityBooking } | null> {
  if (!API_BASE_URL) return null;
  try {
    const res = await fetch(
      `${API_BASE_URL}/items/amenity_bookings_hos?filter[booking_code][_eq]=${encodeURIComponent(
        bookingCode
      )}&limit=1`,
      {
        headers: getDirectusHeaders(),
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      }
    );
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: Record<string, unknown>[] };
    const row = Array.isArray(json.data) ? json.data[0] : undefined;
    if (!row || row.id === undefined) return null;
    return {
      rowId: row.id as number | string,
      booking: mapDirectusAmenityRow(row, fallbackDate, 0),
    };
  } catch {
    return null;
  }
}
