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
  getAuthActor,
  getPosStore,
  postChargeToGuestChargesHos,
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
    cashGuestName: z.string().trim().max(120).optional(),
    notes: z.string().trim().max(240).optional(),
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
    name: z.string().trim().min(2).max(120),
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
  return NextResponse.json({
    success: true,
    data: {
      businessDate: getManilaDateString(),
      shiftState: store.shiftState,
      rooms: store.rooms,
      catalog: store.catalog,
      orders: store.orders,
      folioItems: store.folioItems,
      shiftEntries: store.shiftEntries,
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

    const snapshotItems = [];
    for (const line of payload.items) {
      const cat = store.catalog.find((c) => c.sku === line.sku);
      if (!cat || !cat.active) {
        return NextResponse.json(
          {
            success: false,
            error: `Catalog item ${line.sku} is inactive or unavailable.`,
          },
          { status: 400 }
        );
      }
      if (cat.tracked && (cat.stock ?? 0) < line.qty) {
        return NextResponse.json(
          {
            success: false,
            error: `Insufficient stock for ${cat.name} (${cat.stock ?? 0} left).`,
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
    const orderId = `ORD-2612-${String(store.orders.length + 1).padStart(
      3,
      "0"
    )}`;
    const descSummary = snapshotItems
      .map((i) => `${i.qty}x ${i.name}`)
      .join(", ");

    let targetRoom = "Walk-in";
    let targetGuest = "";
    let targetFolioId: string | null = null;
    let paymentMode = "";
    let ledgerRef = "";

    if (payload.settlementType === "room") {
      const roomObj = store.rooms.find((r) => r.room === payload.roomCode);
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

      await postChargeToGuestChargesHos(
        actor.token,
        `POS Order ${orderId} (${descSummary})`,
        total
      );
    } else {
      if (!store.shiftState.isOpen) {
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

    snapshotItems.forEach((line) => {
      const cat = store.catalog.find((c) => c.sku === line.sku);
      if (cat && cat.tracked && cat.stock !== null) {
        cat.stock = Math.max(0, cat.stock - line.qty);
      }
    });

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
      const existing = store.catalog.find((c) => c.sku === payload.editSku);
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

    const newSku = `SRV-${String(store.catalog.length + 1).padStart(3, "0")}`;
    const created = {
      sku: newSku,
      name: payload.name,
      category: payload.category as PosCategory,
      price: payload.price,
      tracked: payload.tracked,
      stock: payload.tracked ? (payload.stock ?? 20) : null,
      active: payload.active,
    };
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
    const item = store.catalog.find((c) => c.sku === payload.sku);
    if (!item) {
      return NextResponse.json(
        { success: false, error: "Catalog item not found" },
        { status: 404 }
      );
    }
    item.active = !item.active;
    return NextResponse.json({
      success: true,
      message: `${item.name} marked ${item.active ? "Active" : "Inactive"}.`,
      data: item,
    });
  }

  // toggle_shift
  store.shiftState.isOpen = !store.shiftState.isOpen;
  return NextResponse.json({
    success: true,
    isOpen: store.shiftState.isOpen,
    message: store.shiftState.isOpen
      ? `Shift ${store.shiftState.id} is now OPEN. Immediate Cash POS enabled.`
      : `Shift ${store.shiftState.id} is now CLOSED. Immediate Cash POS settlement is blocked.`,
  });
}
