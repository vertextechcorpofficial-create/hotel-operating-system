import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  AUTO_APPROVE_THRESHOLD_PHP,
  computePoFinancials,
} from "@/modules/hotel-operating-system/procurement/lib/procurement-engine";
import {
  buildProcurementSnapshot,
  getProcurementAuthActor,
  getProcurementStore,
  syncProcurementRecordToDirectus,
} from "@/modules/hotel-operating-system/procurement/lib/procurement-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const approveSchema = z.object({
  approverName: z.string().trim().min(2, "Approving officer is required.").max(120),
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
    const parsed = approveSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid approval payload." },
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
    if (po.status !== "pending_approval") {
      return NextResponse.json(
        { error: "PO is not awaiting approval." },
        { status: 409 }
      );
    }

    const fin = computePoFinancials(po);
    if (
      fin.total > AUTO_APPROVE_THRESHOLD_PHP &&
      po.createdBy === parsed.data.approverName
    ) {
      return NextResponse.json(
        {
          error: `Segregation of Duties Violation: "${parsed.data.approverName}" created ${po.code} (₱${fin.total.toLocaleString()} > ₱${AUTO_APPROVE_THRESHOLD_PHP.toLocaleString()}) and cannot approve their own PO.`,
        },
        { status: 403 }
      );
    }

    po.status = "approved";
    po.approvedBy = parsed.data.approverName;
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
      { error: err instanceof Error ? err.message : "Failed to approve PO." },
      { status: 500 }
    );
  }
}
