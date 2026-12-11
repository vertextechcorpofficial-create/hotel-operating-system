import { NextResponse } from "next/server";
import { z } from "zod";
import {
  canCancelOrdered,
  canVoidAfterPrep,
  formatPhp,
  getManilaTimestampString,
  ORDER_FLOW,
} from "@/modules/hotel-operating-system/pos-services/lib/pos-engine";
import {
  fetchDirectusPosCatalog,
  findDirectusPosOrderByCode,
  getAuthActor,
  getPosStore,
  postChargeToGuestChargesHos,
  syncDirectusPosCatalogItem,
  syncDirectusPosOrder,
} from "@/modules/hotel-operating-system/pos-services/lib/pos-store";
import type {
  PosRole,
  ServiceOrderStatus,
} from "@/modules/hotel-operating-system/pos-services/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const roleEnum = z.enum([
  "Front Desk / F&B",
  "Kitchen / Runner",
  "Manager / Supervisor",
  "QA Auditor",
]);

const patchSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("advance"),
    role: roleEnum,
    targetStatus: z.enum([
      "Ordered",
      "Preparing",
      "Out for Delivery",
      "Delivered to Room",
    ]),
  }),
  z.object({
    action: z.literal("cancel_or_void"),
    role: roleEnum,
    targetAction: z.enum(["Cancelled", "Voided"]),
    reason: z
      .string()
      .trim()
      .min(2)
      .max(240)
      .refine(
        (v) => /[A-Za-z]{2,}/.test(v) && !/(.)\1{5,}/.test(v),
        "Reason must contain meaningful words without repeated spam characters."
      ),
  }),
]);

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getAuthActor();
  if (!actor) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  const { id } = await context.params;
  const store = getPosStore();
  const liveMatch = await findDirectusPosOrderByCode(id, actor.token);
  const order = liveMatch?.order ?? store.orders.find((o) => o.id === id);
  if (!order) {
    return NextResponse.json(
      { success: false, error: "Service order not found" },
      { status: 404 }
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

  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        success: false,
        error: parsed.error.issues[0]?.message || "Invalid input",
      },
      { status: 400 }
    );
  }

  const ts = getManilaTimestampString();
  const payload = parsed.data;
  const role = payload.role as PosRole;

  if (payload.action === "advance") {
    const currentIdx = ORDER_FLOW.indexOf(order.status);
    const targetIdx = ORDER_FLOW.indexOf(
      payload.targetStatus as ServiceOrderStatus
    );
    if (currentIdx === -1 || targetIdx !== currentIdx + 1) {
      return NextResponse.json(
        { success: false, error: "Invalid status transition blocked." },
        { status: 400 }
      );
    }

    order.status = payload.targetStatus;
    order.auditLog.push({
      timestamp: ts,
      actor: role,
      action: `Status → ${payload.targetStatus}`,
      detail: `Progressed from ${ORDER_FLOW[currentIdx]} to ${payload.targetStatus}.`,
    });

    if (liveMatch) {
      const synced = await syncDirectusPosOrder(
        liveMatch.rowId,
        order,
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
      message: `${order.id} updated to "${payload.targetStatus}".`,
      data: order,
    });
  }

  // cancel_or_void
  if (order.status === "Cancelled" || order.status === "Voided") {
    return NextResponse.json(
      {
        success: false,
        error: `Order ${order.id} is already "${order.status}" and cannot be reversed again.`,
      },
      { status: 409 }
    );
  }
  if (payload.targetAction === "Cancelled" && order.status !== "Ordered") {
    return NextResponse.json(
      {
        success: false,
        error: `Order ${order.id} is already "${order.status}". Use Voided instead of Cancelled once preparation starts.`,
      },
      { status: 409 }
    );
  }
  if (payload.targetAction === "Voided" && !canVoidAfterPrep(role)) {
    return NextResponse.json(
      {
        success: false,
        error:
          "Supervisor approval required to void orders after preparation.",
      },
      { status: 403 }
    );
  }
  if (payload.targetAction === "Cancelled" && !canCancelOrdered(role)) {
    return NextResponse.json(
      { success: false, error: "Role not authorized to cancel orders." },
      { status: 403 }
    );
  }

  let revId = "";
  if (order.settlementType === "room" && order.folioId) {
    revId = `REV-${9001 + store.folioItems.length}`;
    store.folioItems.unshift({
      id: revId,
      folioId: order.folioId,
      room: order.room,
      orderId: order.id,
      description: `${payload.targetAction.toUpperCase()} REVERSAL: ${order.id} (${payload.reason})`,
      amount: -order.total,
      timestamp: ts,
      isReversal: true,
    });
    const resIdFromFolio = order.folioId.startsWith("RES-")
      ? Number(order.folioId.slice(4)) || null
      : null;
    const chargeSync = await postChargeToGuestChargesHos(
      actor.token,
      `${payload.targetAction.toUpperCase()} REVERSAL: ${order.id} (${payload.reason})`,
      -order.total,
      resIdFromFolio
    );
    if (!chargeSync.ok) {
      return NextResponse.json(
        {
          success: false,
          error: chargeSync.error || "Failed to post reversal to guest folio.",
        },
        { status: 502 }
      );
    }
  } else {
    revId = `REV-SL-${5001 + store.shiftEntries.length}`;
    store.shiftEntries.unshift({
      id: revId,
      orderId: order.id,
      guest: order.guestName,
      paymentMode: `${order.paymentMode} Refund`,
      description: `${payload.targetAction.toUpperCase()} REFUND: ${order.id} (${payload.reason})`,
      amount: -order.total,
      timestamp: ts,
      isReversal: true,
    });
  }

  if (payload.targetAction === "Cancelled") {
    const liveCat = await fetchDirectusPosCatalog(actor.token);
    const activeCatalog = liveCat.ok ? liveCat.items : store.catalog;
    for (const line of order.items) {
      const cat = activeCatalog.find((c) => c.sku === line.sku);
      if (cat && cat.tracked && cat.stock !== null) {
        cat.stock += line.qty;
        if (liveCat.ok) {
          const rowId = liveCat.rowIdsBySku.get(cat.sku);
          if (rowId !== undefined) {
            await syncDirectusPosCatalogItem(rowId, cat, actor.token);
          }
        }
      }
    }
  }

  order.status = payload.targetAction;
  order.reversalRef = revId;
  order.auditLog.push({
    timestamp: ts,
    actor: role,
    action: `${payload.targetAction} & Reversed`,
    detail: `Reason: ${payload.reason}. Reversing entry ${revId} (-${formatPhp(
      order.total
    )}).`,
  });

  if (liveMatch) {
    const synced = await syncDirectusPosOrder(
      liveMatch.rowId,
      order,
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
    message: `${order.id} marked ${payload.targetAction}. Reversal ${revId} posted.`,
    data: order,
  });
}
