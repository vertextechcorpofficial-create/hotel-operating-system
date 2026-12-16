import { cookies } from "next/headers";
import type {
  CatalogItem,
  FolioLedgerEntry,
  RoomFolioOption,
  ServiceOrder,
  ShiftLedgerEntry,
  ShiftState,
} from "../types";
import { getManilaDateString } from "./pos-engine";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://192.168.0.91:24055";

const STATIC_TOKEN = process.env.DIRECTUS_STATIC_TOKEN || "";
const COOKIE_NAME = "vos_access_token";

export interface AuthActor {
  token: string;
  name: string;
  userId: number | null;
}

export async function getAuthActor(): Promise<AuthActor | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) return null;

  let name = "Staff User";
  let userId: number | null = null;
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
    const rawSub = payload.sub;
    const parsedSub =
      typeof rawSub === "number"
        ? rawSub
        : typeof rawSub === "string" && /^\d+$/.test(rawSub)
        ? parseInt(rawSub, 10)
        : null;
    if (parsedSub && parsedSub > 0) userId = parsedSub;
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

  return { token, name, userId };
}

export function getDirectusHeaders(actorToken?: string): HeadersInit {
  const bearer = STATIC_TOKEN || actorToken || "";
  return {
    "Content-Type": "application/json",
    ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
  };
}

interface PosStoreState {
  shiftState: ShiftState;
  rooms: RoomFolioOption[];
  catalog: CatalogItem[];
  orders: ServiceOrder[];
  folioItems: FolioLedgerEntry[];
  shiftEntries: ShiftLedgerEntry[];
}

const globalForPos = globalThis as unknown as {
  __hosPosServicesStore?: PosStoreState;
};

