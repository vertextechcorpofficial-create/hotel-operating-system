import { cookies } from "next/headers";
import { COOKIE_NAME, decodeJwtPayload } from "@/lib/auth-utils";
import type {
  AuditActivityLog,
  AuditExceptionRecord,
  AuditLedgerEntry,
  InHouseStayItem,
  NightAuditConfig,
  NightAuditRunRecord,
  NightAuditSnapshot,
} from "../types";
import { addDaysIso, computeNightAuditPreview } from "./night-audit-engine";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL || process.env.API_BASE_URL || "";

export function getManilaDate(now: Date = new Date()): string {
  const manilaMs = now.getTime() + 8 * 60 * 60 * 1000;
  return new Date(manilaMs).toISOString().split("T")[0];
}

export function getManilaTimeLabel(now: Date = new Date()): string {
  return now.toLocaleString("en-PH", {
    timeZone: "Asia/Manila",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

export async function getNightAuditAuthActor(): Promise<{
  authenticated: boolean;
  userId: number | null;
  actorName: string;
}> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) {
    return { authenticated: false, userId: null, actorName: "Unauthenticated" };
  }
  const payload = decodeJwtPayload(token);
  if (!payload) {
    return { authenticated: false, userId: null, actorName: "Unauthenticated" };
  }
  if (typeof payload.exp === "number" && payload.exp * 1000 <= Date.now()) {
    return { authenticated: false, userId: null, actorName: "Expired Session" };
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
    (typeof payload.Lastname === "string" && payload.Lastname) ||
    (typeof payload.last_name === "string" && payload.last_name) ||
    "";
  const actorName =
    [first, last].filter(Boolean).join(" ") ||
    (typeof payload.name === "string" && payload.name) ||
    (typeof payload.email === "string" && payload.email) ||
    "Night Auditor";

  return { authenticated: true, userId, actorName };
}

export function getDirectusHeaders(): Record<string, string> {
  const staticToken = process.env.DIRECTUS_STATIC_TOKEN;
  return {
    "Content-Type": "application/json",
    ...(staticToken ? { Authorization: `Bearer ${staticToken}` } : {}),
  };
}

interface NightAuditMemoryStore {
  hydrated?: boolean;
  config: NightAuditConfig;
  exceptions: AuditExceptionRecord[];
  stays: InHouseStayItem[];
  ledgerEntries: AuditLedgerEntry[];
  runs: NightAuditRunRecord[];
  activityLogs: AuditActivityLog[];
}

const globalForNightAudit = globalThis as unknown as {
  __hosNightAuditStore?: NightAuditMemoryStore;
};

function buildInitialStore(): NightAuditMemoryStore {
  const today = getManilaDate();
  const yesterday = addDaysIso(today, -1);
  const twoDaysAgo = addDaysIso(today, -2);

  return {
    config: {
      currentBusinessDate: today,
      totalInventoryRooms: 24,
      vatPct: 12,
      serviceChargePct: 10,
      noShowPenaltyFee: 3500,
      targetCutoff: "03:00",
      autoEmailEnabled: true,
      flashRecipients:
        "gm@voshotel.ph, controller@voshotel.ph, audit@voshotel.ph",
    },
    exceptions: [
      {
        id: 101,
        code: "EXC-SHF-01",
        businessDate: today,
        exceptionType: "open_shift",
        referenceId: "SHF-PM-01",
        owner: "Front Desk Clerk: Mia Reyes",
        detail:
          "PM Cashier Drawer still open (Opening Float ₱10,000 • Cash Collected ₱18,500). Rollover blocked until closed.",
        stayRecordId: null,
        status: "open",
        resolutionAction: null,
        resolvedAt: null,
      },
      {
        id: 102,
        code: "EXC-ARR-02",
        businessDate: today,
        exceptionType: "no_show",
        referenceId: "RES-2026-468",
        owner: "Guest: Daniel Cruz (Deluxe Ocean)",
        detail:
          "Guaranteed arrival for active business date still in confirmed status past midnight.",
        stayRecordId: null,
        status: "open",
        resolutionAction: null,
        resolvedAt: null,
      },
      {
        id: 103,
        code: "EXC-DEP-03",
        businessDate: today,
        exceptionType: "overdue_departure",
        referenceId: "RES-2026-444 (Room 103)",
        owner: "Guest: Marcus Vance",
        detail:
          "In-house stay with scheduled checkout today not yet checked out or extended.",
        stayRecordId: 203,
        status: "open",
        resolutionAction: null,
        resolvedAt: null,
      },
    ],
    stays: [
      {
        id: 201,
        code: "RES-2026-441",
        resItemId: 501,
        roomNumber: "Room 101",
        roomType: "Deluxe Ocean Room",
        guestName: "Sarah Jenkins",
        ratePlan: "BAR",
        guarantee: "Credit Card",
        nightlyRate: 5500,
        nightsStayed: 1,
        nightsRemaining: 2,
        currentBalance: 4200,
        checkOutDate: addDaysIso(today, 2),
        status: "checked_in",
      },
      {
        id: 202,
        code: "RES-2026-442",
        resItemId: 502,
        roomNumber: "Room 102",
        roomType: "Luxury Suite",
        guestName: "Emily Watson",
        ratePlan: "BB",
        guarantee: "Online Paid",
        nightlyRate: 9700,
        nightsStayed: 2,
        nightsRemaining: 1,
        currentBalance: 0,
        checkOutDate: addDaysIso(today, 1),
        status: "checked_in",
      },
      {
        id: 203,
        code: "RES-2026-444",
        resItemId: 503,
        roomNumber: "Room 103",
        roomType: "Luxury Suite",
        guestName: "Marcus Vance",
        ratePlan: "CORP",
        guarantee: "Company Bill",
        nightlyRate: 7120,
        nightsStayed: 2,
        nightsRemaining: 0,
        currentBalance: 14240,
        checkOutDate: today,
        status: "checked_in",
      },
      {
        id: 204,
        code: "RES-2026-448",
        resItemId: 504,
        roomNumber: "Room 104",
        roomType: "Private Pool Villa",
        guestName: "Sophia Lopez",
        ratePlan: "BAR",
        guarantee: "Credit Card",
        nightlyRate: 15500,
        nightsStayed: 1,
        nightsRemaining: 3,
        currentBalance: 8500,
        checkOutDate: addDaysIso(today, 3),
        status: "checked_in",
      },
      {
        id: 205,
        code: "RES-2026-452",
        resItemId: 505,
        roomNumber: "Room 108",
        roomType: "Deluxe Ocean Room",
        guestName: "John Doe",
        ratePlan: "NR15",
        guarantee: "Online Paid",
        nightlyRate: 4675,
        nightsStayed: 1,
        nightsRemaining: 4,
        currentBalance: 1200,
        checkOutDate: addDaysIso(today, 4),
        status: "checked_in",
      },
    ],
    ledgerEntries: [
      {
        id: 301,
        code: "CHG-PREV-01",
        businessDate: yesterday,
        nightAuditId: 901,
        kind: "room_charge",
        reference: "RES-2026-441 (Room 101)",
        idempotencyKey: `NA:${yesterday}:501`,
        amount: 6710,
        status: "locked",
      },
      {
        id: 302,
        code: "PAY-PREV-02",
        businessDate: yesterday,
        nightAuditId: 901,
        kind: "payment",
        reference: "Online Settlement #PM-8812",
        idempotencyKey: null,
        amount: -28500,
        status: "locked",
      },
      {
        id: 303,
        code: "CHG-CUR-INC",
        businessDate: today,
        nightAuditId: null,
        kind: "incidental",
        reference: "Room 104 — Poolside Dining & Spa",
        idempotencyKey: null,
        amount: 4850,
        status: "open",
      },
      {
        id: 304,
        code: "PAY-CUR-01",
        businessDate: today,
        nightAuditId: null,
        kind: "payment",
        reference: "Cash + Card Shift Collections",
        idempotencyKey: null,
        amount: -32400,
        status: "open",
      },
    ],
    runs: [
      {
        id: 901,
        code: `NA-${yesterday}`,
        businessDate: yesterday,
        auditor: "Night Auditor",
        completedAt: `${today} 02:14 AM PHT`,
        roomsPostedCount: 18,
        roomRevenueTotal: 142800,
        taxTotal: 31416,
        incidentalTotal: 19450,
        paymentsTotal: 165200,
        occupancyPct: 75.0,
        adr: 7933,
        revpar: 5950,
        mtdRoomRevenue: 1894000,
        ytdRoomRevenue: 41250000,
        paymentMix: { cash: 22, card: 46, paymongo: 32 },
        variance: 0,
      },
      {
        id: 900,
        code: `NA-${twoDaysAgo}`,
        businessDate: twoDaysAgo,
        auditor: "Night Auditor",
        completedAt: `${yesterday} 01:52 AM PHT`,
        roomsPostedCount: 20,
        roomRevenueTotal: 164500,
        taxTotal: 36190,
        incidentalTotal: 24100,
        paymentsTotal: 198400,
        occupancyPct: 83.3,
        adr: 8225,
        revpar: 6854,
        mtdRoomRevenue: 1751200,
        ytdRoomRevenue: 41107200,
        paymentMix: { cash: 19, card: 51, paymongo: 30 },
        variance: 0,
      },
    ],
    activityLogs: [
      {
        id: "log-1",
        time: "02:14 AM",
        actor: "Night Audit Engine",
        action: `${yesterday} Rollover Completed`,
        detail: `Posted 18 rooms, locked prior ledger rows, advanced business date to ${today}.`,
      },
    ],
  };
}

export function getNightAuditStore(): NightAuditMemoryStore {
  if (!globalForNightAudit.__hosNightAuditStore) {
    globalForNightAudit.__hosNightAuditStore = buildInitialStore();
  }
  return globalForNightAudit.__hosNightAuditStore;
}

export async function syncNightAuditRecordToDirectus(params: {
  recordType:
    | "property_config"
    | "audit_exception"
    | "inhouse_stay"
    | "ledger_entry"
    | "audit_run"
    | "audit_log";
  code: string;
  status: string;
  payload: Record<string, unknown>;
}): Promise<boolean> {
  if (!API_BASE_URL) return false;
  const base = API_BASE_URL.replace(/\/$/, "");
  const headers = getDirectusHeaders();

  try {
    const existingRes = await fetch(
      `${base}/items/night_audit_records_hos?filter[code][_eq]=${encodeURIComponent(
        params.code
      )}&limit=1&fields=id`,
      { headers, cache: "no-store" }
    );
    if (existingRes.ok) {
      const existingJson = (await existingRes.json()) as {
        data?: Array<{ id: number }>;
      };
      const existingId = existingJson.data?.[0]?.id;
      if (existingId) {
        const patchRes = await fetch(
          `${base}/items/night_audit_records_hos/${existingId}`,
          {
            method: "PATCH",
            headers,
            body: JSON.stringify({
              record_type: params.recordType,
              status: params.status,
              payload: params.payload,
            }),
          }
        );
        return patchRes.ok;
      }
    }

    const postRes = await fetch(`${base}/items/night_audit_records_hos`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        record_type: params.recordType,
        code: params.code,
        status: params.status,
        payload: params.payload,
      }),
    });
    return postRes.ok;
  } catch {
    return false;
  }
}

