import { cookies } from "next/headers";
import type {
  LockedReservationQuote,
  PromoCode,
  PromoDiscountType,
  RateAdjustmentType,
  RateAuditEntry,
  RateRule,
  RateRuleCategory,
  RateWorkspaceState,
  RoomTypeRate,
  RuleLifecycleStatus,
} from "../types";
import { computeNightlyRate, formatPeso } from "./rate-engine";

export const API_BASE_URL = (process.env.NEXT_PUBLIC_API_BASE_URL || "").replace(
  /\/+$/,
  ""
);
const COOKIE_NAME = "vos_access_token";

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

export async function getAuthActor(): Promise<{
  authenticated: boolean;
  actor: string;
}> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) return { authenticated: false, actor: "" };

  const payload = decodeJwtPayload(token);
  if (!payload) return { authenticated: false, actor: "" };

  const exp = typeof payload.exp === "number" ? payload.exp : 0;
  if (exp > 0 && exp * 1000 <= Date.now()) {
    return { authenticated: false, actor: "" };
  }

  const name =
    [payload.first_name, payload.last_name].filter(Boolean).join(" ") ||
    (typeof payload.email === "string" ? payload.email : "") ||
    "Revenue Manager";
  return { authenticated: true, actor: name };
}

export function getDirectusHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  const token = process.env.DIRECTUS_STATIC_TOKEN;
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

export function getManilaDateTime(): string {
  return new Date()
    .toLocaleString("sv-SE", {
      timeZone: "Asia/Manila",
      hour12: false,
    })
    .slice(0, 16);
}

const INITIAL_ROOM_TYPES: RoomTypeRate[] = [
  { code: "STD-Q", name: "Standard Queen", basePrice: 3200 },
  { code: "DLX-K", name: "Deluxe King", basePrice: 4800 },
  { code: "EXC-S", name: "Executive Suite", basePrice: 7500 },
  { code: "FAM-S", name: "Bayfront Family Suite", basePrice: 9200 },
];

const INITIAL_RATE_RULES: RateRule[] = [
  {
    id: "RR-101",
    name: "Christmas & New Year Peak",
    category: "Holiday Override",
    priority: 1,
    adjType: "multiplier",
    adjValue: 1.45,
    roomTypes: ["STD-Q", "DLX-K", "EXC-S", "FAM-S"],
    startDate: "2026-12-23",
    endDate: "2027-01-02",
    daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
    status: "Active",
  },
  {
    id: "RR-102",
    name: "December High Season",
    category: "Seasonal Rule",
    priority: 2,
    adjType: "multiplier",
    adjValue: 1.2,
    roomTypes: ["STD-Q", "DLX-K", "EXC-S", "FAM-S"],
    startDate: "2026-12-10",
    endDate: "2026-12-31",
    daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
    status: "Active",
  },
  {
    id: "RR-103",
    name: "Weekend Surge Fri–Sun",
    category: "Weekend Rule",
    priority: 3,
    adjType: "multiplier",
    adjValue: 1.15,
    roomTypes: ["STD-Q", "DLX-K", "EXC-S", "FAM-S"],
    startDate: "2026-12-01",
    endDate: "2027-01-31",
    daysOfWeek: [0, 5, 6],
    status: "Active",
  },
  {
    id: "RR-104",
    name: "Sinulog / Q1 Early Surge",
    category: "Seasonal Rule",
    priority: 2,
    adjType: "multiplier",
    adjValue: 1.3,
    roomTypes: ["STD-Q", "DLX-K", "EXC-S", "FAM-S"],
    startDate: "2027-01-12",
    endDate: "2027-01-20",
    daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
    status: "Scheduled",
  },
  {
    id: "RR-105",
    name: "Midweek Rainy Saver",
    category: "Seasonal Rule",
    priority: 2,
    adjType: "multiplier",
    adjValue: 0.85,
    roomTypes: ["STD-Q", "DLX-K"],
    startDate: "2027-02-01",
    endDate: "2027-02-28",
    daysOfWeek: [1, 2, 3, 4],
    status: "Draft",
  },
];