function createSeedStore(): PosStoreState {
  const today = getManilaDateString();
  return {
    shiftState: {
      id: "SHF-2026-1201-AM",
      cashier: "Front Desk Cashier (FD-01)",
      isOpen: true,
      openedAt: `${today} 07:00`,
    },
    rooms: [
      {
        room: "304",
        guest: "Juan Dela Cruz",
        status: "In-House",
        folioId: "FL-304",
        canPost: true,
        note: "In-House • Active Folio #FL-304",
      },
      {
        room: "412",
        guest: "Maria Clara Santos",
        status: "In-House",
        folioId: "FL-412",
        canPost: true,
        note: "In-House • Active Folio #FL-412",
      },
      {
        room: "508",
        guest: "Carlo Mendoza",
        status: "In-House",
        folioId: "FL-508",
        canPost: true,
        note: "In-House • Active Folio #FL-508",
      },
      {
        room: "205",
        guest: "Elena Reyes",
        status: "Checked Out",
        folioId: null,
        canPost: false,
        blockReason:
          "Room 205 (Elena Reyes) is already Checked Out. Room charges are blocked.",
        note: "Checked Out — Blocked",
      },
      {
        room: "310",
        guest: "Roberto Villanueva",
        status: "No Post / Cash Only",
        folioId: "FL-310",
        canPost: false,
        blockReason:
          'Room 310 (Roberto Villanueva) has a "No Post / Cash Only" restriction. Use Immediate Cash settlement.',
        note: "In-House • No Post / Cash Only — Blocked",
      },
    ],
    catalog: [
      {
        sku: "FNB-001",
        name: "Club Sandwich & Fries",
        category: "Room Service Meals",
        price: 480,
        tracked: true,
        stock: 18,
        active: true,
      },
      {
        sku: "FNB-002",
        name: "Beef Tapsilog Breakfast",
        category: "Room Service Meals",
        price: 420,
        tracked: true,
        stock: 14,
        active: true,
      },
      {
        sku: "MNB-001",
        name: "Bottled Mineral Water 500ml",
        category: "Mini-Bar",
        price: 80,
        tracked: true,
        stock: 64,
        active: true,
      },
      {
        sku: "MNB-002",
        name: "Local Craft Beer Mini-Bar",
        category: "Mini-Bar",
        price: 220,
        tracked: true,
        stock: 22,
        active: true,
      },
      {
        sku: "MNB-003",
        name: "Imported Chocolates Mini-Bar",
        category: "Mini-Bar",
        price: 350,
        tracked: true,
        stock: 0,
        active: true,
      },
      {
        sku: "AMN-001",
        name: "Extra Rollaway Bed",
        category: "Amenities & Extra Bed",
        price: 1500,
        tracked: false,
        stock: null,
        active: true,
      },
      {
        sku: "SPA-001",
        name: "60-Min Swedish Massage",
        category: "Spa & Wellness",
        price: 1800,
        tracked: false,
        stock: null,
        active: true,
      },
      {
        sku: "LND-001",
        name: "Express Suit Pressing",
        category: "Laundry & Valet",
        price: 450,
        tracked: false,
        stock: null,
        active: true,
      },
      {
        sku: "TRN-001",
        name: "Airport Private Van Transfer",
        category: "Airport Transfers",
        price: 2200,
        tracked: false,
        stock: null,
        active: true,
      },
      {
        sku: "FNB-003",
        name: "Late Night Ramen Bowl",
        category: "Room Service Meals",
        price: 520,
        tracked: true,
        stock: 8,
        active: false,
      },
      {
        sku: "AMN-002",
        name: "Extra Pillow & Linen Set",
        category: "Amenities & Extra Bed",
        price: 250,
        tracked: false,
        stock: null,
        active: true,
      },
      {
        sku: "FNB-004",
        name: "Halo-Halo Special",
        category: "Room Service Meals",
        price: 290,
        tracked: true,
        stock: 12,
        active: true,
      },
    ],
    folioItems: [
      {
        id: "FI-9001",
        folioId: "FL-304",
        room: "304",
        orderId: "ORD-2612-001",
        description:
          "POS Room Service (2x Club Sandwich, 2x Mineral Water + 10% SC)",
        amount: 1232,
        timestamp: `${today} 12:15`,
        isReversal: false,
      },
      {
        id: "FI-9002",
        folioId: "FL-412",
        room: "412",
        orderId: "ORD-2612-002",
        description: "POS Spa & F&B (60-Min Massage, Halo-Halo + 10% SC)",
        amount: 2299,
        timestamp: `${today} 11:40`,
        isReversal: false,
      },
      {
        id: "FI-9003",
        folioId: "FL-508",
        room: "508",
        orderId: "ORD-2612-005",
        description: "POS Amenity (Extra Rollaway Bed + 10% SC)",
        amount: 1650,
        timestamp: `${today} 09:20`,
        isReversal: false,
      },
      {
        id: "REV-9004",
        folioId: "FL-508",
        room: "508",
        orderId: "ORD-2612-005",
        description:
          "VOID REVERSAL: ORD-2612-005 (Guest changed mind after setup request)",
        amount: -1650,
        timestamp: `${today} 09:42`,
        isReversal: true,
      },
    ],
    shiftEntries: [
      {
        id: "SL-5001",
        orderId: "ORD-2612-003",
        guest: "Marco Tan (Poolside Walk-in)",
        paymentMode: "Cash",
        description:
          "POS Immediate Cash (2x Beef Tapsilog, 2x Craft Beer + 10% SC)",
        amount: 1408,
        timestamp: `${today} 11:05`,
        isReversal: false,
      },
      {
        id: "SL-5002",
        orderId: "ORD-2612-004",
        guest: "Room 508 — Carlo Mendoza",
        paymentMode: "GCash",
        description:
          "POS Immediate Settlement (Airport Van, Suit Pressing + 10% SC)",
        amount: 2915,
        timestamp: `${today} 09:50`,
        isReversal: false,
      },
    ],
    orders: [
      {
        id: "ORD-2612-001",
        createdAt: `${today} 12:15`,
        settlementType: "room",
        paymentMode: "Folio #FL-304",
        folioId: "FL-304",
        room: "304",
        guestName: "Juan Dela Cruz",
        items: [
          {
            sku: "FNB-001",
            name: "Club Sandwich & Fries",
            qty: 2,
            unitPrice: 480,
          },
          {
            sku: "MNB-001",
            name: "Bottled Mineral Water 500ml",
            qty: 2,
            unitPrice: 80,
          },
        ],
        subtotal: 1120,
        serviceCharge: 112,
        total: 1232,
        notes: "Extra ketchup packets and chilled water please.",
        status: "Ordered",
        ledgerRef: "FI-9001",
        reversalRef: null,
        auditLog: [
          {
            timestamp: `${today} 12:15`,
            actor: "Front Desk / F&B",
            action: "Order Placed",
            detail: "Posted ₱1,232.00 to Folio #FL-304 (Ref: FI-9001).",
          },
        ],
      },
      {
        id: "ORD-2612-002",
        createdAt: `${today} 11:40`,
        settlementType: "room",
        paymentMode: "Folio #FL-412",
        folioId: "FL-412",
        room: "412",
        guestName: "Maria Clara Santos",
        items: [
          {
            sku: "SPA-001",
            name: "60-Min Swedish Massage",
            qty: 1,
            unitPrice: 1800,
          },
          {
            sku: "FNB-004",
            name: "Halo-Halo Special",
            qty: 1,
            unitPrice: 290,
          },
        ],
        subtotal: 2090,
        serviceCharge: 209,
        total: 2299,
        notes: "Female therapist requested; serve Halo-Halo after session.",
        status: "Preparing",
        ledgerRef: "FI-9002",
        reversalRef: null,
        auditLog: [
          {
            timestamp: `${today} 11:40`,
            actor: "Front Desk / F&B",
            action: "Order Placed",
            detail: "Posted ₱2,299.00 to Folio #FL-412 (Ref: FI-9002).",
          },
          {
            timestamp: `${today} 11:48`,
            actor: "Kitchen / Runner",
            action: "Status → Preparing",
            detail: "Spa therapist assigned and kitchen prepping dessert.",
          },
        ],
      },
      {
        id: "ORD-2612-003",
        createdAt: `${today} 11:05`,
        settlementType: "cash",
        paymentMode: "Cash",
        folioId: null,
        room: "Walk-in",
        guestName: "Marco Tan (Poolside Walk-in)",
        items: [
          {
            sku: "FNB-002",
            name: "Beef Tapsilog Breakfast",
            qty: 2,
            unitPrice: 420,
          },
          {
            sku: "MNB-002",
            name: "Local Craft Beer Mini-Bar",
            qty: 2,
            unitPrice: 220,
          },
        ],
        subtotal: 1280,
        serviceCharge: 128,
        total: 1408,
        notes: "Deliver to Cabana 3 by main pool.",
        status: "Out for Delivery",
        ledgerRef: "SL-5001",
        reversalRef: null,
        auditLog: [
          {
            timestamp: `${today} 11:05`,
            actor: "Front Desk / F&B",
            action: "Order Settled (Cash)",
            detail: "Recorded ₱1,408.00 in Shift Drawer (Ref: SL-5001).",
          },
          {
            timestamp: `${today} 11:12`,
            actor: "Kitchen / Runner",
            action: "Status → Preparing",
            detail: "Kitchen started cooking.",
          },
          {
            timestamp: `${today} 11:26`,
            actor: "Kitchen / Runner",
            action: "Status → Out for Delivery",
            detail: "Runner en route to Cabana 3.",
          },
        ],
      },
      {
        id: "ORD-2612-004",
        createdAt: `${today} 09:50`,
        settlementType: "cash",
        paymentMode: "GCash",
        folioId: null,
        room: "508",
        guestName: "Carlo Mendoza",
        items: [
          {
            sku: "TRN-001",
            name: "Airport Private Van Transfer",
            qty: 1,
            unitPrice: 2200,
          },
          {
            sku: "LND-001",
            name: "Express Suit Pressing",
            qty: 1,
            unitPrice: 450,
          },
        ],
        subtotal: 2650,
        serviceCharge: 265,
        total: 2915,
        notes: "Guest paid via GCash at concierge desk.",
        status: "Delivered to Room",
        ledgerRef: "SL-5002",
        reversalRef: null,
        auditLog: [
          {
            timestamp: `${today} 09:50`,
            actor: "Front Desk / F&B",
            action: "Order Settled (GCash)",
            detail: "Recorded ₱2,915.00 in Shift Drawer (Ref: SL-5002).",
          },
          {
            timestamp: `${today} 10:35`,
            actor: "Kitchen / Runner",
            action: "Status → Delivered to Room",
            detail: "Suit returned & transfer voucher handed to Room 508.",
          },
        ],
      },
      {
        id: "ORD-2612-005",
        createdAt: `${today} 09:20`,
        settlementType: "room",
        paymentMode: "Folio #FL-508",
        folioId: "FL-508",
        room: "508",
        guestName: "Carlo Mendoza",
        items: [
          {
            sku: "AMN-001",
            name: "Extra Rollaway Bed",
            qty: 1,
            unitPrice: 1500,
          },
        ],
        subtotal: 1500,
        serviceCharge: 150,
        total: 1650,
        notes: "Requested during check-in.",
        status: "Voided",
        ledgerRef: "FI-9003",
        reversalRef: "REV-9004",
        auditLog: [
          {
            timestamp: `${today} 09:20`,
            actor: "Front Desk / F&B",
            action: "Order Placed",
            detail: "Posted ₱1,650.00 to Folio #FL-508 (Ref: FI-9003).",
          },
          {
            timestamp: `${today} 09:28`,
            actor: "Kitchen / Runner",
            action: "Status → Preparing",
            detail: "Housekeeping preparing rollaway unit.",
          },
          {
            timestamp: `${today} 09:42`,
            actor: "Manager / Supervisor",
            action: "Voided & Reversed",
            detail:
              "Reason: Guest changed mind after setup request. Posted -₱1,650.00 (Ref: REV-9004).",
          },
        ],
      },
    ],
  };
}

