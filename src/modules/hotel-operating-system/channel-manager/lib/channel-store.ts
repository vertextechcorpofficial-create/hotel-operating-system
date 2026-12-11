import { cookies } from "next/headers";
import { COOKIE_NAME, decodeJwtPayload } from "@/lib/auth-utils";
import { getDynamicRateForRoomName } from "@/modules/hotel-operating-system/rate-management/lib/rate-store";
import type {
  ChannelSyncLog,
  IngestedOtaReservation,
  OtaChannel,
  OverbookingAlert,
  RoomInventoryRow,
} from "../types";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL || process.env.API_BASE_URL || "";

export function getManilaBusinessDate(now: Date = new Date()): string {
  const manilaMs = now.getTime() + 8 * 60 * 60 * 1000 - 2 * 60 * 60 * 1000;
  return new Date(manilaMs).toISOString().split("T")[0];
}

export function getManilaTimeLabel(now: Date = new Date()): string {
  const manilaMs = now.getTime() + 8 * 60 * 60 * 1000;
  const iso = new Date(manilaMs).toISOString();
  const hh = Number(iso.slice(11, 13));
  const mm = iso.slice(14, 16);
  const ampm = hh >= 12 ? "PM" : "AM";
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${String(h12).padStart(2, "0")}:${mm} ${ampm}`;
}

export function addDaysIso(baseDate: string, days: number): string {
  const d = new Date(`${baseDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().split("T")[0];
}

export async function getAuthActor(fallbackRole = "Manager"): Promise<{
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

export interface ChannelMemoryStore {
  dates: string[];
  channels: OtaChannel[];
  roomInventory: RoomInventoryRow[];
  ingestedReservations: IngestedOtaReservation[];
  syncLogs: ChannelSyncLog[];
  overbookingAlert: OverbookingAlert | null;
  nextSyncNumber: number;
  nextResNumber: number;
}

const globalForChannels = globalThis as unknown as {
  __hosChannelManagerStore?: ChannelMemoryStore;
};

function buildInitialStore(today: string): ChannelMemoryStore {
  const d1 = addDaysIso(today, 1);
  const d2 = addDaysIso(today, 2);
  const d3 = addDaysIso(today, 3);
  const d4 = addDaysIso(today, 4);
  const d5 = addDaysIso(today, 5);
  const dates = [d1, d2, d3, d4, d5];

  return {
    dates,
    channels: [
      {
        id: "OTA-BKG",
        name: "Booking.com",
        status: "Active",
        commissionPct: 15,
        apiKeyValid: true,
        webhookSecret: "whsec_bkg_live_9821a",
        icalUrl: "https://ical.booking.com/v1/export/vtc-hos.ics",
        lastSync: "2 mins ago",
      },
      {
        id: "OTA-AGD",
        name: "Agoda",
        status: "Active",
        commissionPct: 18,
        apiKeyValid: true,
        webhookSecret: "whsec_agd_live_4410b",
        icalUrl: "https://ycs.agoda.com/ical/vtc-hos.ics",
        lastSync: "4 mins ago",
      },
      {
        id: "OTA-EXP",
        name: "Expedia",
        status: "Paused",
        commissionPct: 17,
        apiKeyValid: true,
        webhookSecret: "whsec_exp_live_7732c",
        icalUrl: "https://expediapartnercentral.com/ical/vtc.ics",
        lastSync: "35 mins ago",
      },
      {
        id: "OTA-ABB",
        name: "Airbnb",
        status: "Active",
        commissionPct: 14,
        apiKeyValid: true,
        webhookSecret: "whsec_abb_live_5590d",
        icalUrl: "https://www.airbnb.com/calendar/ical/99182.ics",
        lastSync: "1 min ago",
      },
    ],
    roomInventory: [
      {
        roomType: "Deluxe King",
        physicalRooms: 20,
        outOfOrder: 1,
        parityRate: 5200,
        dates: {
          [d1]: { confirmed: 9, groupHolds: 6, cap: 8, stopSell: false },
          [d2]: { confirmed: 10, groupHolds: 6, cap: 8, stopSell: false },
          [d3]: { confirmed: 7, groupHolds: 6, cap: 10, stopSell: false },
          [d4]: { confirmed: 5, groupHolds: 0, cap: 12, stopSell: false },
          [d5]: { confirmed: 4, groupHolds: 0, cap: 12, stopSell: false },
        },
      },
      {
        roomType: "Twin Executive",
        physicalRooms: 15,
        outOfOrder: 0,
        parityRate: 4800,
        dates: {
          [d1]: { confirmed: 8, groupHolds: 4, cap: 5, stopSell: false },
          [d2]: { confirmed: 9, groupHolds: 4, cap: 5, stopSell: false },
          [d3]: { confirmed: 6, groupHolds: 4, cap: 6, stopSell: false },
          [d4]: { confirmed: 4, groupHolds: 0, cap: 8, stopSell: false },
          [d5]: { confirmed: 3, groupHolds: 0, cap: 8, stopSell: false },
        },
      },
      {
        roomType: "Ocean Suite",
        physicalRooms: 6,
        outOfOrder: 0,
        parityRate: 8500,
        dates: {
          [d1]: { confirmed: 4, groupHolds: 1, cap: 2, stopSell: false },
          [d2]: { confirmed: 5, groupHolds: 0, cap: 2, stopSell: true },
          [d3]: { confirmed: 2, groupHolds: 0, cap: 4, stopSell: false },
          [d4]: { confirmed: 2, groupHolds: 0, cap: 4, stopSell: false },
          [d5]: { confirmed: 1, groupHolds: 0, cap: 4, stopSell: false },
        },
      },
    ],
    ingestedReservations: [
      {
        resId: "RES-8812",
        externalId: "BKG-994821",
        channelId: "OTA-BKG",
        channelName: "Booking.com",
        guestName: "Hannah Abbott",
        roomType: "Deluxe King",
        date: d1,
        grossAmount: 5200,
        commissionPct: 15,
        commissionAmount: 780,
        status: "Confirmed",
      },
      {
        resId: "RES-8813",
        externalId: "AGD-772104",
        channelId: "OTA-AGD",
        channelName: "Agoda",
        guestName: "Marco Polo",
        roomType: "Twin Executive",
        date: d1,
        grossAmount: 4800,
        commissionPct: 18,
        commissionAmount: 864,
        status: "Confirmed",
      },
      {
        resId: "RES-8814",
        externalId: "ABB-331902",
        channelId: "OTA-ABB",
        channelName: "Airbnb",
        guestName: "Chloe Morales",
        roomType: "Ocean Suite",
        date: d3,
        grossAmount: 8500,
        commissionPct: 14,
        commissionAmount: 1190,
        status: "Confirmed",
      },
    ],
    syncLogs: [
      {
        logId: "SYNC-504",
        channelName: "Booking.com",
        direction: "Outbound Push",
        action: "Availability & Rate Parity Sync (5-Day Horizon)",
        status: "Synced",
        actor: "System Scheduler",
        timestamp: "10:20 AM",
        attempts: 1,
      },
      {
        logId: "SYNC-503",
        channelName: "Agoda",
        direction: "Inbound Webhook",
        action: "Ingested Reservation AGD-772104 → RES-8813",
        status: "Synced",
        actor: "Webhook Endpoint",
        timestamp: "10:14 AM",
        attempts: 1,
      },
      {
        logId: "SYNC-502",
        channelName: "Expedia",
        direction: "Outbound Push",
        action: "Inventory Delta Push (Channel Paused)",
        status: "Failed",
        actor: "System Scheduler",
        timestamp: "09:45 AM",
        attempts: 2,
      },
      {
        logId: "SYNC-501",
        channelName: "Airbnb",
        direction: "iCal Feed Poll",
        action: "Synced iCal Reservations & Blocked Dates",
        status: "Synced",
        actor: "iCal Worker",
        timestamp: "09:30 AM",
        attempts: 1,
      },
    ],
    overbookingAlert: null,
    nextSyncNumber: 505,
    nextResNumber: 8815,
  };
}

export function getChannelStore(): ChannelMemoryStore {
  const today = getManilaBusinessDate();
  if (!globalForChannels.__hosChannelManagerStore) {
    globalForChannels.__hosChannelManagerStore = buildInitialStore(today);
  }
  return globalForChannels.__hosChannelManagerStore;
}

export function appendSyncLog(
  store: ChannelMemoryStore,
  entry: Omit<ChannelSyncLog, "logId" | "timestamp">
): ChannelSyncLog {
  const log: ChannelSyncLog = {
    logId: `SYNC-${store.nextSyncNumber++}`,
    timestamp: getManilaTimeLabel(),
    ...entry,
  };
  store.syncLogs.unshift(log);
  return log;
}

export function mapDirectusChannelRow(
  row: Record<string, unknown>,
  idx = 0
): OtaChannel {
  return {
    id: String(row.channel_code || row.id || `OTA-LIVE-${idx + 1}`),
    name: String(row.name || "OTA Channel"),
    status: (row.status as OtaChannel["status"]) || "Active",
    commissionPct: Number(row.commission_pct ?? 15),
    apiKeyValid: row.api_key_valid === undefined ? true : Boolean(row.api_key_valid),
    webhookSecret: String(row.webhook_secret || ""),
    icalUrl: String(row.ical_url || ""),
    lastSync: String(row.last_sync || "Just now"),
  };
}

export function toDirectusChannelPayload(
  ch: OtaChannel
): Record<string, unknown> {
  return {
    channel_code: ch.id,
    name: ch.name,
    status: ch.status,
    commission_pct: ch.commissionPct,
    api_key_valid: ch.apiKeyValid ? 1 : 0,
    webhook_secret: ch.webhookSecret,
    ical_url: ch.icalUrl,
    last_sync: ch.lastSync,
  };
}

export async function fetchDirectusChannels(): Promise<{
  ok: boolean;
  channels: OtaChannel[];
  rowIdsByCode: Map<string, number | string>;
}> {
  const rowIdsByCode = new Map<string, number | string>();
  if (!API_BASE_URL) return { ok: false, channels: [], rowIdsByCode };
  try {
    const res = await fetch(
      `${API_BASE_URL}/items/ota_channels_hos?limit=100&sort=id`,
      {
        headers: getDirectusHeaders(),
        cache: "no-store",
        signal: AbortSignal.timeout(4000),
      }
    );
    if (!res.ok) return { ok: false, channels: [], rowIdsByCode };
    const json = (await res.json()) as { data?: Record<string, unknown>[] };
    const rows = Array.isArray(json.data) ? json.data : [];
    const channels = rows.map((row, idx) => {
      const mapped = mapDirectusChannelRow(row, idx);
      if (row.id !== undefined) {
        rowIdsByCode.set(mapped.id, row.id as number | string);
      }
      return mapped;
    });
    return { ok: true, channels, rowIdsByCode };
  } catch {
    return { ok: false, channels: [], rowIdsByCode };
  }
}

export async function syncDirectusChannel(
  rowId: number | string,
  ch: OtaChannel
): Promise<boolean> {
  if (!API_BASE_URL) return false;
  try {
    const res = await fetch(
      `${API_BASE_URL}/items/ota_channels_hos/${encodeURIComponent(String(rowId))}`,
      {
        method: "PATCH",
        headers: getDirectusHeaders(),
        body: JSON.stringify(toDirectusChannelPayload(ch)),
        signal: AbortSignal.timeout(4000),
      }
    );
    return res.ok;
  } catch {
    return false;
  }
}

export async function createDirectusChannel(
  ch: OtaChannel
): Promise<{ ok: boolean; error?: string }> {
  if (!API_BASE_URL) return { ok: false, error: "API_BASE_URL not configured." };
  try {
    const res = await fetch(`${API_BASE_URL}/items/ota_channels_hos`, {
      method: "POST",
      headers: getDirectusHeaders(),
      body: JSON.stringify(toDirectusChannelPayload(ch)),
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      return { ok: false, error: `Directus save failed (${res.status}): ${errText || res.statusText}` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Directus error" };
  }
}

export function mapDirectusSyncLogRow(
  row: Record<string, unknown>,
  idx = 0
): ChannelSyncLog {
  return {
    logId: String(row.log_code || row.id || `SYNC-LIVE-${idx + 1}`),
    channelName: String(row.channel_name || "All Active OTAs"),
    direction: String(row.direction || "Outbound Push"),
    action: String(row.action || ""),
    status: (row.status as ChannelSyncLog["status"]) || "Synced",
    actor: String(row.actor || "System"),
    timestamp: String(row.timestamp_label || row.created_at || ""),
    attempts: Number(row.attempts ?? 1),
  };
}

export function toDirectusSyncLogPayload(
  log: ChannelSyncLog
): Record<string, unknown> {
  return {
    log_code: log.logId,
    channel_name: log.channelName,
    direction: log.direction,
    action: log.action,
    status: log.status,
    actor: log.actor,
    timestamp_label: log.timestamp,
    attempts: log.attempts,
  };
}

export async function fetchDirectusSyncLogs(): Promise<{
  ok: boolean;
  syncLogs: ChannelSyncLog[];
  rowIdsByCode: Map<string, number | string>;
}> {
  const rowIdsByCode = new Map<string, number | string>();
  if (!API_BASE_URL) return { ok: false, syncLogs: [], rowIdsByCode };
  try {
    const res = await fetch(
      `${API_BASE_URL}/items/channel_sync_logs_hos?limit=200&sort=-id`,
      {
        headers: getDirectusHeaders(),
        cache: "no-store",
        signal: AbortSignal.timeout(4000),
      }
    );
    if (!res.ok) return { ok: false, syncLogs: [], rowIdsByCode };
    const json = (await res.json()) as { data?: Record<string, unknown>[] };
    const rows = Array.isArray(json.data) ? json.data : [];
    const syncLogs = rows.map((row, idx) => {
      const mapped = mapDirectusSyncLogRow(row, idx);
      if (row.id !== undefined) {
        rowIdsByCode.set(mapped.logId, row.id as number | string);
      }
      return mapped;
    });
    return { ok: true, syncLogs, rowIdsByCode };
  } catch {
    return { ok: false, syncLogs: [], rowIdsByCode };
  }
}

export async function syncDirectusSyncLog(
  rowId: number | string,
  log: ChannelSyncLog
): Promise<boolean> {
  if (!API_BASE_URL) return false;
  try {
    const res = await fetch(
      `${API_BASE_URL}/items/channel_sync_logs_hos/${encodeURIComponent(String(rowId))}`,
      {
        method: "PATCH",
        headers: getDirectusHeaders(),
        body: JSON.stringify(toDirectusSyncLogPayload(log)),
        signal: AbortSignal.timeout(4000),
      }
    );
    return res.ok;
  } catch {
    return false;
  }
}

export async function appendAndPersistSyncLog(
  store: ChannelMemoryStore,
  entry: Omit<ChannelSyncLog, "logId" | "timestamp">,
  persistToDirectus: boolean,
  existingCount?: number
): Promise<ChannelSyncLog> {
  const baseNum =
    existingCount !== undefined
      ? Math.max(store.nextSyncNumber, 501 + existingCount)
      : store.nextSyncNumber++;
  if (existingCount !== undefined) {
    store.nextSyncNumber = baseNum + 1;
  }
  const log: ChannelSyncLog = {
    logId: `SYNC-${baseNum}`,
    timestamp: getManilaTimeLabel(),
    ...entry,
  };
  store.syncLogs.unshift(log);

  if (persistToDirectus && API_BASE_URL) {
    try {
      await fetch(`${API_BASE_URL}/items/channel_sync_logs_hos`, {
        method: "POST",
        headers: getDirectusHeaders(),
        body: JSON.stringify(toDirectusSyncLogPayload(log)),
        signal: AbortSignal.timeout(4000),
      });
    } catch {
      // Keep in-memory log if Directus write fails
    }
  }
  return log;
}

export async function fetchDirectusLiveInventory(
  dates: string[],
  existingRows: RoomInventoryRow[],
  ingestedReservations: IngestedOtaReservation[] = []
): Promise<RoomInventoryRow[] | null> {
  if (!API_BASE_URL || dates.length === 0) return null;
  const headers = getDirectusHeaders();
  try {
    const [typesRes, roomsRes, itemsRes, groupsRes] = await Promise.all([
      fetch(`${API_BASE_URL}/items/room_types_hos?fields=id,name,price&limit=50`, {
        headers,
        cache: "no-store",
        signal: AbortSignal.timeout(4000),
      }),
      fetch(
        `${API_BASE_URL}/items/rooms_hos?fields=id,type_id,operational_status_id&limit=-1`,
        { headers, cache: "no-store", signal: AbortSignal.timeout(4000) }
      ),
      fetch(
        `${API_BASE_URL}/items/reservation_items_hos?filter[night_date][_in]=${encodeURIComponent(
          dates.join(",")
        )}&fields=night_date,room_id.type_id&limit=-1`,
        { headers, cache: "no-store", signal: AbortSignal.timeout(4000) }
      ),
      fetch(
        `${API_BASE_URL}/items/group_blocks_hos?filter[status][_eq]=Definite%20%2F%20Confirmed&fields=arrival_date,departure_date,allotted_rooms,room_type_mix&limit=100`,
        { headers, cache: "no-store", signal: AbortSignal.timeout(4000) }
      ),
    ]);

    if (!typesRes.ok || !roomsRes.ok) return null;

    const typesJson = (await typesRes.json()) as {
      data?: Array<{ id: number; name?: string; price?: string | number }>;
    };
    const roomsJson = (await roomsRes.json()) as {
      data?: Array<{
        id: number;
        type_id?: number | { id?: number } | null;
        operational_status_id?: number | { id?: number } | null;
      }>;
    };
    const itemsJson = itemsRes.ok
      ? ((await itemsRes.json()) as {
          data?: Array<{
            night_date?: string;
            room_id?: { type_id?: number | { id?: number } | null } | null;
          }>;
        })
      : { data: [] };
    const groupsJson = groupsRes.ok
      ? ((await groupsRes.json()) as {
          data?: Array<{
            arrival_date?: string;
            departure_date?: string;
            allotted_rooms?: number;
            room_type_mix?: string;
          }>;
        })
      : { data: [] };

    const extractId = (val: number | { id?: number } | null | undefined): number | null => {
      if (typeof val === "number") return val;
      if (val && typeof val === "object" && typeof val.id === "number") return val.id;
      return null;
    };

    const existingMap = new Map(existingRows.map((r) => [r.roomType, r]));
    const rows: RoomInventoryRow[] = [];

    for (const rt of typesJson.data || []) {
      const typeName = (rt.name || "").trim();
      if (!typeName) continue;

      const roomsOfType = (roomsJson.data || []).filter(
        (rm) => extractId(rm.type_id) === rt.id
      );
      const physicalRooms = roomsOfType.length;
      if (physicalRooms === 0) continue;

      const outOfOrder = roomsOfType.filter((rm) => {
        const opId = extractId(rm.operational_status_id);
        return opId !== null && opId !== 1 && opId !== 2;
      }).length;

      const prevRow = existingMap.get(typeName);
      const dateCells: RoomInventoryRow["dates"] = {};

      for (const d of dates) {
        const directusConfirmed = (itemsJson.data || []).filter(
          (it) =>
            it.night_date === d &&
            extractId(it.room_id?.type_id) === rt.id
        ).length;
        const otaConfirmed = ingestedReservations.filter(
          (res) =>
            res.status === "Confirmed" &&
            res.roomType === typeName &&
            res.date === d
        ).length;
        const confirmed = directusConfirmed + otaConfirmed;
        const groupHolds = (groupsJson.data || []).reduce((sum, gb) => {
          if (!gb.arrival_date || !gb.departure_date) return sum;
          if (d < gb.arrival_date || d >= gb.departure_date) return sum;
          const mix = (gb.room_type_mix || "").toLowerCase();
          if (mix && !mix.includes(typeName.toLowerCase())) return sum;
          return sum + (Number(gb.allotted_rooms) || 0);
        }, 0);
        const prevCell = prevRow?.dates[d];
        const effectiveHolds = groupHolds > 0 ? groupHolds : prevCell?.groupHolds ?? 0;
        const maxAlloc = Math.max(0, physicalRooms - outOfOrder - confirmed - effectiveHolds);
        dateCells[d] = {
          confirmed,
          groupHolds: effectiveHolds,
          cap: prevCell ? Math.min(prevCell.cap, Math.max(0, physicalRooms - outOfOrder)) : maxAlloc,
          stopSell: prevCell?.stopSell ?? false,
        };
      }

      const dynamicQuote = await getDynamicRateForRoomName(
        typeName,
        dates[0] || getManilaBusinessDate()
      ).catch(() => null);

      rows.push({
        roomType: typeName,
        physicalRooms,
        outOfOrder,
        parityRate: dynamicQuote?.finalRate || Number(rt.price) || 4500,
        dates: dateCells,
      });
    }

    return rows.length > 0 ? rows : null;
  } catch {
    return null;
  }
}