const INITIAL_PROMOS: PromoCode[] = [
  {
    id: "PC-201",
    code: "BAYFRONT15",
    description: "15% off Deluxe & Suite stays (min 2 nights)",
    discType: "percent",
    discValue: 15,
    validFrom: "2026-12-01",
    validUntil: "2026-12-31",
    roomTypes: ["DLX-K", "EXC-S", "FAM-S"],
    minNights: 2,
    minSpend: 0,
    usedCount: 14,
    totalCap: 100,
    status: "Active",
  },
  {
    id: "PC-202",
    code: "HOLIDAY1500",
    description: "₱1,500 flat off stays ₱6,000+ (49/50 used)",
    discType: "flat",
    discValue: 1500,
    validFrom: "2026-12-01",
    validUntil: "2026-12-31",
    roomTypes: ["STD-Q", "DLX-K", "EXC-S", "FAM-S"],
    minNights: 1,
    minSpend: 6000,
    usedCount: 49,
    totalCap: 50,
    status: "Active",
  },
  {
    id: "PC-203",
    code: "SUPERFLAT9999",
    description: "₱9,999 VIP flat voucher (tests ₱0 floor)",
    discType: "flat",
    discValue: 9999,
    validFrom: "2026-12-01",
    validUntil: "2026-12-31",
    roomTypes: ["STD-Q", "DLX-K", "EXC-S", "FAM-S"],
    minNights: 1,
    minSpend: 0,
    usedCount: 2,
    totalCap: 20,
    status: "Active",
  },
  {
    id: "PC-204",
    code: "EARLY2027",
    description: "20% off January 2027 Early Bird",
    discType: "percent",
    discValue: 20,
    validFrom: "2027-01-01",
    validUntil: "2027-01-31",
    roomTypes: ["STD-Q", "DLX-K", "EXC-S", "FAM-S"],
    minNights: 2,
    minSpend: 0,
    usedCount: 0,
    totalCap: 100,
    status: "Scheduled",
  },
  {
    id: "PC-205",
    code: "NOVFLASH",
    description: "10% off November Flash Sale",
    discType: "percent",
    discValue: 10,
    validFrom: "2026-11-01",
    validUntil: "2026-11-30",
    roomTypes: ["STD-Q", "DLX-K", "EXC-S", "FAM-S"],
    minNights: 1,
    minSpend: 0,
    usedCount: 34,
    totalCap: 40,
    status: "Expired",
  },
];

const INITIAL_AUDIT: RateAuditEntry[] = [
  {
    id: "AUD-1",
    ts: "2026-12-09 08:30",
    actor: "C. Mendoza",
    role: "Revenue/Hotel Manager",
    entity: "rate_rules_hos (RR-101)",
    change: "Scheduled → Active (1.45x)",
    reason: "Confirmed Christmas & New Year peak demand",
  },
  {
    id: "AUD-2",
    ts: "2026-12-08 15:10",
    actor: "C. Mendoza",
    role: "Revenue/Hotel Manager",
    entity: "promo_codes_hos (HOLIDAY1500)",
    change: "Draft → Active (Cap: 50)",
    reason: "Holiday direct conversion promo launch",
  },
];

interface RateStoreInternal {
  roomTypes: RoomTypeRate[];
  rateRules: RateRule[];
  promoCodes: PromoCode[];
  lockedReservations: LockedReservationQuote[];
  auditLogs: RateAuditEntry[];
  lastChannelSync: string;
}

const globalKey = "__hos_rate_management_store__";

function getGlobalStore(): RateStoreInternal {
  const g = globalThis as unknown as Record<string, RateStoreInternal | undefined>;
  if (!g[globalKey]) {
    g[globalKey] = {
      roomTypes: INITIAL_ROOM_TYPES.map((r) => ({ ...r })),
      rateRules: INITIAL_RATE_RULES.map((r) => ({
        ...r,
        roomTypes: [...r.roomTypes],
        daysOfWeek: [...r.daysOfWeek],
      })),
      promoCodes: INITIAL_PROMOS.map((p) => ({
        ...p,
        roomTypes: [...p.roomTypes],
      })),
      lockedReservations: [],
      auditLogs: INITIAL_AUDIT.map((a) => ({ ...a })),
      lastChannelSync: "2026-12-09 09:00",
    };
  }
  return g[globalKey]!;
}

