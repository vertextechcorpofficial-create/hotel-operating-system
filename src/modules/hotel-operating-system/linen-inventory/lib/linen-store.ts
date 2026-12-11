import { cookies } from "next/headers";
import type {
  GuestMatchOption,
  InventoryItem,
  LostFoundItem,
  TurnoverTask,
} from "../types";
import {
  getManilaDateString,
  recomputeInvStatus,
} from "./linen-engine";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://192.168.0.91:24055";

const STATIC_TOKEN = process.env.DIRECTUS_STATIC_TOKEN || "";
const COOKIE_NAME = "vos_access_token";

export interface AuthActor {
  token: string;
  name: string;
}

export async function getAuthActor(): Promise<AuthActor | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) return null;

  let name = "Staff User";
  try {
    const parts = token.split(".");
    if (parts.length < 2) return null;
    const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
    const payload = JSON.parse(Buffer.from(padded, "base64").toString("utf8"));
    if (
      typeof payload.exp === "number" &&
      payload.exp * 1000 <= Date.now()
    ) {
      return null;
    }
    const full = [
      payload.Firstname || payload.firstName || payload.first_name,
      payload.Lastname || payload.lastName || payload.last_name,
    ]
      .filter(Boolean)
      .join(" ")
      .trim();
    name = full || payload.name || payload.email || "Staff User";
  } catch {
    return null;
  }

  return { token, name };
}

export function getDirectusHeaders(actorToken?: string): HeadersInit {
  const bearer = STATIC_TOKEN || actorToken || "";
  return {
    "Content-Type": "application/json",
    ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
  };
}

interface LinenStoreState {
  lostAndFound: LostFoundItem[];
  inventory: InventoryItem[];
  turnoverTasks: TurnoverTask[];
}

const globalForLinen = globalThis as unknown as {
  __hosLinenInventoryStore?: LinenStoreState;
};

