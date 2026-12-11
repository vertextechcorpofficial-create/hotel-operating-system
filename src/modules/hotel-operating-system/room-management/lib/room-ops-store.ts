import { cookies } from "next/headers";
import type {
  RfidCardRecord,
  RoomOpsAuditEntry,
  RoomOpsRecord,
  RoomOpsWorkspace,
  RoomPowerStatus,
} from "../types";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL || process.env.API_BASE_URL || "";
const COOKIE_NAME = "vos_access_token";

export interface AuthActor {
  authenticated: boolean;
  actorName: string;
  token: string;
}

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const parts = token.split(".");
    if (parts.length < 2) return null;
    const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
    return JSON.parse(Buffer.from(padded, "base64").toString("utf8"));
  } catch {
    return null;
  }
}

function extractId(val: unknown): number | null {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string" && /^\d+$/.test(val)) return parseInt(val, 10);
  if (val && typeof val === "object" && "id" in val) {
    return extractId((val as { id: unknown }).id);
  }
  return null;
}

export async function getAuthActor(): Promise<AuthActor> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value || "";
  if (!token) return { authenticated: false, actorName: "Staff", token: "" };
  const payload = decodeJwtPayload(token);
  if (!payload) return { authenticated: false, actorName: "Staff", token: "" };
  if (typeof payload.exp === "number" && payload.exp * 1000 <= Date.now()) {
    return { authenticated: false, actorName: "Staff", token: "" };
  }
  const first =
    (typeof payload?.Firstname === "string" && payload.Firstname) ||
    (typeof payload?.first_name === "string" && payload.first_name) ||
    "";
  const last =
    (typeof payload?.LastName === "string" && payload.LastName) ||
    (typeof payload?.last_name === "string" && payload.last_name) ||
    "";
  const actorName =
    [first, last].filter(Boolean).join(" ").trim() ||
    (typeof payload?.name === "string" && payload.name) ||
    "Operations Staff";
  return { authenticated: true, actorName, token };
}

