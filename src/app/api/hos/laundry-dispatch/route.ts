import { NextResponse } from "next/server";
import { z } from "zod";
import {
  GARMENT_CATALOG,
  canRoleCreateLaundryOrder,
} from "@/modules/hotel-operating-system/laundry-dispatch/lib/laundry-engine";
import {
  API_BASE_URL,
  fetchDirectusLaundryOrders,
  getAuthActor,
  getDirectusHeaders,
  getLaundryStore,
  getManilaBusinessDate,
  getManilaTimestamp,
  mapDirectusLaundryRow,
  toDirectusLaundryPayload,
} from "@/modules/hotel-operating-system/laundry-dispatch/lib/laundry-store";
import type {
  LaundryCategory,
  LaundryChannel,
  LaundryOrder,
  LaundryRole,
  LaundryTier,
} from "@/modules/hotel-operating-system/laundry-dispatch/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const createOrderSchema = z.object({
  role: z
    .enum([
      "Laundry Supervisor",
      "Valet Runner",
      "Front Desk Supervisor",
      "Revenue Manager",
      "Sales Manager",
      "System Admin",
    ])
    .default("Laundry Supervisor"),
  category: z.enum(["VALET", "LINEN"]),
  tier: z.enum(["Standard", "Express"]),
  roomOrDept: z.string().trim().min(2).max(120),
  channel: z.enum(["Internal", "Outsourced"]),
  garmentName: z
    .string()
    .trim()
    .min(2, "Garment / item name must be at least 2 characters.")
    .max(120)
    .refine(
      (v) => /[A-Za-z]{2,}/.test(v) && !/(.)\1{5,}/.test(v),
      "Garment / item name must include meaningful words."
    ),
  qty: z.coerce.number().int().min(1).max(200),
  damageNotes: z
    .string()
    .trim()
    .max(300)
    .refine(
      (v) => !v.trim() || (/[A-Za-z]{2,}/.test(v) && !/(.)\1{5,}/.test(v)),
      "Notes must include meaningful words."
    )
    .optional(),
});

async function probeDirectusCollection(
  collection: string
): Promise<"live" | "fallback"> {
  if (!API_BASE_URL) return "fallback";
  try {
    const res = await fetch(`${API_BASE_URL}/items/${collection}?limit=1`, {
      headers: getDirectusHeaders(),
      cache: "no-store",
      signal: AbortSignal.timeout(2500),
    });
    return res.ok ? "live" : "fallback";
  } catch {
    return "fallback";
  }
}

async function fetchDirectusLinenSync(): Promise<
  Array<{ item: string; clean: number; soiled: number; inWash: number }> | null
> {
  if (!API_BASE_URL) return null;
  try {
    const res = await fetch(
      `${API_BASE_URL}/items/linen_inventory_hos?limit=100&filter[category][_eq]=Linens&sort=sku`,
      {
        headers: getDirectusHeaders(),
        cache: "no-store",
        signal: AbortSignal.timeout(4000),
      }
    );
    if (!res.ok) return null;
    const json = (await res.json()) as {
      data?: Array<{
        name?: string;
        clean_stock?: number;
        soiled_stock?: number;
      }>;
    };
    const rows = Array.isArray(json.data) ? json.data : [];
    if (rows.length === 0) return null;
    return rows.map((r) => ({
      item: String(r.name || "Linen"),
      clean: Number(r.clean_stock ?? 0),
      soiled: Number(r.soiled_stock ?? 0),
      inWash: Number(r.soiled_stock ?? 0),
    }));
  } catch {
    return null;
  }
}

