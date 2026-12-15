import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { AUTO_APPROVE_THRESHOLD_PHP } from "@/modules/hotel-operating-system/procurement/lib/procurement-engine";
import {
  buildProcurementSnapshot,
  getProcurementAuthActor,
  getProcurementStore,
  syncProcurementRecordToDirectus,
} from "@/modules/hotel-operating-system/procurement/lib/procurement-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const createPoSchema = z.object({
  prId: z.coerce.number().int().positive().nullable().optional(),
  vendorId: z.coerce.number().int().positive(),
  createdBy: z.string().trim().min(2).max(120),
  department: z.string().trim().min(2).max(60).default("Housekeeping"),
  targetModule: z.string().trim().min(2).max(60).default("Linen & Inventory"),
  itemName: z.string().trim().min(3, "Item name is required.").max(160),
  sku: z
    .string()
    .trim()
    .min(2, "SKU code is required.")
    .max(40)
    .transform((v) => v.toUpperCase()),
  qtyOrdered: z.coerce.number().int().min(1).max(10000),
  unitCost: z.coerce.number().positive(),
  conversionFactor: z.coerce.number().int().min(1).max(1000),
  lastPaidCost: z.coerce.number().min(0).default(0),
  expectedDeliveryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

const dispatchPoSchema = z.object({
  poId: z.coerce.number().int().positive(),
});

export async function GET() {
  const auth = await getProcurementAuthActor();
  if (!auth.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const snapshot = await buildProcurementSnapshot();
  return NextResponse.json({ success: true, data: snapshot });
}

export async function POST(request: NextRequest) {
  const auth = await getProcurementAuthActor();
  if (!auth.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = createPoSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid PO payload." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const store = getProcurementStore();
    const vendor = store.vendors.find((v) => v.id === d.vendorId);
    if (!vendor) {
      return NextResponse.json({ error: "Vendor not found." }, { status: 404 });
    }
    if (vendor.status === "blacklisted") {
      return NextResponse.json(
        {
          error: `Vendor "${vendor.name}" is blacklisted and cannot be selected for new Purchase Orders.`,
        },
        { status: 403 }
      );
    }

    let prCode: string | null = null;
    if (d.prId) {
      const pr = store.requisitions.find((r) => r.id === d.prId);
      if (pr) {
        pr.status = "converted";
        prCode = pr.code;
        void syncProcurementRecordToDirectus({
          recordType: "requisition",
          code: pr.code,
          status: pr.status,
          payload: pr as unknown as Record<string, unknown>,
        });
      }
    }

    const total = Math.round(d.qtyOrdered * d.unitCost * 1.12);
    const needsApproval = total > AUTO_APPROVE_THRESHOLD_PHP;
    const poCode = `PO-2026-${String(
      96 + store.purchaseOrders.length
    ).padStart(4, "0")}`;

    const newPo = {
      id: Date.now(),
      code: poCode,
      vendorId: d.vendorId,
      prCode,
      department: d.department,
      targetModule: d.targetModule,
      itemName: d.itemName,
      sku: d.sku,
      qtyOrdered: d.qtyOrdered,
      qtyReceived: 0,
      conversionFactor: d.conversionFactor,
      unitCost: d.unitCost,
      lastPaidCost: d.lastPaidCost,
      expectedDeliveryDate: d.expectedDeliveryDate,
      createdBy: d.createdBy,
      approvedBy: needsApproval ? null : "Auto-Approved (≤₱25k)",
      status: needsApproval
        ? ("pending_approval" as const)
        : ("approved" as const),
    };

    store.purchaseOrders.unshift(newPo);
    void syncProcurementRecordToDirectus({
      recordType: "purchase_order",
      code: newPo.code,
      status: newPo.status,
      payload: newPo as unknown as Record<string, unknown>,
    });

    const snapshot = await buildProcurementSnapshot();
    return NextResponse.json(
      { success: true, data: snapshot, purchaseOrder: newPo },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create PO." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await getProcurementAuthActor();
  if (!auth.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = dispatchPoSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid PO ID." }, { status: 400 });
    }

    const store = getProcurementStore();
    const po = store.purchaseOrders.find((p) => p.id === parsed.data.poId);
    if (!po) {
      return NextResponse.json(
        { error: "Purchase Order not found." },
        { status: 404 }
      );
    }
    if (po.status !== "approved") {
      return NextResponse.json(
        { error: "Only approved Purchase Orders can be dispatched." },
        { status: 409 }
      );
    }

    po.status = "sent";
    void syncProcurementRecordToDirectus({
      recordType: "purchase_order",
      code: po.code,
      status: po.status,
      payload: po as unknown as Record<string, unknown>,
    });

    const snapshot = await buildProcurementSnapshot();
    return NextResponse.json({ success: true, data: snapshot, purchaseOrder: po });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to dispatch PO." },
      { status: 500 }
    );
  }
}