function createSeedStore(): LinenStoreState {
  const today = getManilaDateString();
  return {
    turnoverTasks: [
      {
        id: "TRN-304",
        room: "Room 304",
        guest: "Patricia Alvarez",
        status: "Pending",
        deducted: false,
      },
      {
        id: "TRN-412",
        room: "Room 412",
        guest: "Daniel Tan",
        status: "Pending",
        deducted: false,
      },
      {
        id: "TRN-508",
        room: "Room 508",
        guest: "Liza Soberano-Cruz",
        status: "Completed",
        deducted: true,
      },
    ],
    lostAndFound: [
      {
        id: "LNF-2026-001",
        description: 'Apple iPad Pro 11" (Space Gray) with Magic Keyboard',
        foundDate: today,
        locationType: "Room",
        location: "Room 304",
        finderId: "HK-108",
        storageBin: "Secure Vault V-01",
        highValue: true,
        vaultVerified: false,
        photoUrl:
          "https://placehold.co/560x360/f1f5f9/334155?text=iPad+Pro+11+Vault+V-01",
        guestId: "GST-4012",
        guestName: "Patricia Alvarez",
        status: "Logged / Stored",
        claimant: null,
        auditLog: [
          {
            timestamp: `${today} 10:15`,
            actor: "Housekeeper (HK-108)",
            role: "Housekeeper",
            action: "Logged Found Item",
            detail:
              "Found in bedside drawer during Room 304 turnover. Flagged High-Value.",
          },
        ],
      },
      {
        id: "LNF-2026-002",
        description: "Seiko Analog Wristwatch (Silver Strap)",
        foundDate: "2026-08-20",
        locationType: "Room",
        location: "Room 215",
        finderId: "HK-102",
        storageBin: "Secure Vault V-04",
        highValue: true,
        vaultVerified: true,
        photoUrl:
          "https://placehold.co/560x360/f1f5f9/334155?text=Seiko+Watch+Vault+V-04",
        guestId: "GST-3890",
        guestName: "Marco Villanueva",
        status: "Guest Notified",
        claimant: null,
        auditLog: [
          {
            timestamp: "2026-08-20 11:40",
            actor: "Housekeeper (HK-102)",
            role: "Housekeeper",
            action: "Logged Found Item",
            detail: "Left on bathroom vanity.",
          },
          {
            timestamp: "2026-08-20 12:05",
            actor: "Supervisor (SUP-01)",
            role: "Housekeeping Supervisor",
            action: "Vault Verified",
            detail: "Verified and sealed in Secure Vault V-04.",
          },
          {
            timestamp: "2026-08-21 09:30",
            actor: "Front Desk (FD-04)",
            role: "Front Desk / Security",
            action: "Guest Notified",
            detail:
              "Emailed and called guest; unclaimed past 90-day retention.",
          },
        ],
      },
      {
        id: "LNF-2026-003",
        description: "Black Folding Umbrella & Canvas Tote",
        foundDate: today,
        locationType: "Public Area",
        location: "Main Lobby Lounge",
        finderId: "SEC-005",
        storageBin: "Bin C-04 (Public Area)",
        highValue: false,
        vaultVerified: true,
        photoUrl:
          "https://placehold.co/560x360/f1f5f9/334155?text=Lobby+Umbrella+Bin+C-04",
        guestId: null,
        guestName: null,
        status: "Logged / Stored",
        claimant: null,
        auditLog: [
          {
            timestamp: `${today} 08:50`,
            actor: "Security (SEC-005)",
            role: "Front Desk / Security",
            action: "Logged Public Area Item",
            detail:
              "Discovered near Main Lobby seating; no guest profile link.",
          },
        ],
      },
      {
        id: "LNF-2026-004",
        description: "Sony WH-1000XM5 Noise-Cancelling Headphones",
        foundDate: "2026-11-28",
        locationType: "Room",
        location: "Room 602",
        finderId: "HK-108",
        storageBin: "Secure Vault V-02",
        highValue: true,
        vaultVerified: true,
        photoUrl:
          "https://placehold.co/560x360/f1f5f9/334155?text=Sony+Headphones+Claimed",
        guestId: "GST-4001",
        guestName: "Hannah Reyes",
        status: "Claimed",
        claimant: {
          name: "Hannah Reyes",
          govId: "PH-Passport P7740192B",
          officer: "Front Desk / Security",
          timestamp: "2026-11-29 14:20",
        },
        auditLog: [
          {
            timestamp: "2026-11-28 12:10",
            actor: "Housekeeper (HK-108)",
            role: "Housekeeper",
            action: "Logged Found Item",
            detail: "Found on desk chair.",
          },
          {
            timestamp: "2026-11-28 12:30",
            actor: "Supervisor (SUP-01)",
            role: "Housekeeping Supervisor",
            action: "Vault Verified",
            detail: "Sealed in Secure Vault V-02.",
          },
          {
            timestamp: "2026-11-29 14:20",
            actor: "Front Desk (FD-04)",
            role: "Front Desk / Security",
            action: "Marked Claimed",
            detail: "Released to Hannah Reyes (ID: PH-Passport P7740192B).",
          },
        ],
      },
    ],
    inventory: [
      {
        sku: "CON-01",
        name: "Toiletries Kit",
        category: "Consumables",
        cleanStock: 34,
        soiledStock: 0,
        parLevel: 50,
        turnoverQty: 2,
        status: "Low Par Alert",
        auditLog: [
          {
            timestamp: "2026-11-30 15:00",
            actor: "Dispatch Sync (TRN-508)",
            change: "-2",
            note: "Room 508 turnover completed",
          },
        ],
      },
      {
        sku: "CON-02",
        name: "Bottled Water 500ml",
        category: "Consumables",
        cleanStock: 140,
        soiledStock: 0,
        parLevel: 120,
        turnoverQty: 2,
        status: "In Stock",
        auditLog: [
          {
            timestamp: "2026-11-30 15:00",
            actor: "Dispatch Sync (TRN-508)",
            change: "-2",
            note: "Room 508 turnover completed",
          },
        ],
      },
      {
        sku: "CON-03",
        name: "Disposable Slippers",
        category: "Consumables",
        cleanStock: 28,
        soiledStock: 0,
        parLevel: 40,
        turnoverQty: 2,
        status: "Reorder Requested",
        auditLog: [
          {
            timestamp: "2026-11-30 16:10",
            actor: "Housekeeping Supervisor",
            change: "PO Sent",
            note: "Reorder requested via Procurement & Inventory",
          },
        ],
      },
      {
        sku: "CON-04",
        name: "Dental Kit",
        category: "Consumables",
        cleanStock: 65,
        soiledStock: 0,
        parLevel: 50,
        turnoverQty: 2,
        status: "In Stock",
        auditLog: [
          {
            timestamp: "2026-11-30 15:00",
            actor: "Dispatch Sync (TRN-508)",
            change: "-2",
            note: "Room 508 turnover completed",
          },
        ],
      },
      {
        sku: "LIN-01",
        name: "King Bed Sheet",
        category: "Linens",
        cleanStock: 56,
        soiledStock: 18,
        parLevel: 60,
        turnoverQty: 2,
        status: "Low Par Alert",
        auditLog: [
          {
            timestamp: "2026-11-30 15:00",
            actor: "Dispatch Sync (TRN-508)",
            change: "-2 clean / +2 soiled",
            note: "Room 508 turnover completed",
          },
        ],
      },
      {
        sku: "LIN-02",
        name: "Bath Towel",
        category: "Linens",
        cleanStock: 112,
        soiledStock: 32,
        parLevel: 100,
        turnoverQty: 4,
        status: "In Stock",
        auditLog: [
          {
            timestamp: "2026-11-30 15:00",
            actor: "Dispatch Sync (TRN-508)",
            change: "-4 clean / +4 soiled",
            note: "Room 508 turnover completed",
          },
        ],
      },
      {
        sku: "LIN-03",
        name: "Hand Towel",
        category: "Linens",
        cleanStock: 94,
        soiledStock: 20,
        parLevel: 80,
        turnoverQty: 2,
        status: "In Stock",
        auditLog: [
          {
            timestamp: "2026-11-30 15:00",
            actor: "Dispatch Sync (TRN-508)",
            change: "-2 clean / +2 soiled",
            note: "Room 508 turnover completed",
          },
        ],
      },
      {
        sku: "LIN-04",
        name: "Pillowcase",
        category: "Linens",
        cleanStock: 128,
        soiledStock: 24,
        parLevel: 120,
        turnoverQty: 4,
        status: "In Stock",
        auditLog: [
          {
            timestamp: "2026-11-30 15:00",
            actor: "Dispatch Sync (TRN-508)",
            change: "-4 clean / +4 soiled",
            note: "Room 508 turnover completed",
          },
        ],
      },
    ],
  };
}