async function fetchDirectusItems<T>(
  collection: string,
  query = "?limit=-1"
): Promise<{ ok: boolean; data: T[] }> {
  if (!API_BASE_URL) return { ok: false, data: [] };
  try {
    const res = await fetch(`${API_BASE_URL}/items/${collection}${query}`, {
      headers: getDirectusHeaders(),
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return { ok: false, data: [] };
    const json = (await res.json()) as { data?: T[] };
    return { ok: true, data: Array.isArray(json.data) ? json.data : [] };
  } catch {
    return { ok: false, data: [] };
  }
}

async function postDirectusItem(
  collection: string,
  payload: Record<string, unknown>
): Promise<boolean> {
  if (!API_BASE_URL) return false;
  try {
    const res = await fetch(`${API_BASE_URL}/items/${collection}`, {
      method: "POST",
      headers: getDirectusHeaders(),
      body: JSON.stringify(payload),
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function patchDirectusByFilter(
  collection: string,
  filter: Record<string, unknown>,
  payload: Record<string, unknown>
): Promise<boolean> {
  if (!API_BASE_URL) return false;
  try {
    const query = encodeURIComponent(JSON.stringify(filter));
    const existing = await fetchDirectusItems<{ id: number | string }>(
      collection,
      `?filter=${query}&limit=1`
    );
    if (!existing.ok || existing.data.length === 0) return false;
    const rowId = existing.data[0].id;
    const res = await fetch(`${API_BASE_URL}/items/${collection}/${rowId}`, {
      method: "PATCH",
      headers: getDirectusHeaders(),
      body: JSON.stringify(payload),
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

function parseJsonArray<T>(val: unknown, fallback: T[]): T[] {
  if (Array.isArray(val)) return val as T[];
  if (typeof val === "string") {
    try {
      const parsed = JSON.parse(val);
      if (Array.isArray(parsed)) return parsed as T[];
    } catch {
      return fallback;
    }
  }
  return fallback;
}

function parseRoomTypesList(
  val: unknown,
  allRoomCodes: string[]
): string[] {
  const parsed = parseJsonArray<string>(val, allRoomCodes);
  const baseFour = ["STD-Q", "DLX-K", "EXC-S", "FAM-S"];
  if (
    allRoomCodes.length > 4 &&
    baseFour.every((code) => parsed.includes(code))
  ) {
    return Array.from(new Set([...parsed, ...allRoomCodes]));
  }
  return parsed;
}

async function seedDirectusRatesIfEmpty(): Promise<void> {
  const store = getGlobalStore();
  for (const r of store.rateRules) {
    await postDirectusItem("rate_rules_hos", {
      rule_code: r.id,
      name: r.name,
      category: r.category,
      priority: r.priority,
      adj_type: r.adjType,
      adj_value: r.adjValue,
      room_types_json: r.roomTypes,
      start_date: r.startDate,
      end_date: r.endDate,
      days_of_week_json: r.daysOfWeek,
      status: r.status,
    });
  }
  for (const p of store.promoCodes) {
    await postDirectusItem("promo_codes_hos", {
      promo_key: p.id,
      code: p.code,
      description: p.description,
      disc_type: p.discType,
      disc_value: p.discValue,
      valid_from: p.validFrom,
      valid_until: p.validUntil,
      room_types_json: p.roomTypes,
      min_nights: p.minNights,
      min_spend: p.minSpend,
      used_count: p.usedCount,
      total_cap: p.totalCap,
      status: p.status,
    });
  }
  for (const a of store.auditLogs) {
    await postDirectusItem("rate_audit_logs_hos", {
      actor: a.actor,
      role: a.role,
      entity: a.entity,
      change_summary: a.change,
      reason: a.reason,
    });
  }
}

export async function getRateWorkspace(): Promise<RateWorkspaceState> {
  const store = getGlobalStore();
  let source: "directus" | "fallback" = "fallback";

  const [roomTypesRes, rulesRes, promosRes, auditRes, resRes] =
    await Promise.all([
      fetchDirectusItems<{
        id: number;
        name?: string;
        price?: string | number;
      }>("room_types_hos", "?limit=50"),
      fetchDirectusItems<{
        rule_code: string;
        name: string;
        category: RateRuleCategory;
        priority: number;
        adj_type: RateAdjustmentType;
        adj_value: number | string;
        room_types_json: unknown;
        start_date: string;
        end_date: string;
        days_of_week_json: unknown;
        status: RuleLifecycleStatus;
      }>("rate_rules_hos", "?sort=priority,-id&limit=100"),
      fetchDirectusItems<{
        promo_key: string;
        code: string;
        description: string;
        disc_type: PromoDiscountType;
        disc_value: number | string;
        valid_from: string;
        valid_until: string;
        room_types_json: unknown;
        min_nights: number;
        min_spend: number | string;
        used_count: number;
        total_cap: number;
        status: RuleLifecycleStatus;
      }>("promo_codes_hos", "?sort=-id&limit=100"),
      fetchDirectusItems<{
        id: number;
        actor: string;
        role: string;
        entity: string;
        change_summary: string;
        reason: string;
        created_at?: string;
      }>("rate_audit_logs_hos", "?sort=-id&limit=50"),
      fetchDirectusItems<{
        id: number;
        check_in?: string;
        check_out?: string;
        total_amount?: number | string;
        status?: string;
      }>("reservations_hos", "?sort=-id&limit=10"),
    ]);

  if (roomTypesRes.ok && roomTypesRes.data.length > 0) {
    const liveRooms = roomTypesRes.data
      .filter((r) => r.name && Number(r.price) > 0)
      .map((r, idx) => ({
        code: store.roomTypes[idx]?.code || `RM-${String(r.id).padStart(2, "0")}`,
        name: String(r.name),
        basePrice: Number(r.price),
      }));
    if (liveRooms.length > 0) {
      store.roomTypes = liveRooms;
    }
  }

  if (rulesRes.ok) {
    source = "directus";
    if (rulesRes.data.length === 0) {
      await seedDirectusRatesIfEmpty();
    } else {
      const defaultRoomCodes = store.roomTypes.map((rt) => rt.code);
      store.rateRules = rulesRes.data.map((r) => ({
        id: r.rule_code,
        name: r.name,
        category: r.category,
        priority: (r.priority === 1 || r.priority === 2 || r.priority === 3
          ? r.priority
          : 2) as 1 | 2 | 3,
        adjType: r.adj_type,
        adjValue: Number(r.adj_value),
        roomTypes: parseRoomTypesList(r.room_types_json, defaultRoomCodes),
        startDate: String(r.start_date).slice(0, 10),
        endDate: String(r.end_date).slice(0, 10),
        daysOfWeek: parseJsonArray<number>(r.days_of_week_json, [0, 1, 2, 3, 4, 5, 6]),
        status: r.status,
      }));
    }
  }

  if (promosRes.ok && promosRes.data.length > 0) {
    const defaultRoomCodes = store.roomTypes.map((rt) => rt.code);
    store.promoCodes = promosRes.data.map((p) => ({
      id: p.promo_key,
      code: p.code,
      description: p.description,
      discType: p.disc_type,
      discValue: Number(p.disc_value),
      validFrom: String(p.valid_from).slice(0, 10),
      validUntil: String(p.valid_until).slice(0, 10),
      roomTypes: parseRoomTypesList(p.room_types_json, defaultRoomCodes),
      minNights: Number(p.min_nights) || 1,
      minSpend: Number(p.min_spend) || 0,
      usedCount: Number(p.used_count) || 0,
      totalCap: Number(p.total_cap) || 50,
      status: p.status,
    }));
  }

  if (auditRes.ok && auditRes.data.length > 0) {
    store.auditLogs = auditRes.data.map((a) => ({
      id: `AUD-${a.id}`,
      ts: a.created_at
        ? new Date(a.created_at)
            .toLocaleString("sv-SE", { timeZone: "Asia/Manila", hour12: false })
            .slice(0, 16)
        : "Recent",
      actor: a.actor,
      role: a.role,
      entity: a.entity,
      change: a.change_summary,
      reason: a.reason,
    }));
  }

  if (resRes.ok && resRes.data.length > 0 && store.lockedReservations.length === 0) {
    store.lockedReservations = resRes.data
      .filter((r) => r.check_in && r.check_out && Number(r.total_amount) > 0)
      .slice(0, 8)
      .map((r) => ({
        id: `RES-${r.id}`,
        channel: `Directus (${r.status || "confirmed"})`,
        roomCode: store.roomTypes[0]?.code || "STD-Q",
        dates: `${String(r.check_in).slice(0, 10)} → ${String(r.check_out).slice(0, 10)}`,
        promo: "Locked",
        total: formatPeso(Number(r.total_amount)),
      }));
  }

  return {
    roomTypes: store.roomTypes,
    rateRules: store.rateRules,
    promoCodes: store.promoCodes,
    lockedReservations: store.lockedReservations,
    auditLogs: store.auditLogs,
    lastChannelSync: store.lastChannelSync,
    source,
  };
}

export function getRateStoreRef(): RateStoreInternal {
  return getGlobalStore();
}

export async function syncRateRuleToDirectus(
  r: RateRule,
  isNew: boolean
): Promise<void> {
  const payload = {
    rule_code: r.id,
    name: r.name,
    category: r.category,
    priority: r.priority,
    adj_type: r.adjType,
    adj_value: r.adjValue,
    room_types_json: r.roomTypes,
    start_date: r.startDate,
    end_date: r.endDate,
    days_of_week_json: r.daysOfWeek,
    status: r.status,
  };
  if (isNew) {
    await postDirectusItem("rate_rules_hos", payload);
  } else {
    const ok = await patchDirectusByFilter(
      "rate_rules_hos",
      { rule_code: { _eq: r.id } },
      payload
    );
    if (!ok) await postDirectusItem("rate_rules_hos", payload);
  }
}

export async function syncPromoCodeToDirectus(
  p: PromoCode,
  isNew: boolean
): Promise<void> {
  const payload = {
    promo_key: p.id,
    code: p.code,
    description: p.description,
    disc_type: p.discType,
    disc_value: p.discValue,
    valid_from: p.validFrom,
    valid_until: p.validUntil,
    room_types_json: p.roomTypes,
    min_nights: p.minNights,
    min_spend: p.minSpend,
    used_count: p.usedCount,
    total_cap: p.totalCap,
    status: p.status,
  };
  if (isNew) {
    await postDirectusItem("promo_codes_hos", payload);
  } else {
    const ok = await patchDirectusByFilter(
      "promo_codes_hos",
      { promo_key: { _eq: p.id } },
      payload
    );
    if (!ok) await postDirectusItem("promo_codes_hos", payload);
  }
}

export async function syncRateToChannelLogsDirectus(
  actor: string
): Promise<void> {
  await postDirectusItem("channel_sync_logs_hos", {
    log_code: `SYNC-RATE-${Date.now().toString().slice(-5)}`,
    channel_name: "All Active OTAs + Booking Engine",
    direction: "Outbound Push",
    action: "Dynamic Rate Parity Sync (/hos/rate-management)",
    status: "Synced",
    actor,
    timestamp_label: getManilaDateTime(),
    attempts: 1,
  });
}

export async function appendRateAudit(
  actor: string,
  role: string,
  entity: string,
  change: string,
  reason: string
): Promise<void> {
  const store = getGlobalStore();
  store.auditLogs.unshift({
    id: `AUD-${Date.now()}`,
    ts: getManilaDateTime(),
    actor,
    role,
    entity,
    change,
    reason,
  });
  await postDirectusItem("rate_audit_logs_hos", {
    actor,
    role,
    entity,
    change_summary: change,
    reason,
  });
}

/**
 * Shared read-only helper for OTA Channel Manager & Guest Booking Engine.
 */
export async function getDynamicRateForRoomName(
  roomName: string,
  dateStr: string
): Promise<{ finalRate: number; ruleName: string | null } | null> {
  const ws = await getRateWorkspace();
  const normalized = roomName.trim().toLowerCase();
  const match =
    ws.roomTypes.find((rt) => rt.name.toLowerCase() === normalized) ||
    ws.roomTypes.find(
      (rt) =>
        normalized.includes(rt.name.toLowerCase()) ||
        rt.name.toLowerCase().includes(normalized)
    );
  if (!match) return null;
  const calc = computeNightlyRate(match.code, dateStr, ws.roomTypes, ws.rateRules);
  return {
    finalRate: calc.finalRate,
    ruleName: calc.winningRule ? calc.winningRule.name : null,
  };
}
