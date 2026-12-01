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
}

export async function getAuthActor(): Promise<AuthActor | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) return null;

  let name = "Staff User";
  try {
    const parts = token.split(".");
    if (parts.length >= 2) {
      const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
      const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
      const payload = JSON.parse(Buffer.from(padded, "base64").toString("utf8"));
      const full = [
        payload.Firstname || payload.firstName || payload.first_name,
        payload.Lastname || payload.lastName || payload.last_name,
      ]
        .filter(Boolean)
        .join(" ")
        .trim();
      name = full || payload.name || payload.email || "Staff User";
    }
  } catch {
    // Fallback to default actor label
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
  amount: number
): Promise<void> {
  try {
    await fetch(`${API_BASE_URL}/items/guest_charges_hos`, {
      method: "POST",
      headers: getDirectusHeaders(actorToken),
      body: JSON.stringify({
        charge_type: "POS_SERVICE",
        description,
        amount,
        charge_date: getManilaDateString(),
      }),
    });
  } catch {
    // Non-blocking mirror write when Directus reservation_id isn't linked
  }
}
