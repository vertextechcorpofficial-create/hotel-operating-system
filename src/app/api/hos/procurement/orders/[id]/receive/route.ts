import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  buildProcurementSnapshot,
  getManilaTimeLabel,
  getProcurementAuthActor,
  getProcurementStore,
  syncProcurementRecordToDirectus,
} from "@/modules/hotel-operating-system/procurement/lib/procurement-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const receiveSchema = z.object({
  supplierInvoiceNo: z
    .string()
    .trim()
    .min(2, "Supplier invoice/DR number is required.")
    .max(80),
  qtyAccepted: z.coerce.number().int().min(1),
  qtyRejected: z.coerce.number().int().min(0).default(0),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await getProcurementAuthActor();
  if (!auth.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const poId = Number(id);
  if (!Number.isInteger(poId) || poId <= 0) {
    return NextResponse.json({ error: "Invalid PO ID." }, { status: 400 });
  }

  try {
    const body = await request.json();
    const parsed = receiveSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid GRN payload." },
        { status: 400 }
      );
    }

    const store = getProcurementStore();
    const po = store.purchaseOrders.find((p) => p.id === poId);
    if (!po) {
      return NextResponse.json(
        { error: "Purchase Order not found." },
        { status: 404 }
      );
    }
    if (po.status !== "sent" && po.status !== "partially_received") {
      return NextResponse.json(
        { error: "Only sent or partially received POs can be received." },
        { status: 409 }
      );
    }

    const remaining = po.qtyOrdered - po.qtyReceived;
    if (parsed.data.qtyAccepted > remaining) {
      return NextResponse.json(
        {
          error: `Accepted quantity cannot exceed remaining ordered quantity (${remaining}).`,
        },
        { status: 400 }
      );
    }

    po.qtyReceived += parsed.data.qtyAccepted;
    po.status =
      po.qtyReceived >= po.qtyOrdered ? "received" : "partially_received";

    const unitsAdded = parsed.data.qtyAccepted * po.conversionFactor;
    const grnCode = `GRN-2026-${String(
      211 + store.goodsReceipts.length
    ).padStart(4, "0")}`;

    const grn = {
      id: Date.now(),
      code: grnCode,
      poCode: po.code,
      supplierInvoiceNo: parsed.data.supplierInvoiceNo,
      itemName: po.itemName,
      sku: po.sku,
      qtyAccepted: parsed.data.qtyAccepted,
      qtyRejected: parsed.data.qtyRejected,
      conversionFactor: po.conversionFactor,
      unitsAdded,
      targetModule: po.targetModule,
      receivedBy: auth.actorName,
      receivedAt: getManilaTimeLabel(),
    };
    store.goodsReceipts.unshift(grn);

    const existingStock = store.storeroomStock.find((s) => s.sku === po.sku);
    if (existingStock) {
      existingStock.unitsOnHand += unitsAdded;
    } else {
      store.storeroomStock.push({
        id: Date.now() + 2,
        sku: po.sku,
        itemName: po.itemName,
        targetModule: po.targetModule,
        unitsOnHand: unitsAdded,
        unitCost: Math.round(po.unitCost / Math.max(1, po.conversionFactor)),
      });
    }

    if (po.status === "received") {
      const lp = store.lowParAlerts.find((a) => a.sku === po.sku);
      if (lp) lp.status = "replenished";
    }

    void syncProcurementRecordToDirectus({
      recordType: "purchase_order",
      code: po.code,
      status: po.status,
      payload: po as unknown as Record<string, unknown>,
    });
    void syncProcurementRecordToDirectus({
      recordType: "goods_receipt",
      code: grn.code,
      status: "committed",
      payload: grn as unknown as Record<string, unknown>,
    });

    const snapshot = await buildProcurementSnapshot();
    return NextResponse.json(
      { success: true, data: snapshot, grn },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to commit GRN." },
      { status: 500 }
    );
  }
}