export function getLinenStore(): LinenStoreState {
  if (!globalForLinen.__hosLinenInventoryStore) {
    globalForLinen.__hosLinenInventoryStore = createSeedStore();
  }
  const store = globalForLinen.__hosLinenInventoryStore;
  store.inventory.forEach((i) => {
    i.status = recomputeInvStatus(i);
  });
  return store;
}

const FALLBACK_GUESTS: GuestMatchOption[] = [
  {
    id: "GST-4012",
    name: "Patricia Alvarez",
    room: "Room 304",
    checkoutDate: getManilaDateString(),
  },
  {
    id: "GST-4019",
    name: "Daniel Tan",
    room: "Room 412",
    checkoutDate: getManilaDateString(),
  },
  {
    id: "GST-4025",
    name: "Liza Soberano-Cruz",
    room: "Room 508",
    checkoutDate: "2026-11-30",
  },
  {
    id: "GST-3890",
    name: "Marco Villanueva",
    room: "Room 215",
    checkoutDate: "2026-08-20",
  },
  {
    id: "GST-4001",
    name: "Hannah Reyes",
    room: "Room 602",
    checkoutDate: "2026-11-28",
  },
];

export async function fetchDirectusLiveTurnoverTasks(
  actorToken?: string
): Promise<TurnoverTask[] | null> {
  if (!API_BASE_URL) return null;
  try {
    const res = await fetch(
      `${API_BASE_URL}/items/housekeeping_tasks?filter[status][_neq]=Completed&fields=id,status,task_type,room_id.room_number&sort=-created_at&limit=20`,
      {
        headers: getDirectusHeaders(actorToken),
        cache: "no-store",
        signal: AbortSignal.timeout(4000),
      }
    );
    if (!res.ok) return null;
    const json = (await res.json()) as {
      data?: Array<{
        id: number;
        status?: string;
        task_type?: string;
        room_id?: { room_number?: string } | number | null;
      }>;
    };
    const rows = Array.isArray(json.data) ? json.data : [];
    if (rows.length === 0) return null;
    return rows.map((row) => ({
      id: `HK-${row.id}`,
      room:
        typeof row.room_id === "object" && row.room_id?.room_number
          ? String(row.room_id.room_number)
          : String(row.room_id ?? "Room"),
      guest: row.task_type || "Checkout Turnover",
      status: "Pending" as const,
      deducted: false,
    }));
  } catch {
    return null;
  }
}

export async function fetchLiveGuestsForMatch(
  actorToken: string
): Promise<GuestMatchOption[]> {
  try {
    const res = await fetch(
      `${API_BASE_URL}/items/guests_hos?limit=15&fields=id,first_name,last_name`,
      {
        headers: getDirectusHeaders(actorToken),
        cache: "no-store",
      }
    );
    if (!res.ok) return FALLBACK_GUESTS;
    const json = (await res.json()) as {
      data?: Array<{ id?: number | string; first_name?: string; last_name?: string }>;
    };
    const rows = Array.isArray(json.data) ? json.data : [];
    if (rows.length === 0) return FALLBACK_GUESTS;

    const merged = [...FALLBACK_GUESTS];
    rows.slice(0, 5).forEach((g, idx) => {
      const fullName = [g.first_name, g.last_name]
        .filter(Boolean)
        .join(" ")
        .trim();
      if (fullName && !merged.some((m) => m.name === fullName)) {
        merged.push({
          id: `GST-${g.id ?? idx + 500}`,
          name: fullName,
          room: `Room ${201 + idx}`,
          checkoutDate: getManilaDateString(),
        });
      }
    });
    return merged;
  } catch {
    return FALLBACK_GUESTS;
  }
}

