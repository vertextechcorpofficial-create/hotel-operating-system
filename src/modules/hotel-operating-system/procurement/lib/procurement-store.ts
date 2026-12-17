import { cookies } from "next/headers";
import { COOKIE_NAME, decodeJwtPayload } from "@/lib/auth-utils";
import type {
  GoodsReceiptRecord,
  LowParAlert,
  ProcurementSnapshot,
  PurchaseOrder,
  PurchaseRequisition,
  StockTransferRecord,
  StoreroomStockItem,
  VendorRecord,
} from "../types";
import { AUTO_APPROVE_THRESHOLD_PHP } from "./procurement-engine";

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

export async function getProcurementAuthActor(): Promise<{
  authenticated: boolean;
  userId: number | null;
  actorName: string;
  token?: string;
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
    "Purchasing Officer";

  return { authenticated: true, userId, actorName, token };
}

export function getDirectusHeaders(): Record<string, string> {
  const staticToken = process.env.DIRECTUS_STATIC_TOKEN;
  return {
    "Content-Type": "application/json",
    ...(staticToken ? { Authorization: `Bearer ${staticToken}` } : {}),
  };
}

interface ProcurementMemoryStore {
  hydrated?: boolean;
  lowParAlerts: LowParAlert[];
  vendors: VendorRecord[];
  requisitions: PurchaseRequisition[];
  purchaseOrders: PurchaseOrder[];
  goodsReceipts: GoodsReceiptRecord[];
  storeroomStock: StoreroomStockItem[];
  stockTransfers: StockTransferRecord[];
}

const globalForProcurement = globalThis as unknown as {
  __hosProcurementStore?: ProcurementMemoryStore;
};

function addDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