export function getPosStore(): PosStoreState {
  if (!globalForPos.__hosPosServicesStore) {
    globalForPos.__hosPosServicesStore = createSeedStore();
  }
  return globalForPos.__hosPosServicesStore;
}

export async function postChargeToGuestChargesHos(
  actorToken: string,
  description: string,
  amount: number,
  reservationId?: number | null
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch(`${API_BASE_URL}/items/guest_charges_hos`, {
      method: "POST",
      headers: getDirectusHeaders(actorToken),
      body: JSON.stringify({
        ...(reservationId ? { reservation_id: reservationId } : {}),
        charge_type: "POS_SERVICE",
        description,
        amount,
        charge_date: getManilaDateString(),
      }),
    });
    if (!res.ok && reservationId) {
      return {
        ok: false,
        error: `Directus guest_charges_hos returned HTTP ${res.status}`,
      };
    }
    return { ok: true };
  } catch (err) {
    if (reservationId) {
      return {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Failed to post charge to Directus folio.",
      };
    }
    return { ok: true };
  }
}

export async function fetchDirectusLiveRoomsAndShift(
  actorToken?: string
): Promise<{
  rooms: RoomFolioOption[] | null;
  shiftState: ShiftState | null;
}> {
  if (!API_BASE_URL) return { rooms: null, shiftState: null };
  const headers = getDirectusHeaders(actorToken);
  try {
    const [resRes, itemsRes, shiftRes] = await Promise.all([
      fetch(
        `${API_BASE_URL}/items/reservations_hos?filter[status][_in]=Checked-In,Checked-Out&fields=id,status,guest_id.first_name,guest_id.last_name&sort=-id&limit=40`,
        { headers, cache: "no-store", signal: AbortSignal.timeout(4000) }
      ),
      fetch(
        `${API_BASE_URL}/items/reservation_items_hos?fields=reservation_id,room_id.room_number&limit=200`,
        { headers, cache: "no-store", signal: AbortSignal.timeout(4000) }
      ),
      fetch(
        `${API_BASE_URL}/items/shifts_hos?filter[status][_eq]=Open&sort=-opened_at&limit=1&fields=id,opened_at,status`,
        { headers, cache: "no-store", signal: AbortSignal.timeout(4000) }
      ),
    ]);

    let rooms: RoomFolioOption[] | null = null;
    if (resRes.ok) {
      const resJson = (await resRes.json()) as {
        data?: Array<{
          id: number;
          status: string;
          guest_id?: { first_name?: string; last_name?: string } | null;
        }>;
      };
      const itemsJson = itemsRes.ok
        ? ((await itemsRes.json()) as {
            data?: Array<{
              reservation_id: number;
              room_id?: { room_number?: string } | null;
            }>;
          })
        : { data: [] };

      const roomByResId = new Map<number, string>();
      for (const item of itemsJson.data || []) {
        const num = item.room_id?.room_number;
        if (item.reservation_id && num && !roomByResId.has(item.reservation_id)) {
          roomByResId.set(item.reservation_id, String(num));
        }
      }

      const mapped: RoomFolioOption[] = [];
      for (const r of resJson.data || []) {
        const roomNo = roomByResId.get(r.id);
        if (!roomNo) continue;
        const guestName = r.guest_id
          ? `${r.guest_id.first_name || ""} ${r.guest_id.last_name || ""}`.trim() || "Guest"
          : "Guest";
        const isCheckedIn = r.status === "Checked-In";
        mapped.push({
          room: roomNo,
          guest: guestName,
          status: isCheckedIn ? "In-House" : "Checked Out",
          folioId: isCheckedIn ? `RES-${r.id}` : null,
          numericReservationId: r.id,
          canPost: isCheckedIn,
          blockReason: isCheckedIn
            ? undefined
            : "Blocked: Guest folio already checked out.",
          note: isCheckedIn
            ? `In-House • Folio #RES-${r.id}`
            : "Checked Out • Folio Closed",
        });
      }
      if (mapped.length > 0) rooms = mapped;
    }

    let shiftState: ShiftState | null = null;
    if (shiftRes.ok) {
      const shiftJson = (await shiftRes.json()) as {
        data?: Array<{ id: number; opened_at?: string; status?: string }>;
      };
      const active = shiftJson.data?.[0];
      if (active) {
        shiftState = {
          id: `SHF-${active.id}`,
          cashier: `Front Desk Shift #${active.id}`,
          isOpen: true,
          openedAt: active.opened_at
            ? new Date(active.opened_at).toLocaleString("en-PH", { hour12: false })
            : getManilaDateString(),
        };
      } else {
        const latestRes = await fetch(
          `${API_BASE_URL}/items/shifts_hos?limit=1&sort=-id&fields=id,opened_at,status`,
          { headers, cache: "no-store", signal: AbortSignal.timeout(4000) }
        );
        if (latestRes.ok) {
          const latestJson = (await latestRes.json()) as {
            data?: Array<{ id: number; opened_at?: string; status?: string }>;
          };
          const latest = latestJson.data?.[0];
          if (latest) {
            shiftState = {
              id: `SHF-${latest.id}`,
              cashier: `Front Desk Shift #${latest.id}`,
              isOpen: false,
              openedAt: latest.opened_at
                ? new Date(latest.opened_at).toLocaleString("en-PH", {
                    hour12: false,
                  })
                : getManilaDateString(),
            };
          }
        }
      }
    }

    return { rooms, shiftState };
  } catch {
    return { rooms: null, shiftState: null };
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

export function mapDirectusPosCatalogRow(
  row: Record<string, unknown>,
  idx = 0
): CatalogItem {
  const tracked = Boolean(row.tracked);
  return {
    sku: String(row.sku || `SRV-LIVE-${idx + 1}`),
    name: String(row.name || "Service Item"),
    category: (row.category as CatalogItem["category"]) || "Room Service Meals",
    price: Number(row.price ?? 0),
    tracked,
    stock: tracked ? Number(row.stock ?? 0) : null,
    active: row.active === undefined ? true : Boolean(row.active),
  };
}

export function toDirectusPosCatalogPayload(
  item: CatalogItem
): Record<string, unknown> {
  return {
    sku: item.sku,
    name: item.name,
    category: item.category,
    price: item.price,
    tracked: item.tracked ? 1 : 0,
    stock: item.tracked ? (item.stock ?? 0) : null,
    active: item.active ? 1 : 0,
  };
}

export async function fetchDirectusPosCatalog(actorToken?: string): Promise<{
  ok: boolean;
  items: CatalogItem[];
  rowIdsBySku: Map<string, number | string>;
}> {
  const rowIdsBySku = new Map<string, number | string>();
  if (!API_BASE_URL) return { ok: false, items: [], rowIdsBySku };
  try {
    const res = await fetch(
      `${API_BASE_URL}/items/pos_catalog_hos?limit=200&sort=sku`,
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
      const mapped = mapDirectusPosCatalogRow(row, idx);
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

export async function findDirectusPosCatalogBySku(
  sku: string,
  actorToken?: string
): Promise<{ rowId: number | string; item: CatalogItem } | null> {
  if (!API_BASE_URL) return null;
  try {
    const res = await fetch(
      `${API_BASE_URL}/items/pos_catalog_hos?filter[sku][_eq]=${encodeURIComponent(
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
      item: mapDirectusPosCatalogRow(row, 0),
    };
  } catch {
    return null;
  }
}

export async function syncDirectusPosCatalogItem(
  rowId: number | string,
  item: CatalogItem,
  actorToken?: string
): Promise<{ ok: boolean; status: number; error?: string }> {
  if (!API_BASE_URL) {
    return { ok: false, status: 500, error: "API_BASE_URL not configured." };
  }
  try {
    const res = await fetch(
      `${API_BASE_URL}/items/pos_catalog_hos/${encodeURIComponent(String(rowId))}`,
      {
        method: "PATCH",
        headers: getDirectusHeaders(actorToken),
        body: JSON.stringify(toDirectusPosCatalogPayload(item)),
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

export function mapDirectusPosOrderRow(
  row: Record<string, unknown>,
  idx = 0
): ServiceOrder {
  return {
    id: String(row.order_code || row.id || `ORD-LIVE-${idx + 1}`),
    createdAt: String(row.created_at_label || row.created_at || ""),
    settlementType: row.settlement_type === "cash" ? "cash" : "room",
    paymentMode: String(row.payment_mode || "Cash"),
    folioId: row.folio_id ? String(row.folio_id) : null,
    room: String(row.room || "Walk-in"),
    guestName: String(row.guest_name || "Guest"),
    items: parseJsonValue<ServiceOrder["items"]>(row.items, []),
    subtotal: Number(row.subtotal ?? 0),
    serviceCharge: Number(row.service_charge ?? 0),
    total: Number(row.total ?? 0),
    notes: String(row.notes || ""),
    status: (row.status as ServiceOrder["status"]) || "Ordered",
    ledgerRef: String(row.ledger_ref || ""),
    reversalRef: row.reversal_ref ? String(row.reversal_ref) : null,
    auditLog: parseJsonValue<ServiceOrder["auditLog"]>(row.audit_log, []),
  };
}

export function toDirectusPosOrderPayload(
  order: ServiceOrder
): Record<string, unknown> {
  return {
    order_code: order.id,
    created_at_label: order.createdAt,
    settlement_type: order.settlementType,
    payment_mode: order.paymentMode,
    folio_id: order.folioId,
    room: order.room,
    guest_name: order.guestName,
    items: order.items,
    subtotal: order.subtotal,
    service_charge: order.serviceCharge,
    total: order.total,
    notes: order.notes,
    status: order.status,
    ledger_ref: order.ledgerRef,
    reversal_ref: order.reversalRef,
    audit_log: order.auditLog,
  };
}

export async function fetchDirectusPosOrders(actorToken?: string): Promise<{
  ok: boolean;
  orders: ServiceOrder[];
}> {
  if (!API_BASE_URL) return { ok: false, orders: [] };
  try {
    const res = await fetch(
      `${API_BASE_URL}/items/pos_orders_hos?limit=200&sort=-id`,
      {
        headers: getDirectusHeaders(actorToken),
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      }
    );
    if (!res.ok) return { ok: false, orders: [] };
    const json = (await res.json()) as { data?: Record<string, unknown>[] };
    const rows = Array.isArray(json.data) ? json.data : [];
    return {
      ok: true,
      orders: rows.map((row, idx) => mapDirectusPosOrderRow(row, idx)),
    };
  } catch {
    return { ok: false, orders: [] };
  }
}

export async function findDirectusPosOrderByCode(
  orderCode: string,
  actorToken?: string
): Promise<{ rowId: number | string; order: ServiceOrder } | null> {
  if (!API_BASE_URL) return null;
  try {
    const res = await fetch(
      `${API_BASE_URL}/items/pos_orders_hos?filter[order_code][_eq]=${encodeURIComponent(
        orderCode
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
      order: mapDirectusPosOrderRow(row, 0),
    };
  } catch {
    return null;
  }
}

export async function syncDirectusPosOrder(
  rowId: number | string,
  order: ServiceOrder,
  actorToken?: string
): Promise<{ ok: boolean; status: number; error?: string }> {
  if (!API_BASE_URL) {
    return { ok: false, status: 500, error: "API_BASE_URL not configured." };
  }
  try {
    const res = await fetch(
      `${API_BASE_URL}/items/pos_orders_hos/${encodeURIComponent(String(rowId))}`,
      {
        method: "PATCH",
        headers: getDirectusHeaders(actorToken),
        body: JSON.stringify(toDirectusPosOrderPayload(order)),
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
