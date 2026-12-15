import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { addDaysIso } from "@/modules/hotel-operating-system/night-audit/lib/night-audit-engine";
import {
  buildNightAuditSnapshot,
  getManilaTimeLabel,
  getNightAuditAuthActor,
  getNightAuditStore,
  syncNightAuditRecordToDirectus,
} from "@/modules/hotel-operating-system/night-audit/lib/night-audit-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const resolveSchema = z.object({
  exceptionId: z.coerce.number().int().positive(),
  action: z.enum([
    "shift_closed",
    "marked_no_show_with_fee",
    "marked_no_show",
    "extended_stay",
    "checked_out",
    "acknowledged",
  ]),
});

export async function POST(request: NextRequest) {
  const auth = await getNightAuditAuthActor();
  if (!auth.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = resolveSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid exception payload." },
        { status: 400 }
      );
    }

    const store = getNightAuditStore();
    const exc = store.exceptions.find((e) => e.id === parsed.data.exceptionId);
    if (!exc) {
      return NextResponse.json(
        { error: "Exception record not found." },
        { status: 404 }
      );
    }
    if (exc.status === "resolved") {
      return NextResponse.json(
        { error: "Exception is already resolved." },
        { status: 409 }
      );
    }

    const bDate = store.config.currentBusinessDate;
    exc.status = "resolved";
    exc.resolutionAction = parsed.data.action;
    exc.resolvedAt = new Date().toISOString();

    if (parsed.data.action === "marked_no_show_with_fee") {
      const feeEntry = {
        id: Date.now(),
        code: `NSF-${Math.floor(100 + Math.random() * 900)}`,
        businessDate: bDate,
        nightAuditId: null,
        kind: "no_show_fee" as const,
        reference: `${exc.referenceId} — No-Show Penalty`,
        idempotencyKey: `NSF:${bDate}:${exc.referenceId}`,
        amount: store.config.noShowPenaltyFee,
        status: "open" as const,
      };
      store.ledgerEntries.unshift(feeEntry);
      void syncNightAuditRecordToDirectus({
        recordType: "ledger_entry",
        code: feeEntry.code,
        status: feeEntry.status,
        payload: feeEntry as unknown as Record<string, unknown>,
      });
    } else if (
      parsed.data.action === "extended_stay" &&
      exc.stayRecordId
    ) {
      const stay = store.stays.find((s) => s.id === exc.stayRecordId);
      if (stay) {
        stay.checkOutDate = addDaysIso(bDate, 1);
        stay.nightsRemaining += 1;
      }
    } else if (
      parsed.data.action === "checked_out" &&
      exc.stayRecordId
    ) {
      const stay = store.stays.find((s) => s.id === exc.stayRecordId);
      if (stay) {
        stay.status = "checked_out";
      }
    }

    void syncNightAuditRecordToDirectus({
      recordType: "audit_exception",
      code: exc.code,
      status: exc.status,
      payload: exc as unknown as Record<string, unknown>,
    });

    store.activityLogs.unshift({
      id: `log-${Date.now()}`,
      time: getManilaTimeLabel(),
      actor: auth.actorName,
      action: `Resolved ${exc.exceptionType.replace("_", " ")}`,
      detail: `${exc.referenceId} → ${parsed.data.action.replaceAll("_", " ")}.`,
    });

    const snapshot = await buildNightAuditSnapshot();
    return NextResponse.json({ success: true, data: snapshot });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to resolve exception." },
      { status: 500 }
    );
  }
}