function parseJsonValue<T>(val: unknown, fallback: T): T {
  if (val === null || val === undefined) return fallback;
  if (typeof val === "string") {
    try {
      return JSON.parse(val) as T;
    } catch {
      return fallback;
    }
  }
  return val as T;
}

export function mapDirectusInventoryRow(
  row: Record<string, unknown>,
  idx = 0
): InventoryItem {
  return {
    sku: String(row.sku || `SKU-${idx + 1}`),
    name: String(row.name || "Inventory Item"),
    category: row.category === "Consumables" ? "Consumables" : "Linens",
    cleanStock: Number(row.clean_stock ?? 0),
    soiledStock: Number(row.soiled_stock ?? 0),
    parLevel: Number(row.par_level ?? 0),
    turnoverQty: Number(row.turnover_qty ?? 1),
    status: (row.status as InventoryItem["status"]) || "In Stock",
    auditLog: parseJsonValue<InventoryItem["auditLog"]>(row.audit_log, []),
  };
}

export function toDirectusInventoryPayload(
  item: InventoryItem
): Record<string, unknown> {
  return {
    sku: item.sku,
    name: item.name,
    category: item.category,
    clean_stock: item.cleanStock,
    soiled_stock: item.soiledStock,
    par_level: item.parLevel,
    turnover_qty: item.turnoverQty,
    status: item.status,
    audit_log: item.auditLog,
  };
}

export async function fetchDirectusInventory(actorToken?: string): Promise<{
  ok: boolean;
  items: InventoryItem[];
  rowIdsBySku: Map<string, number | string>;
}> {
  const rowIdsBySku = new Map<string, number | string>();
  if (!API_BASE_URL) return { ok: false, items: [], rowIdsBySku };
  try {
    const res = await fetch(
      `${API_BASE_URL}/items/linen_inventory_hos?limit=200&sort=sku`,
      {
        headers: getDirectusHeaders(actorToken),
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      }
    );
    if (!res.ok) return { ok: false, items: [], rowIdsBySku };
    const json = (await res.json()) as { data?: Record<string, unknown>[] };
    const rows = Array.isArray(json.data) ? json.data : [];
    const items = rows.map((row, idx) => {
      const mapped = mapDirectusInventoryRow(row, idx);
      if (row.id !== undefined) {
        rowIdsBySku.set(mapped.sku, row.id as number | string);
      }
      return mapped;
    });
    return { ok: true, items, rowIdsBySku };
  } catch {
    return { ok: false, items: [], rowIdsBySku };
  }
}

export async function findDirectusInventoryBySku(
  sku: string,
  actorToken?: string
): Promise<{ rowId: number | string; item: InventoryItem } | null> {
  if (!API_BASE_URL) return null;
  try {
    const res = await fetch(
      `${API_BASE_URL}/items/linen_inventory_hos?filter[sku][_eq]=${encodeURIComponent(
        sku
      )}&limit=1`,
      {
        headers: getDirectusHeaders(actorToken),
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
      item: mapDirectusInventoryRow(row, 0),
    };
  } catch {
    return null;
  }
}

export async function syncDirectusInventoryItem(
  rowId: number | string,
  item: InventoryItem,
  actorToken?: string
): Promise<{ ok: boolean; status: number; error?: string }> {
  if (!API_BASE_URL) {
    return { ok: false, status: 500, error: "API_BASE_URL not configured." };
  }
  try {
    const res = await fetch(
      `${API_BASE_URL}/items/linen_inventory_hos/${encodeURIComponent(String(rowId))}`,
      {
        method: "PATCH",
        headers: getDirectusHeaders(actorToken),
        body: JSON.stringify(toDirectusInventoryPayload(item)),
        signal: AbortSignal.timeout(5000),
      }
    );
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      return {
        ok: false,
        status: res.status,
        error: `Directus update failed (${res.status}): ${errText || res.statusText}`,
      };
    }
    return { ok: true, status: res.status };
  } catch (err) {
    return {
      ok: false,
      status: 502,
      error: err instanceof Error ? err.message : "Directus update failed.",
    };
  }
}

