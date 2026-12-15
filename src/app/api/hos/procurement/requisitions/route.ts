import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  buildProcurementSnapshot,
  getManilaDate,
  getManilaTimeLabel,
  getProcurementAuthActor,
  getProcurementStore,
  syncProcurementRecordToDirectus,
} from "@/modules/hotel-operating-system/procurement/lib/procurement-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const createPrSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("from_low_par"),
    alertId: z.coerce.number().int().positive(),
  }),
  z.object({
    action: z.literal("manual_pr"),
    department: z.string().trim().min(2).max(60),
    sourceModule: z.string().trim().min(2).max(60),
    itemName: z.string().trim().min(3, "Item name is required.").max(160),
    sku: z
      .string()
      .trim()
      .min(2, "SKU code is required.")
      .max(40)
      .transform((v) => v.toUpperCase()),
    qtyCases: z.coerce.number().int().min(1).max(10000),
    conversionFactor: z.coerce.number().int().min(1).max(1000),
    neededByDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  }),
  z.object({
    action: z.literal("issue_transfer"),
    stockId: z.coerce.number().int().positive(),
    destination: z.string().trim().min(2).max(120),
    qtyIssued: z.coerce.number().int().min(1).max(10000),
  }),
]);

const patchPrSchema = z.object({
  prId: z.coerce.number().int().positive(),
  action: z.enum(["approve", "reject"]).default("approve"),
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
    const parsed = createPrSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid request payload." },
        { status: 400 }
      );
    }

    const store = getProcurementStore();
    const d = parsed.data;

    if (d.action === "issue_transfer") {
      const stock = store.storeroomStock.find((s) => s.id === d.stockId);
      if (!stock) {
        return NextResponse.json(
          { error: "Storeroom item not found." },
          { status: 404 }
        );
      }
      if (d.qtyIssued > stock.unitsOnHand) {
        return NextResponse.json(
          { error: "Insufficient storeroom stock for this transfer." },
          { status: 409 }
        );
      }
      stock.unitsOnHand -= d.qtyIssued;
      const trCode = `TRF-2026-${String(
        42 + store.stockTransfers.length
      ).padStart(4, "0")}`;
      const tr = {
        id: Date.now(),
        code: trCode,
        sku: stock.sku,
        itemName: stock.itemName,
        destination: d.destination,
        targetModule: stock.targetModule,
        qtyIssued: d.qtyIssued,
        issuedBy: auth.actorName,
        issuedAt: getManilaTimeLabel(),
      };
      store.stockTransfers.unshift(tr);
      void syncProcurementRecordToDirectus({
        recordType: "stock_transfer",
        code: tr.code,
        status: "completed",
        payload: tr as unknown as Record<string, unknown>,
      });
      const snapshot = await buildProcurementSnapshot();
      return NextResponse.json(
        { success: true, data: snapshot, transfer: tr },
        { status: 201 }
      );
    }

    if (d.action === "from_low_par") {
      const alert = store.lowParAlerts.find((a) => a.id === d.alertId);
      if (!alert) {
        return NextResponse.json(
          { error: "Low-par alert not found." },
          { status: 404 }
        );
      }
      if (alert.status !== "uncovered") {
        return NextResponse.json(
          { error: "This low-par alert is already covered." },
          { status: 409 }
        );
      }

      alert.status = "covered";
      const prCode = `PR-2026-${String(
        114 + store.requisitions.length
      ).padStart(4, "0")}`;
      const newPr = {
        id: Date.now(),
        code: prCode,
        department: alert.department,
        sourceModule: alert.sourceModule,
        itemName: alert.itemName,
        sku: alert.sku,
        qtyCases: alert.suggestedCases,
        conversionFactor: alert.conversionFactor,
        lastPaidCost: alert.lastPaidCost,
        neededByDate: getManilaDate(new Date(Date.now() + 3 * 86400000)),
        requestedBy: `${auth.actorName} (${alert.sourceModule})`,
        approvedBy: null,
        status: "submitted" as const,
      };
      store.requisitions.unshift(newPr);
      void syncProcurementRecordToDirectus({
        recordType: "requisition",
        code: newPr.code,
        status: newPr.status,
        payload: newPr as unknown as Record<string, unknown>,
      });
      const snapshot = await buildProcurementSnapshot();
      return NextResponse.json(
        { success: true, data: snapshot, requisition: newPr },
        { status: 201 }
      );
    }

    // manual_pr
    const prCode = `PR-2026-${String(
      114 + store.requisitions.length
    ).padStart(4, "0")}`;
    const newPr = {
      id: Date.now(),
      code: prCode,
      department: d.department,
      sourceModule: d.sourceModule,
      itemName: d.itemName,
      sku: d.sku,
      qtyCases: d.qtyCases,
      conversionFactor: d.conversionFactor,
      lastPaidCost: 2000,
      neededByDate: d.neededByDate,
      requestedBy: auth.actorName,
      approvedBy: null,
      status: "submitted" as const,
    };
    store.requisitions.unshift(newPr);
    void syncProcurementRecordToDirectus({
      recordType: "requisition",
      code: newPr.code,
      status: newPr.status,
      payload: newPr as unknown as Record<string, unknown>,
    });

    const snapshot = await buildProcurementSnapshot();
    return NextResponse.json(
      { success: true, data: snapshot, requisition: newPr },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to process requisition." },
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
    const parsed = patchPrSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid requisition ID." },
        { status: 400 }
      );
    }

    const store = getProcurementStore();
    const pr = store.requisitions.find((r) => r.id === parsed.data.prId);
    if (!pr) {
      return NextResponse.json(
        { error: "Purchase requisition not found." },
        { status: 404 }
      );
    }
    if (pr.status !== "submitted") {
      return NextResponse.json(
        { error: "Only submitted requisitions can be approved or rejected." },
        { status: 409 }
      );
    }

    pr.status = parsed.data.action === "approve" ? "approved" : "rejected";
    pr.approvedBy = auth.actorName;
    void syncProcurementRecordToDirectus({
      recordType: "requisition",
      code: pr.code,
      status: pr.status,
      payload: pr as unknown as Record<string, unknown>,
    });

    const snapshot = await buildProcurementSnapshot();
    return NextResponse.json({ success: true, data: snapshot, requisition: pr });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update requisition." },
      { status: 500 }
    );
  }
}