export async function hydrateNightAuditFromDirectus(): Promise<void> {
  const store = getNightAuditStore();
  if (store.hydrated || !API_BASE_URL) return;
  const base = API_BASE_URL.replace(/\/$/, "");
  const headers = getDirectusHeaders();

  try {
    const res = await fetch(`${base}/items/night_audit_records_hos?limit=200`, {
      headers,
      cache: "no-store",
    });
    if (!res.ok) return;

    const json = (await res.json()) as {
      data?: Array<{
        record_type?: string;
        code?: string;
        payload?: Record<string, unknown>;
      }>;
    };
    const rows = json.data ?? [];
    store.hydrated = true;

    if (rows.length === 0) {
      void syncNightAuditRecordToDirectus({
        recordType: "property_config",
        code: "NA-CONFIG",
        status: "active",
        payload: store.config as unknown as Record<string, unknown>,
      });
      for (const exc of store.exceptions) {
        void syncNightAuditRecordToDirectus({
          recordType: "audit_exception",
          code: exc.code,
          status: exc.status,
          payload: exc as unknown as Record<string, unknown>,
        });
      }
      for (const stay of store.stays) {
        void syncNightAuditRecordToDirectus({
          recordType: "inhouse_stay",
          code: stay.code,
          status: stay.status,
          payload: stay as unknown as Record<string, unknown>,
        });
      }
      for (const entry of store.ledgerEntries) {
        void syncNightAuditRecordToDirectus({
          recordType: "ledger_entry",
          code: entry.code,
          status: "posted",
          payload: entry as unknown as Record<string, unknown>,
        });
      }
      for (const run of store.runs) {
        void syncNightAuditRecordToDirectus({
          recordType: "audit_run",
          code: run.code,
          status: "completed",
          payload: run as unknown as Record<string, unknown>,
        });
      }
      for (const log of store.activityLogs) {
        void syncNightAuditRecordToDirectus({
          recordType: "audit_log",
          code: `LOG-${log.id}`,
          status: "logged",
          payload: log as unknown as Record<string, unknown>,
        });
      }
      return;
    }

    const exceptions: AuditExceptionRecord[] = [];
    const stays: InHouseStayItem[] = [];
    const ledgerEntries: AuditLedgerEntry[] = [];
    const runs: NightAuditRunRecord[] = [];
    const activityLogs: AuditActivityLog[] = [];

    for (const row of rows) {
      const p = row.payload;
      if (!p || typeof p !== "object") continue;
      if (row.record_type === "property_config") {
        store.config = p as unknown as NightAuditConfig;
      } else if (row.record_type === "audit_exception") {
        exceptions.push(p as unknown as AuditExceptionRecord);
      } else if (row.record_type === "inhouse_stay") {
        stays.push(p as unknown as InHouseStayItem);
      } else if (row.record_type === "ledger_entry") {
        ledgerEntries.push(p as unknown as AuditLedgerEntry);
      } else if (row.record_type === "audit_run") {
        runs.push(p as unknown as NightAuditRunRecord);
      } else if (row.record_type === "audit_log") {
        activityLogs.push(p as unknown as AuditActivityLog);
      }
    }

    if (exceptions.length > 0) store.exceptions = exceptions;
    if (stays.length > 0) store.stays = stays;
    if (ledgerEntries.length > 0) store.ledgerEntries = ledgerEntries;
    if (runs.length > 0) store.runs = runs;
    if (activityLogs.length > 0) store.activityLogs = activityLogs;
  } catch {
    // Keep memory store when Directus is unreachable
  }
}

export async function buildNightAuditSnapshot(): Promise<NightAuditSnapshot> {
  await hydrateNightAuditFromDirectus();
  const store = getNightAuditStore();
  const bDate = store.config.currentBusinessDate;
  const dayExceptions = store.exceptions.filter(
    (e) => e.businessDate === bDate
  );
  const openExceptionsCount = dayExceptions.filter(
    (e) => e.status === "open"
  ).length;
  const preview = computeNightAuditPreview({
    config: store.config,
    stays: store.stays,
    ledgerEntries: store.ledgerEntries,
  });

  const sortedRuns = [...store.runs].sort((a, b) =>
    b.businessDate.localeCompare(a.businessDate)
  );

  return {
    config: store.config,
    exceptions: dayExceptions,
    openExceptionsCount,
    preview,
    ledgerEntries: store.ledgerEntries,
    runs: sortedRuns,
    activityLogs: store.activityLogs,
  };
}