export async function GET() {
  const auth = await getAuthActor();
  if (!auth.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const store = getLaundryStore();
  const [liveOrders, directusChargesMode, liveLinenStock] = await Promise.all([
    fetchDirectusLaundryOrders(),
    probeDirectusCollection("guest_charges_hos"),
    fetchDirectusLinenSync(),
  ]);

  return NextResponse.json({
    success: true,
    data: {
      orders: liveOrders.ok ? liveOrders.orders : store.orders,
      vendorBatches: store.vendorBatches,
      linenStock: liveLinenStock ?? store.linenStock,
      folios: store.folios,
      checkoutAlert: store.checkoutAlert,
      meta: {
        businessDate: getManilaBusinessDate(),
        directusLaundryMode: liveOrders.ok ? "live" : "fallback",
        directusChargesMode,
      },
    },
  });
}

export async function POST(request: Request) {
  const auth = await getAuthActor();
  if (!auth.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = createOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed.", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const input = parsed.data;
  if (!canRoleCreateLaundryOrder(input.role as LaundryRole)) {
    return NextResponse.json(
      {
        error: `Role "${input.role}" is not permitted to create laundry tickets.`,
      },
      { status: 403 }
    );
  }

  const catalogItem = GARMENT_CATALOG.find(
    (g) => g.key === input.garmentName
  );
  if (!catalogItem) {
    return NextResponse.json(
      { error: "Selected garment or linen item is invalid." },
      { status: 400 }
    );
  }

  const store = getLaundryStore();
  const liveOrders = await fetchDirectusLaundryOrders();
  const existingOrders = liveOrders.ok ? liveOrders.orders : store.orders;
  const candidateId = `LND-${store.nextOrderNum++}`;
  const newId = existingOrders.some((o) => o.id === candidateId)
    ? `LND-${Date.now().toString().slice(-4)}`
    : candidateId;
  const initialStatus =
    input.channel === "Outsourced" ? "Outsourced" : "Collected";

  const newOrder: LaundryOrder = {
    id: newId,
    category: input.category as LaundryCategory,
    roomOrDept: input.roomOrDept,
    tier: input.tier as LaundryTier,
    channel: input.channel as LaundryChannel,
    vendorBatchId:
      input.channel === "Outsourced"
        ? store.vendorBatches[0]?.id || "VND-BATCH-19"
        : undefined,
    slaRemainingMins: input.tier === "Express" ? 240 : 1440,
    status: initialStatus,
    billedToFolio: false,
    damageNotes:
      input.damageNotes && input.damageNotes.length > 0
        ? input.damageNotes
        : "Inspected at collection; no pre-existing damage.",
    items: [
      {
        name: catalogItem.key,
        service: input.category === "LINEN" ? "Bulk Wash" : "Valet Service",
        qty: input.qty,
        unitPrice: input.category === "LINEN" ? 0 : catalogItem.unitPrice,
      },
    ],
    auditLogs: [
      {
        timestamp: getManilaTimestamp(),
        actor: `${input.role} (${auth.actorName})`,
        action: "Created Tagged Ticket",
        prev: "—",
        next: initialStatus,
      },
    ],
  };

  if (liveOrders.ok && API_BASE_URL) {
    const res = await fetch(`${API_BASE_URL}/items/laundry_orders_hos`, {
      method: "POST",
      headers: getDirectusHeaders(),
      body: JSON.stringify(toDirectusLaundryPayload(newOrder)),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      return NextResponse.json(
        { error: `Directus save failed (${res.status}): ${errText || res.statusText}` },
        { status: 502 }
      );
    }
    const createdJson = (await res.json().catch(() => null)) as {
      data?: Record<string, unknown>;
    } | null;
    const saved = createdJson?.data
      ? mapDirectusLaundryRow(createdJson.data, 0)
      : newOrder;

    return NextResponse.json(
      {
        success: true,
        data: saved,
        message: `Created tagged ticket ${saved.id} for ${saved.roomOrDept}.`,
      },
      { status: 201 }
    );
  }

  store.orders.unshift(newOrder);
  return NextResponse.json(
    {
      success: true,
      data: newOrder,
      message: `Created tagged ticket ${newOrder.id} for ${newOrder.roomOrDept}.`,
    },
    { status: 201 }
  );
}