function buildInitialStore(): ProcurementMemoryStore {
  const today = getManilaDate();
  const yesterday = addDays(today, -1);

  return {
    lowParAlerts: [
      {
        id: 1,
        code: "LIN-TWL-01",
        itemName: "Egyptian Bath Towels 600gsm (Case of 12)",
        sku: "LIN-TWL-01",
        sourceModule: "Linen & Inventory",
        department: "Housekeeping",
        currentUnits: 18,
        parLevel: 60,
        suggestedCases: 5,
        conversionFactor: 12,
        lastPaidCost: 3000,
        status: "uncovered",
      },
      {
        id: 2,
        code: "POS-WTR-24",
        itemName: "Sparkling Mineral Water 330ml (Case of 24)",
        sku: "POS-WTR-24",
        sourceModule: "POS Services",
        department: "F&B",
        currentUnits: 14,
        parLevel: 72,
        suggestedCases: 6,
        conversionFactor: 24,
        lastPaidCost: 960,
        status: "uncovered",
      },
      {
        id: 3,
        code: "LIN-BED-K1",
        itemName: "King Duvet Covers 400TC (Pack of 6)",
        sku: "LIN-BED-K1",
        sourceModule: "Linen & Inventory",
        department: "Housekeeping",
        currentUnits: 10,
        parLevel: 30,
        suggestedCases: 4,
        conversionFactor: 6,
        lastPaidCost: 4200,
        status: "covered",
      },
    ],
    vendors: [
      {
        id: 10,
        code: "VND-001",
        name: "Manila Luxury Linens Corp.",
        tinTaxId: "004-812-339-000",
        contactPerson: "Elena Dizon",
        email: "orders@manilalinens.ph",
        phone: "+63 2 8551-2090",
        category: "linens",
        paymentTerms: "Net 30",
        onTimeRate: 96,
        totalSpend: 412000,
        status: "active",
      },
      {
        id: 11,
        code: "VND-002",
        name: "Prime Beverage & F&B Dist.",
        tinTaxId: "008-190-552-000",
        contactPerson: "Marco Lim",
        email: "sales@primefb.ph",
        phone: "+63 2 8722-4110",
        category: "fb",
        paymentTerms: "Net 15",
        onTimeRate: 94,
        totalSpend: 285600,
        status: "active",
      },
      {
        id: 12,
        code: "VND-003",
        name: "Budget Amenity Traders Inc.",
        tinTaxId: "007-662-118-000",
        contactPerson: "Rico Tan",
        email: "info@budgettraders.ph",
        phone: "+63 2 8400-9911",
        category: "amenities",
        paymentTerms: "COD",
        onTimeRate: 62,
        totalSpend: 48000,
        status: "blacklisted",
      },
    ],
    requisitions: [
      {
        id: 20,
        code: "PR-2026-0112",
        department: "Housekeeping",
        sourceModule: "Linen & Inventory",
        itemName: "King Duvet Covers 400TC (Pack of 6)",
        sku: "LIN-BED-K1",
        qtyCases: 8,
        conversionFactor: 6,
        lastPaidCost: 4200,
        neededByDate: addDays(today, 3),
        requestedBy: "Exec. Housekeeper",
        approvedBy: "Operations Mgr",
        status: "approved",
      },
      {
        id: 21,
        code: "PR-2026-0113",
        department: "Engineering",
        sourceModule: "Storeroom",
        itemName: "LED Warm Bulbs 9W (Box of 20)",
        sku: "ENG-LED-20",
        qtyCases: 5,
        conversionFactor: 20,
        lastPaidCost: 1850,
        neededByDate: addDays(today, 5),
        requestedBy: "Chief Engineer",
        approvedBy: null,
        status: "submitted",
      },
    ],
    purchaseOrders: [
      {
        id: 30,
        code: "PO-2026-0094",
        vendorId: 10,
        prCode: "PR-2026-0109",
        department: "Housekeeping",
        targetModule: "Linen & Inventory",
        itemName: "Egyptian Bath Towels 600gsm (Case of 12)",
        sku: "LIN-TWL-01",
        qtyOrdered: 10,
        qtyReceived: 0,
        conversionFactor: 12,
        unitCost: 3300,
        lastPaidCost: 3000,
        expectedDeliveryDate: addDays(today, 3),
        createdBy: "Purchasing Officer (Ana)",
        approvedBy: null,
        status: "pending_approval",
      },
      {
        id: 31,
        code: "PO-2026-0091",
        vendorId: 11,
        prCode: "PR-2026-0104",
        department: "F&B",
        targetModule: "POS Services",
        itemName: "Craft Sodas Assorted (Case of 24)",
        sku: "POS-SOD-24",
        qtyOrdered: 12,
        qtyReceived: 7,
        conversionFactor: 24,
        unitCost: 1150,
        lastPaidCost: 1150,
        expectedDeliveryDate: yesterday,
        createdBy: "Purchasing Officer (Ana)",
        approvedBy: "Finance Controller (Ben)",
        status: "partially_received",
      },
      {
        id: 32,
        code: "PO-2026-0095",
        vendorId: 10,
        prCode: "PR-2026-0110",
        department: "Housekeeping",
        targetModule: "Linen & Inventory",
        itemName: "Plush Bathrobes Free Size (Pack of 10)",
        sku: "LIN-RBE-10",
        qtyOrdered: 4,
        qtyReceived: 0,
        conversionFactor: 10,
        unitCost: 5200,
        lastPaidCost: 5200,
        expectedDeliveryDate: addDays(today, 2),
        createdBy: "Purchasing Officer (Ana)",
        approvedBy: "Auto-Approved (≤₱25k)",
        status: "sent",
      },
    ],
    goodsReceipts: [
      {
        id: 40,
        code: "GRN-2026-0210",
        poCode: "PO-2026-0091",
        supplierInvoiceNo: "INV-PB-8841",
        itemName: "Craft Sodas Assorted (Case of 24)",
        sku: "POS-SOD-24",
        qtyAccepted: 7,
        qtyRejected: 1,
        conversionFactor: 24,
        unitsAdded: 168,
        targetModule: "POS Services",
        receivedBy: "Storeroom Clerk (Leo)",
        receivedAt: `${yesterday} 03:40 PM`,
      },
    ],
    storeroomStock: [
      {
        id: 50,
        sku: "POS-SOD-24",
        itemName: "Craft Sodas Assorted (Units)",
        targetModule: "POS Services",
        unitsOnHand: 168,
        unitCost: 48,
      },
      {
        id: 51,
        sku: "LIN-TWL-01",
        itemName: "Egyptian Bath Towels 600gsm (Units)",
        targetModule: "Linen & Inventory",
        unitsOnHand: 36,
        unitCost: 250,
      },
      {
        id: 52,
        sku: "LIN-RBE-10",
        itemName: "Plush Bathrobes (Units)",
        targetModule: "Linen & Inventory",
        unitsOnHand: 22,
        unitCost: 520,
      },
    ],
    stockTransfers: [
      {
        id: 60,
        code: "TRF-2026-0041",
        sku: "POS-SOD-24",
        itemName: "Craft Sodas Assorted (Units)",
        destination: "F&B Mini-Bar & Room Service",
        targetModule: "POS Services",
        qtyIssued: 48,
        issuedBy: "Storeroom Clerk (Leo)",
        issuedAt: `${today} 09:15 AM`,
      },
    ],
  };
}

export function getProcurementStore(): ProcurementMemoryStore {
  if (!globalForProcurement.__hosProcurementStore) {
    globalForProcurement.__hosProcurementStore = buildInitialStore();
  }
  return globalForProcurement.__hosProcurementStore;
}