export function mapDirectusLostFoundRow(
  row: Record<string, unknown>,
  fallbackDate: string,
  idx = 0
): LostFoundItem {
  const rawDate = String(row.found_date || fallbackDate);
  const id = String(row.item_code || row.id || `LNF-LIVE-${idx + 1}`);
  return {
    id,
    description: String(row.description || "Found Item"),
    foundDate: rawDate.split("T")[0].split(" ")[0] || fallbackDate,
    locationType: row.location_type === "Public Area" ? "Public Area" : "Room",
    location: String(row.location || "N/A"),
    finderId: String(row.finder_id || "HK-01"),
    storageBin: String(row.storage_bin || "Lost & Found Shelf"),
    highValue: Boolean(row.high_value),
    vaultVerified: Boolean(row.vault_verified),
    photoUrl:
      typeof row.photo_url === "string" && row.photo_url
        ? row.photo_url
        : `https://placehold.co/560x360/f1f5f9/334155?text=${encodeURIComponent(id)}`,
    guestId: row.guest_id ? String(row.guest_id) : null,
    guestName: row.guest_name ? String(row.guest_name) : null,
    status: (row.status as LostFoundItem["status"]) || "Logged / Stored",
    claimant: parseJsonValue<LostFoundItem["claimant"]>(row.claimant, null),
    auditLog: parseJsonValue<LostFoundItem["auditLog"]>(row.audit_log, []),
  };
}

export function toDirectusLostFoundPayload(
  item: LostFoundItem
): Record<string, unknown> {
  return {
    item_code: item.id,
    description: item.description,
    found_date: item.foundDate,
    location_type: item.locationType,
    location: item.location,
    finder_id: item.finderId,
    storage_bin: item.storageBin,
    high_value: item.highValue ? 1 : 0,
    vault_verified: item.vaultVerified ? 1 : 0,
    photo_url: item.photoUrl,
    guest_id: item.guestId,
    guest_name: item.guestName,
    status: item.status,
    claimant: item.claimant,
    audit_log: item.auditLog,
  };
}

export async function fetchDirectusLostFound(
  fallbackDate: string,
  actorToken?: string
): Promise<{ ok: boolean; items: LostFoundItem[] }> {
  if (!API_BASE_URL) return { ok: false, items: [] };
  try {
    const res = await fetch(
      `${API_BASE_URL}/items/lost_found_items_hos?limit=200&sort=-id`,
      {
        headers: getDirectusHeaders(actorToken),
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      }
    );
    if (!res.ok) return { ok: false, items: [] };
    const json = (await res.json()) as { data?: Record<string, unknown>[] };
    const rows = Array.isArray(json.data) ? json.data : [];
    return {
      ok: true,
      items: rows.map((row, idx) =>
        mapDirectusLostFoundRow(row, fallbackDate, idx)
      ),
    };
  } catch {
    return { ok: false, items: [] };
  }
}

export async function findDirectusLostFoundByCode(
  itemCode: string,
  fallbackDate: string,
  actorToken?: string
): Promise<{ rowId: number | string; item: LostFoundItem } | null> {
  if (!API_BASE_URL) return null;
  try {
    const res = await fetch(
      `${API_BASE_URL}/items/lost_found_items_hos?filter[item_code][_eq]=${encodeURIComponent(
        itemCode
      )}&limit=1`,
      {
        headers: getDirectusHeaders(actorToken),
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
      item: mapDirectusLostFoundRow(row, fallbackDate, 0),
    };
  } catch {
    return null;
  }
}

export async function syncDirectusLostFoundItem(
  rowId: number | string,
  item: LostFoundItem,
  actorToken?: string
): Promise<{ ok: boolean; status: number; error?: string }> {
  if (!API_BASE_URL) {
    return { ok: false, status: 500, error: "API_BASE_URL not configured." };
  }
  try {
    const res = await fetch(
      `${API_BASE_URL}/items/lost_found_items_hos/${encodeURIComponent(String(rowId))}`,
      {
        method: "PATCH",
        headers: getDirectusHeaders(actorToken),
        body: JSON.stringify(toDirectusLostFoundPayload(item)),
        signal: AbortSignal.timeout(5000),
      }
    );
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      return {
        ok: false,
        status: res.status,
        error: `Directus update failed (${res.status}): ${errText || res.statusText}`,
      };
    }
    return { ok: true, status: res.status };
  } catch (err) {
    return {
      ok: false,
      status: 502,
      error: err instanceof Error ? err.message : "Directus update failed.",
    };
  }
}
