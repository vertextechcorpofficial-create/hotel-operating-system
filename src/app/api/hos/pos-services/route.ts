import { NextResponse } from "next/server";
import { z } from "zod";
import {
  canManageCatalog,
  canSubmitPos,
  formatPhp,
  getManilaDateString,
  getManilaTimestampString,
  SERVICE_CHARGE_RATE,
} from "@/modules/hotel-operating-system/pos-services/lib/pos-engine";
import {
  API_BASE_URL,
  fetchDirectusLiveRoomsAndShift,
  fetchDirectusPosCatalog,
  fetchDirectusPosOrders,
  findDirectusPosCatalogBySku,
  getAuthActor,
  getDirectusHeaders,
  getPosStore,
  mapDirectusPosCatalogRow,
  mapDirectusPosOrderRow,
  postChargeToGuestChargesHos,
  syncDirectusPosCatalogItem,
  toDirectusPosCatalogPayload,
  toDirectusPosOrderPayload,
} from "@/modules/hotel-operating-system/pos-services/lib/pos-store";
import type {
  PosCategory,
  PosRole,
  ServiceOrder,
} from "@/modules/hotel-operating-system/pos-services/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const roleEnum = z.enum([
  "Front Desk / F&B",
  "Kitchen / Runner",
  "Manager / Supervisor",
  "QA Auditor",
]);

const categoryEnum = z.enum([
  "Room Service Meals",
  "Mini-Bar",
  "Amenities & Extra Bed",
  "Spa & Wellness",
  "Laundry & Valet",
  "Airport Transfers",
]);

const postSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("submit_order"),
    role: roleEnum,
    settlementType: z.enum(["room", "cash"]),
    roomCode: z.string().trim().max(40).optional(),
    cashPaymentMode: z.enum(["Cash", "GCash", "Card"]).optional(),
    cashWalkIn: z.boolean().optional(),
    cashGuestName: z
      .string()
      .trim()
      .max(120)
      .refine(
        (v) => !v.trim() || (/[A-Za-z]{2,}/.test(v) && !/(.)\1{5,}/.test(v)),
        "Guest name must include meaningful letters."
      )
      .optional(),
    notes: z
      .string()
      .trim()
      .max(240)
      .refine(
        (v) => !v.trim() || (/[A-Za-z]{2,}/.test(v) && !/(.)\1{5,}/.test(v)),
        "Delivery notes must include meaningful words."
      )
      .optional(),
    items: z
      .array(
        z.object({
          sku: z.string().trim().min(1).max(40),
          qty: z.number().int().min(1).max(99),
        })
      )
      .min(1),
  }),
  z.object({
    action: z.literal("save_catalog_item"),
    role: roleEnum,
    editSku: z.string().trim().max(40).optional(),
    name: z
      .string()
      .trim()
      .min(2, "Item name must be at least 2 characters.")
      .max(120)
      .refine(
        (v) => /[A-Za-z]{2,}/.test(v) && !/(.)\1{5,}/.test(v),
        "Item name must include meaningful words (not only numbers)."
      ),
    category: categoryEnum,
    price: z.number().positive().max(500000),
    tracked: z.boolean(),
    stock: z.number().int().min(0).max(100000).nullable(),
    active: z.boolean(),
  }),
  z.object({
    action: z.literal("toggle_catalog_active"),
    role: roleEnum,
    sku: z.string().trim().min(1).max(40),
  }),
  z.object({
    action: z.literal("toggle_shift"),
    role: roleEnum,
  }),
]);