export async function syncProcurementRecordToDirectus(params: {
  recordType:
    | "low_par_alert"
    | "vendor"
    | "requisition"
    | "purchase_order"
    | "goods_receipt"
    | "storeroom_stock"
    | "stock_transfer";
  code: string;
  status: string;
  payload: Record<string, unknown>;
}): Promise<boolean> {
  if (!API_BASE_URL) return false;
  const base = API_BASE_URL.replace(/\/$/, "");
  const headers = getDirectusHeaders();

  try {
    const existingRes = await fetch(
      `${base}/items/procurement_records_hos?filter[code][_eq]=${encodeURIComponent(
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
          `${base}/items/procurement_records_hos/${existingId}`,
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

    const postRes = await fetch(`${base}/items/procurement_records_hos`, {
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

export async function hydrateProcurementFromDirectus(): Promise<void> {
  const store = getProcurementStore();
  if (store.hydrated || !API_BASE_URL) return;
  const base = API_BASE_URL.replace(/\/$/, "");
  const headers = getDirectusHeaders();

  try {
    const res = await fetch(`${base}/items/procurement_records_hos?limit=250`, {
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
      for (const a of store.lowParAlerts) {
        void syncProcurementRecordToDirectus({
          recordType: "low_par_alert",
          code: a.code,
          status: a.status,
          payload: a as unknown as Record<string, unknown>,
        });
      }
      for (const v of store.vendors) {
        void syncProcurementRecordToDirectus({
          recordType: "vendor",
          code: v.code,
          status: v.status,
          payload: v as unknown as Record<string, unknown>,
        });
      }
      for (const pr of store.requisitions) {
        void syncProcurementRecordToDirectus({
          recordType: "requisition",
          code: pr.code,
          status: pr.status,
          payload: pr as unknown as Record<string, unknown>,
        });
      }
      for (const po of store.purchaseOrders) {
        void syncProcurementRecordToDirectus({
          recordType: "purchase_order",
          code: po.code,
          status: po.status,
          payload: po as unknown as Record<string, unknown>,
        });
      }
      for (const grn of store.goodsReceipts) {
        void syncProcurementRecordToDirectus({
          recordType: "goods_receipt",
          code: grn.code,
          status: "posted",
          payload: grn as unknown as Record<string, unknown>,
        });
      }
      for (const stk of store.storeroomStock) {
        void syncProcurementRecordToDirectus({
          recordType: "storeroom_stock",
          code: `STK-${stk.sku}`,
          status: "active",
          payload: stk as unknown as Record<string, unknown>,
        });
      }
      for (const tr of store.stockTransfers) {
        void syncProcurementRecordToDirectus({
          recordType: "stock_transfer",
          code: tr.code,
          status: "completed",
          payload: tr as unknown as Record<string, unknown>,
        });
      }
      return;
    }

    const lowParAlerts: LowParAlert[] = [];
    const vendors: VendorRecord[] = [];
    const requisitions: PurchaseRequisition[] = [];
    const purchaseOrders: PurchaseOrder[] = [];
    const goodsReceipts: GoodsReceiptRecord[] = [];
    const storeroomStock: StoreroomStockItem[] = [];
    const stockTransfers: StockTransferRecord[] = [];

    for (const row of rows) {
      const p = row.payload;
      if (!p || typeof p !== "object") continue;
      if (row.record_type === "low_par_alert") {
        lowParAlerts.push(p as unknown as LowParAlert);
      } else if (row.record_type === "vendor") {
        vendors.push(p as unknown as VendorRecord);
      } else if (row.record_type === "requisition") {
        requisitions.push(p as unknown as PurchaseRequisition);
      } else if (row.record_type === "purchase_order") {
        purchaseOrders.push(p as unknown as PurchaseOrder);
      } else if (row.record_type === "goods_receipt") {
        goodsReceipts.push(p as unknown as GoodsReceiptRecord);
      } else if (row.record_type === "storeroom_stock") {
        storeroomStock.push(p as unknown as StoreroomStockItem);
      } else if (row.record_type === "stock_transfer") {
        stockTransfers.push(p as unknown as StockTransferRecord);
      }
    }

    if (lowParAlerts.length > 0) store.lowParAlerts = lowParAlerts;
    if (vendors.length > 0) store.vendors = vendors;
    if (requisitions.length > 0) store.requisitions = requisitions;
    if (purchaseOrders.length > 0) store.purchaseOrders = purchaseOrders;
    if (goodsReceipts.length > 0) store.goodsReceipts = goodsReceipts;
    if (storeroomStock.length > 0) store.storeroomStock = storeroomStock;
    if (stockTransfers.length > 0) store.stockTransfers = stockTransfers;
  } catch {
    // Keep memory store when Directus is unreachable
  }
}

export async function buildProcurementSnapshot(): Promise<ProcurementSnapshot> {
  await hydrateProcurementFromDirectus();
  const store = getProcurementStore();
  return {
    todayIso: getManilaDate(),
    autoApproveThreshold: AUTO_APPROVE_THRESHOLD_PHP,
    lowParAlerts: store.lowParAlerts,
    vendors: store.vendors,
    requisitions: store.requisitions,
    purchaseOrders: store.purchaseOrders,
    goodsReceipts: store.goodsReceipts,
    storeroomStock: store.storeroomStock,
    stockTransfers: store.stockTransfers,
  };
}