export function getDirectusHeaders(userToken?: string): Record<string, string> {
  const token = process.env.DIRECTUS_STATIC_TOKEN || userToken || "";
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

interface RoomOpsFallbackStore {
  rooms: RoomOpsRecord[];
  cards: RfidCardRecord[];
  logs: RoomOpsAuditEntry[];
  roomOverrides: Record<number, Partial<RoomOpsRecord>>;
  cardNextSeq: number;
}

declare global {
  var __hosRoomOpsStore: RoomOpsFallbackStore | undefined;
}

function buildSeedRooms(): RoomOpsRecord[] {
  const now = Date.now();
  return [2, 3, 4].flatMap((floor) =>
    Array.from({ length: 6 }, (_, i) => {
      const id = floor * 100 + i + 1;
      const isOccupied = i === 0 || i === 3;
      const isDirty = i === 2;
      const isOoo = i === 5;
      return {
        id,
        roomNumber: String(id),
        floor,
        roomType: ["Deluxe King", "Deluxe Twin", "Executive King"][i % 3],
        operationalStatusId: isOoo ? 5 : isOccupied ? 2 : 1,
        housekeepingStatusId: isDirty ? 2 : 1,
        cleanStatus: isDirty ? "Dirty" : "Clean",
        isOoo,
        oooReason: isOoo ? "HVAC inspection" : null,
        oooUntil: isOoo
          ? new Date(now + 86_400_000).toISOString().split("T")[0]
          : null,
        powerStatus: i === 0 ? "POWER_ON" : "POWER_OFF",
        online: true,
        keyGeneration: 1,
        insertedCardId: null,
        cutoffAt: null,
        lastPowerEventAt: now - 1_800_000,
        stay: isOccupied
          ? {
              guestName: i === 3 ? "Sam Cruz" : "Alex Reyes",
              reservationId: `RES-${id}`,
              checkOutAt: now + 86_400_000,
            }
          : null,
      };
    })
  );
}

export function getRoomOpsStore(): RoomOpsFallbackStore {
  if (!globalThis.__hosRoomOpsStore) {
    const rooms = buildSeedRooms();
    const now = Date.now();
    const cards: RfidCardRecord[] = rooms
      .filter((r) => r.stay)
      .map((r) => ({
        id: `RF-${r.roomNumber}`,
        roomId: r.id,
        roomNumber: r.roomNumber,
        reservationId: r.stay!.reservationId,
        cardType: "Guest",
        keyGeneration: 1,
        validUntil: r.stay!.checkOutAt,
        status: "active",
        issuedAt: now - 3_600_000,
      }));
    globalThis.__hosRoomOpsStore = {
      rooms,
      cards,
      logs: [],
      roomOverrides: {},
      cardNextSeq: 1,
    };
  }
  if (!globalThis.__hosRoomOpsStore.roomOverrides) {
    globalThis.__hosRoomOpsStore.roomOverrides = {};
  }
  return globalThis.__hosRoomOpsStore;
}

export function sweepExpiredPowerCutoffs(): void {
  const store = getRoomOpsStore();
  const now = Date.now();
  for (const r of store.rooms) {
    if (r.cutoffAt && r.cutoffAt <= now) {
      r.cutoffAt = null;
      r.insertedCardId = null;
      r.powerStatus = r.online ? "POWER_OFF" : "DEVICE_OFFLINE";
      r.lastPowerEventAt = now;
      store.roomOverrides[r.id] = {
        ...store.roomOverrides[r.id],
        cutoffAt: null,
        insertedCardId: null,
        powerStatus: r.powerStatus,
        lastPowerEventAt: now,
      };
      pushRoomOpsAudit(
        r,
        "POWER_OFF",
        "Grace-period power countdown completed",
        "Controller"
      );
    }
  }
}

export function pushRoomOpsAudit(
  room: Pick<RoomOpsRecord, "id" | "roomNumber">,
  event: string,
  details: string,
  actor: string
): void {
  const store = getRoomOpsStore();
  store.logs.unshift({
    id: `LOG-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    time: Date.now(),
    roomId: room.id,
    roomNumber: room.roomNumber,
    event,
    details,
    actor,
  });
  if (store.logs.length > 150) {
    store.logs = store.logs.slice(0, 150);
  }
}

interface RawDirectusRoom {
  id: number;
  room_number?: string | null;
  floor_number?: number | null;
  type_id?: number | { id: number } | null;
  operational_status_id?: number | { id: number } | null;
  housekeeping_status_id?: number | { id: number } | null;
  is_ooo?: boolean | number | null;
  ooo_reason?: string | null;
  ooo_until?: string | null;
  key_generation?: number | null;
  power_status?: string | null;
}

interface RawRoomType {
  id: number;
  name?: string | null;
}

interface RawReservation {
  id: number;
  guest_id?:
    | number
    | { id: number; first_name?: string; last_name?: string }
    | null;
  status?: string | null;
  check_out?: string | null;
}

interface RawResItem {
  id: number;
  reservation_id?: number | { id: number } | null;
  room_id?: number | { id: number } | null;
}

interface RawGuest {
  id: number;
  first_name?: string | null;
  last_name?: string | null;
}

async function fetchCollection<T>(
  collection: string,
  query = "?limit=100",
  userToken?: string
): Promise<{ ok: boolean; data: T[] }> {
  if (!API_BASE_URL) return { ok: false, data: [] };
  try {
    const res = await fetch(`${API_BASE_URL}/items/${collection}${query}`, {
      headers: getDirectusHeaders(userToken),
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return { ok: false, data: [] };
    const json = (await res.json()) as { data?: T[] };
    return { ok: true, data: Array.isArray(json.data) ? json.data : [] };
  } catch {
    return { ok: false, data: [] };
  }
}

export async function getRoomOpsWorkspace(
  userToken?: string
): Promise<RoomOpsWorkspace> {
  sweepExpiredPowerCutoffs();
  const store = getRoomOpsStore();

  const [roomsRes, typesRes, reservationsRes, itemsRes, guestsRes, devProbe] =
    await Promise.all([
      fetchCollection<RawDirectusRoom>("rooms_hos", "?limit=100", userToken),
      fetchCollection<RawRoomType>("room_types_hos", "?limit=50", userToken),
      fetchCollection<RawReservation>(
        "reservations_hos",
        "?sort=-id&limit=-1",
        userToken
      ),
      fetchCollection<RawResItem>(
        "reservation_items_hos",
        "?sort=-id&limit=-1",
        userToken
      ),
      fetchCollection<RawGuest>("guests_hos", "?limit=-1", userToken),
      fetchCollection<{ id: number }>(
        "room_power_devices_hos",
        "?limit=1",
        userToken
      ),
    ]);

  let mergedRooms: RoomOpsRecord[] = store.rooms;

  if (roomsRes.ok && roomsRes.data.length > 0) {
    const typeMap = new Map<number, string>();
    for (const rt of typesRes.data) {
      if (rt.name) typeMap.set(rt.id, rt.name);
    }

    const guestMap = new Map<number, string>();
    for (const g of guestsRes.data) {
      const name = [g.first_name, g.last_name].filter(Boolean).join(" ").trim();
      if (name) guestMap.set(g.id, name);
    }

    const activeResByRoomId = new Map<
      number,
      { guestName: string; reservationId: string; numericId: number; checkOutAt: number }
    >();
    const resMap = new Map<number, RawReservation>();
    for (const r of reservationsRes.data) {
      resMap.set(r.id, r);
    }

    for (const item of itemsRes.data) {
      const rmId = extractId(item.room_id);
      const rId = extractId(item.reservation_id);
      if (!rmId || !rId || activeResByRoomId.has(rmId)) continue;
      const r = resMap.get(rId);
      const st = (r?.status || "").toLowerCase().replace(/-/g, " ");
      if (st.includes("checked in") || st === "in house") {
        const gId = extractId(r?.guest_id);
        const gObj =
          r?.guest_id && typeof r.guest_id === "object"
            ? [r.guest_id.first_name, r.guest_id.last_name]
                .filter(Boolean)
                .join(" ")
                .trim()
            : "";
        const guestName =
          gObj || (gId ? guestMap.get(gId) : "") || `Guest #${rId}`;
        const coMs = r?.check_out
          ? new Date(r.check_out).getTime() || Date.now() + 86_400_000
          : Date.now() + 86_400_000;
        activeResByRoomId.set(rmId, {
          guestName,
          reservationId: `RES-${rId}`,
          numericId: rId,
          checkOutAt: coMs,
        });
      }
    }

    mergedRooms = roomsRes.data.map((r) => {
      const tId = extractId(r.type_id);
      const opId = extractId(r.operational_status_id) ?? 1;
      const hkId = extractId(r.housekeeping_status_id) ?? 1;
      const stayInfo = activeResByRoomId.get(r.id);
      const base: RoomOpsRecord = {
        id: r.id,
        roomNumber: r.room_number || String(r.id),
        floor:
          r.floor_number ??
          (parseInt((r.room_number || "100").slice(0, 1), 10) || 1),
        roomType: (tId && typeMap.get(tId)) || "Standard Room",
        operationalStatusId: opId,
        housekeepingStatusId: hkId,
        cleanStatus: hkId === 1 ? "Clean" : "Dirty",
        isOoo: Boolean(r.is_ooo) || opId === 5,
        oooReason: r.ooo_reason || (opId === 5 ? "Maintenance Hold" : null),
        oooUntil: r.ooo_until || null,
        powerStatus: (r.power_status as RoomPowerStatus) || "POWER_OFF",
        online: true,
        keyGeneration: r.key_generation ?? 1,
        insertedCardId: null,
        cutoffAt: null,
        lastPowerEventAt: null,
        stay: stayInfo
          ? {
              guestName: stayInfo.guestName,
              reservationId: stayInfo.reservationId,
              numericReservationId: stayInfo.numericId,
              checkOutAt: stayInfo.checkOutAt,
            }
          : opId === 2
          ? {
              guestName: "In-House Guest",
              reservationId: `ROOM-${r.room_number || r.id}`,
              numericReservationId: null,
              checkOutAt: Date.now() + 86_400_000,
            }
          : null,
      };
      const ov = store.roomOverrides[r.id];
      const merged = ov ? { ...base, ...ov } : base;
      if (merged.operationalStatusId === 2 && !merged.isOoo && !merged.stay) {
        merged.stay = {
          guestName: "In-House Guest",
          reservationId: `ROOM-${merged.roomNumber}`,
          numericReservationId: null,
          checkOutAt: Date.now() + 86_400_000,
        };
      }
      return merged;
    });

    // Drop stale seed-only cards so every card maps to a live Directus room
    const liveRoomIds = new Set(mergedRooms.map((rm) => rm.id));
    store.cards = store.cards.filter((c) => liveRoomIds.has(c.roomId));

    // Ensure every occupied live room has at least one active card in fallback store
    for (const rm of mergedRooms) {
      if (
        rm.stay &&
        !store.cards.some(
          (c) => c.roomId === rm.id && c.reservationId === rm.stay!.reservationId
        )
      ) {
        store.cards.push({
          id: `RF-${rm.roomNumber}`,
          roomId: rm.id,
          roomNumber: rm.roomNumber,
          reservationId: rm.stay.reservationId,
          cardType: "Guest",
          keyGeneration: rm.keyGeneration,
          validUntil: rm.stay.checkOutAt,
          status: "active",
          issuedAt: Date.now() - 3_600_000,
        });
      }
    }

    store.rooms = mergedRooms;
  }

  return {
    rooms: mergedRooms,
    cards: store.cards,
    logs: store.logs,
    meta: {
      syncedAt: Date.now(),
      directusRoomsMode: roomsRes.ok ? "live" : "fallback",
      directusHardwareMode: devProbe.ok ? "live" : "fallback",
    },
  };
}

export async function syncDirectusRoomPatch(
  roomId: number,
  payload: Record<string, unknown>,
  userToken?: string
): Promise<void> {
  if (!API_BASE_URL) return;
  try {
    await fetch(`${API_BASE_URL}/items/rooms_hos/${roomId}`, {
      method: "PATCH",
      headers: getDirectusHeaders(userToken),
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(4000),
    });
  } catch {
    // Non-blocking fallback
  }
}