export async function GET() {
  const actor = await getAuthActor();
  if (!actor) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  const store = getPosStore();
  const [liveCat, liveOrders, liveEnv] = await Promise.all([
    fetchDirectusPosCatalog(actor.token),
    fetchDirectusPosOrders(actor.token),
    fetchDirectusLiveRoomsAndShift(actor.token),
  ]);

  const orders = liveOrders.ok ? liveOrders.orders : store.orders;
  const derivedShiftEntries = liveOrders.ok
    ? orders
        .filter(
          (o) =>
            o.settlementType === "cash" &&
            o.status !== "Cancelled" &&
            o.status !== "Voided"
        )
        .map((o, idx) => ({
          id: o.ledgerRef || `SL-${5001 + idx}`,
          orderId: o.id,
          guest: o.guestName,
          paymentMode: o.paymentMode,
          description: `POS Immediate Settlement (${o.items
            .map((i) => `${i.qty}x ${i.name}`)
            .join(", ")} + 10% SC)`,
          amount: Math.round(
            o.items.reduce((s, i) => s + i.qty * i.unitPrice, 0) * 1.1
          ),
          timestamp: o.createdAt,
          isReversal: false,
        }))
    : store.shiftEntries;

  const derivedFolioItems = liveOrders.ok
    ? orders
        .filter(
          (o) =>
            o.settlementType === "room" &&
            o.status !== "Cancelled" &&
            o.status !== "Voided"
        )
        .map((o, idx) => ({
          id: o.ledgerRef || `FI-${9001 + idx}`,
          orderId: o.id,
          folioId: o.folioId || `RES-${o.room}`,
          room: o.room,
          guest: o.guestName,
          description: `POS Room Charge (${o.items
            .map((i) => `${i.qty}x ${i.name}`)
            .join(", ")} + 10% SC)`,
          amount: Math.round(
            o.items.reduce((s, i) => s + i.qty * i.unitPrice, 0) * 1.1
          ),
          timestamp: o.createdAt,
          isReversal: false,
        }))
    : store.folioItems;

  return NextResponse.json({
    success: true,
    data: {
      businessDate: getManilaDateString(),
      shiftState: liveEnv.shiftState ?? store.shiftState,
      rooms: liveEnv.rooms ?? store.rooms,
      catalog: liveCat.ok ? liveCat.items : store.catalog,
      orders,
      folioItems: derivedFolioItems,
      shiftEntries: derivedShiftEntries,
    },
  });
}

export async function POST(request: Request) {
  const actor = await getAuthActor();
  if (!actor) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { success: false, error: "Invalid JSON payload" },
      { status: 400 }
    );
  }

  const parsed = postSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        success: false,
        error: parsed.error.issues[0]?.message || "Invalid input",
      },
      { status: 400 }
    );
  }

  const store = getPosStore();
  const ts = getManilaTimestampString();
  const payload = parsed.data;
  const role = payload.role as PosRole;

  if (payload.action === "submit_order") {
    if (!canSubmitPos(role)) {
      return NextResponse.json(
        {
          success: false,
          error: "Kitchen / Runner role is read-only in POS.",
        },
        { status: 403 }
      );
    }

    const [liveCat, liveOrders, liveEnv] = await Promise.all([
      fetchDirectusPosCatalog(actor.token),
      fetchDirectusPosOrders(actor.token),
      fetchDirectusLiveRoomsAndShift(actor.token),
    ]);
    const activeCatalog = liveCat.ok ? liveCat.items : store.catalog;
    const activeOrders = liveOrders.ok ? liveOrders.orders : store.orders;

    const qtyBySku = new Map<string, number>();
    for (const line of payload.items) {
      qtyBySku.set(line.sku, (qtyBySku.get(line.sku) ?? 0) + line.qty);
    }

    const snapshotItems = [];
    for (const line of payload.items) {
      const cat = activeCatalog.find((c) => c.sku === line.sku);
      if (!cat || !cat.active) {
        return NextResponse.json(
          {
            success: false,
            error: `Catalog item ${line.sku} is inactive or unavailable.`,
          },
          { status: 400 }
        );
      }
      const totalRequestedQty = qtyBySku.get(line.sku) ?? line.qty;
      if (cat.tracked && (cat.stock ?? 0) < totalRequestedQty) {
        return NextResponse.json(
          {
            success: false,
            error: `Insufficient stock for ${cat.name} (${cat.stock ?? 0} left, requested ${totalRequestedQty}).`,
          },
          { status: 400 }
        );
      }
      snapshotItems.push({
        sku: cat.sku,
        name: cat.name,
        qty: line.qty,
        unitPrice: cat.price,
      });
    }

    const subtotal = snapshotItems.reduce(
      (sum, i) => sum + i.unitPrice * i.qty,
      0
    );
    const serviceCharge =
      Math.round(subtotal * SERVICE_CHARGE_RATE * 100) / 100;
    const total = subtotal + serviceCharge;
    const candidateId = `ORD-2612-${String(activeOrders.length + 1).padStart(
      3,
      "0"
    )}`;
    const orderId = activeOrders.some((o) => o.id === candidateId)
      ? `ORD-2612-${Date.now().toString().slice(-4)}`
      : candidateId;
    const descSummary = snapshotItems
      .map((i) => `${i.qty}x ${i.name}`)
      .join(", ");

    let targetRoom = "Walk-in";
    let targetGuest = "";
    let targetFolioId: string | null = null;
    let paymentMode = "";
    let ledgerRef = "";

    if (payload.settlementType === "room") {
      const liveEnv = await fetchDirectusLiveRoomsAndShift(actor.token);
      const activeRooms = liveEnv.rooms ?? store.rooms;
      const roomObj = activeRooms.find((r) => r.room === payload.roomCode);
      if (!roomObj || !roomObj.canPost || !roomObj.folioId) {
        return NextResponse.json(
          {
            success: false,
            error:
              roomObj?.blockReason ||
              "Cannot post charge: selected room is blocked or invalid.",
          },
          { status: 400 }
        );
      }
      targetRoom = roomObj.room;
      targetGuest = roomObj.guest;
      targetFolioId = roomObj.folioId;
      paymentMode = `Folio #${roomObj.folioId}`;
      ledgerRef = `FI-${9001 + store.folioItems.length}`;

      store.folioItems.unshift({
        id: ledgerRef,
        folioId: roomObj.folioId,
        room: roomObj.room,
        orderId,
        description: `POS Order (${descSummary} + 10% SC)`,
        amount: total,
        timestamp: ts,
        isReversal: false,
      });

      const chargeSync = await postChargeToGuestChargesHos(
        actor.token,
        `POS Order ${orderId} (${descSummary})`,
        total,
        roomObj.numericReservationId
      );
      if (!chargeSync.ok) {
        return NextResponse.json(
          {
            success: false,
            error: chargeSync.error || "Failed to post charge to guest folio.",
          },
          { status: 502 }
        );
      }
    } else {
      const activeShiftOpen = liveEnv.shiftState
        ? liveEnv.shiftState.isOpen
        : store.shiftState.isOpen;
      if (!activeShiftOpen) {
        return NextResponse.json(
          {
            success: false,
            error: "Blocked: No open Shift Ledger for logged-in cashier.",
          },
          { status: 400 }
        );
      }
      paymentMode = payload.cashPaymentMode || "Cash";
      if (payload.cashWalkIn !== false) {
        targetGuest = payload.cashGuestName?.trim() || "Walk-in Guest";
        targetRoom = "Walk-in";
      } else {
        targetGuest = payload.cashGuestName?.trim() || "In-House Guest";
        targetRoom = payload.roomCode || "In-House";
      }
      ledgerRef = `SL-${5001 + store.shiftEntries.length}`;

      store.shiftEntries.unshift({
        id: ledgerRef,
        orderId,
        guest: targetGuest,
        paymentMode,
        description: `POS Immediate Settlement (${descSummary} + 10% SC)`,
        amount: total,
        timestamp: ts,
        isReversal: false,
      });
    }

    for (const line of snapshotItems) {
      const cat = activeCatalog.find((c) => c.sku === line.sku);
      if (cat && cat.tracked && cat.stock !== null) {
        cat.stock = Math.max(0, cat.stock - line.qty);
        if (liveCat.ok) {
          const rowId = liveCat.rowIdsBySku.get(cat.sku);
          if (rowId !== undefined) {
            await syncDirectusPosCatalogItem(rowId, cat, actor.token);
          }
        }
      }
    }

    const newOrder: ServiceOrder = {
      id: orderId,
      createdAt: ts,
      settlementType: payload.settlementType,
      paymentMode,
      folioId: targetFolioId,
      room: targetRoom,
      guestName: targetGuest,
      items: snapshotItems,
      subtotal,
      serviceCharge,
      total,
      notes: payload.notes?.trim() || "Standard delivery.",
      status: "Ordered",
      ledgerRef,
      reversalRef: null,
      auditLog: [
        {
          timestamp: ts,
          actor: role,
          action:
            payload.settlementType === "room"
              ? "Posted to Room Folio"
              : `Settled (${paymentMode})`,
          detail: `Created ${orderId} for ${formatPhp(
            total
          )} (Ledger Ref: ${ledgerRef}).`,
        },
      ],
    };

    if (liveOrders.ok && API_BASE_URL) {
      const res = await fetch(`${API_BASE_URL}/items/pos_orders_hos`, {
        method: "POST",
        headers: getDirectusHeaders(actor.token),
        body: JSON.stringify(toDirectusPosOrderPayload(newOrder)),
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        return NextResponse.json(
          {
            success: false,
            error: `Directus save failed (${res.status}): ${errText || res.statusText}`,
          },
          { status: 502 }
        );
      }
      const createdJson = (await res.json().catch(() => null)) as {
        data?: Record<string, unknown>;
      } | null;
      const saved = createdJson?.data
        ? mapDirectusPosOrderRow(createdJson.data, 0)
        : newOrder;
      return NextResponse.json({
        success: true,
        message: `Order ${saved.id} confirmed (${formatPhp(total)}).`,
        data: saved,
      });
    }

    store.orders.unshift(newOrder);
    return NextResponse.json({
      success: true,
      message: `Order ${orderId} confirmed (${formatPhp(total)}).`,
      data: newOrder,
    });
  }

  if (payload.action === "save_catalog_item") {
    if (!canManageCatalog(role)) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Catalog management requires Manager / Supervisor or QA Auditor role.",
        },
        { status: 403 }
      );
    }

    if (payload.editSku) {
      const liveMatch = await findDirectusPosCatalogBySku(
        payload.editSku,
        actor.token
      );
      const existing =
        liveMatch?.item ?? store.catalog.find((c) => c.sku === payload.editSku);
      if (!existing) {
        return NextResponse.json(
          { success: false, error: "Catalog item not found" },
          { status: 404 }
        );
      }
      const oldPrice = existing.price;
      existing.name = payload.name;
      existing.category = payload.category as PosCategory;
      existing.price = payload.price;
      existing.tracked = payload.tracked;
      existing.stock = payload.tracked ? (payload.stock ?? 0) : null;
      existing.active = payload.active;

      if (liveMatch) {
        const synced = await syncDirectusPosCatalogItem(
          liveMatch.rowId,
          existing,
          actor.token
        );
        if (!synced.ok) {
          return NextResponse.json(
            { success: false, error: synced.error },
            { status: 502 }
          );
        }
      }

      return NextResponse.json({
        success: true,
        message:
          oldPrice !== payload.price
            ? `Updated ${existing.name} to ${formatPhp(
                payload.price
              )}. Existing orders retain historical price (${formatPhp(
                oldPrice
              )}).`
            : `Updated ${existing.name} in Service Catalog.`,
        data: existing,
      });
    }

    const liveCat = await fetchDirectusPosCatalog(actor.token);
    const activeCatalog = liveCat.ok ? liveCat.items : store.catalog;
    const candidateSku = `SRV-${String(activeCatalog.length + 1).padStart(3, "0")}`;
    const newSku = activeCatalog.some((c) => c.sku === candidateSku)
      ? `SRV-${Date.now().toString().slice(-4)}`
      : candidateSku;
    const created = {
      sku: newSku,
      name: payload.name,
      category: payload.category as PosCategory,
      price: payload.price,
      tracked: payload.tracked,
      stock: payload.tracked ? (payload.stock ?? 20) : null,
      active: payload.active,
    };

    if (liveCat.ok && API_BASE_URL) {
      const res = await fetch(`${API_BASE_URL}/items/pos_catalog_hos`, {
        method: "POST",
        headers: getDirectusHeaders(actor.token),
        body: JSON.stringify(toDirectusPosCatalogPayload(created)),
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        return NextResponse.json(
          {
            success: false,
            error: `Directus save failed (${res.status}): ${errText || res.statusText}`,
          },
          { status: 502 }
        );
      }
      const createdJson = (await res.json().catch(() => null)) as {
        data?: Record<string, unknown>;
      } | null;
      const saved = createdJson?.data
        ? mapDirectusPosCatalogRow(createdJson.data, 0)
        : created;
      return NextResponse.json({
        success: true,
        message: `Added ${saved.name} (${saved.sku}) to Service Catalog.`,
        data: saved,
      });
    }

    store.catalog.unshift(created);
    return NextResponse.json({
      success: true,
      message: `Added ${payload.name} (${newSku}) to Service Catalog.`,
      data: created,
    });
  }

  if (payload.action === "toggle_catalog_active") {
    if (!canManageCatalog(role)) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Catalog management requires Manager / Supervisor or QA Auditor role.",
        },
        { status: 403 }
      );
    }
    const liveMatch = await findDirectusPosCatalogBySku(
      payload.sku,
      actor.token
    );
    const item =
      liveMatch?.item ?? store.catalog.find((c) => c.sku === payload.sku);
    if (!item) {
      return NextResponse.json(
        { success: false, error: "Catalog item not found" },
        { status: 404 }
      );
    }
    item.active = !item.active;
    if (liveMatch) {
      const synced = await syncDirectusPosCatalogItem(
        liveMatch.rowId,
        item,
        actor.token
      );
      if (!synced.ok) {
        return NextResponse.json(
          { success: false, error: synced.error },
          { status: 502 }
        );
      }
    }
    return NextResponse.json({
      success: true,
      message: `${item.name} marked ${item.active ? "Active" : "Inactive"}.`,
      data: item,
    });
  }

  // toggle_shift
  if (API_BASE_URL) {
    try {
      const headers = getDirectusHeaders(actor.token);
      const openRes = await fetch(
        `${API_BASE_URL}/items/shifts_hos?filter[status][_eq]=Open&sort=-id&limit=1&fields=id,opened_at`,
        { headers, cache: "no-store" }
      );
      if (openRes.ok) {
        const openJson = (await openRes.json()) as {
          data?: Array<{ id: number; opened_at?: string }>;
        };
        const active = openJson.data?.[0];
        if (active) {
          await fetch(`${API_BASE_URL}/items/shifts_hos/${active.id}`, {
            method: "PATCH",
            headers,
            body: JSON.stringify({
              status: "Closed",
              closed_at: new Date().toISOString(),
            }),
          });
          store.shiftState.id = `SHF-${active.id}`;
          store.shiftState.cashier = `Front Desk Shift #${active.id}`;
          store.shiftState.isOpen = false;
          return NextResponse.json({
            success: true,
            isOpen: false,
            message: `Shift SHF-${active.id} is now CLOSED. Immediate Cash POS settlement is blocked.`,
          });
        }

        const createShiftRes = await fetch(`${API_BASE_URL}/items/shifts_hos`, {
          method: "POST",
          headers: getDirectusHeaders(),
          body: JSON.stringify({
            user_id: actor.userId,
            starting_cash: 0,
            status: "Open",
            opened_at: new Date().toISOString().slice(0, 19),
          }),
        });
        if (!createShiftRes.ok) {
          const errText = await createShiftRes.text().catch(() => "");
          return NextResponse.json(
            {
              success: false,
              error: `Failed to open shift in Directus (${createShiftRes.status}): ${errText}`,
            },
            { status: 502 }
          );
        }
        const createdJson = (await createShiftRes.json()) as {
          data?: { id?: number; opened_at?: string };
        };
        const newId = createdJson.data?.id ?? Date.now();
        store.shiftState = {
          id: `SHF-${newId}`,
          cashier: `Front Desk Shift #${newId}`,
          isOpen: true,
          openedAt: createdJson.data?.opened_at
            ? new Date(createdJson.data.opened_at).toLocaleString("en-PH", {
                hour12: false,
              })
            : getManilaDateString(),
        };
        store.shiftEntries = [];
        return NextResponse.json({
          success: true,
          isOpen: true,
          message: `Shift SHF-${newId} is now OPEN. Immediate Cash POS enabled.`,
        });
      }
    } catch {
      // Fall back to in-memory shift toggle below
    }
  }

  store.shiftState.isOpen = !store.shiftState.isOpen;
  if (store.shiftState.isOpen) {
    store.shiftEntries = [];
  }
  return NextResponse.json({
    success: true,
    isOpen: store.shiftState.isOpen,
    message: store.shiftState.isOpen
      ? `Shift ${store.shiftState.id} is now OPEN. Immediate Cash POS enabled.`
      : `Shift ${store.shiftState.id} is now CLOSED. Immediate Cash POS settlement is blocked.`,
  });
}
