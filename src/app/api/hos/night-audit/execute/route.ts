import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { computeNightAuditPreview } from "@/modules/hotel-operating-system/night-audit/lib/night-audit-engine";
import {
  buildNightAuditSnapshot,
  getManilaTimeLabel,
  getNightAuditAuthActor,
  getNightAuditStore,
  syncNightAuditRecordToDirectus,
} from "@/modules/hotel-operating-system/night-audit/lib/night-audit-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const executeActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("execute_rollover").optional().default("execute_rollover"),
  }),
  z.object({
    action: z.literal("post_adjustment"),
    reference: z.string().trim().min(2, "Reference is required.").max(160),
    amount: z.coerce
      .number()
      .refine((v) => v !== 0, "Adjustment amount cannot be zero."),
    reason: z.string().trim().min(4, "Audit reason is required.").max(300),
  }),
  z.object({
    action: z.literal("save_policies"),
    vatPct: z.coerce.number().min(0).max(30),
    serviceChargePct: z.coerce.number().min(0).max(25),
    noShowPenaltyFee: z.coerce.number().min(0).max(100000),
    targetCutoff: z.string().regex(/^\d{2}:\d{2}$/),
    flashRecipients: z.string().trim().min(3).max(500),
    autoEmailEnabled: z.boolean(),
  }),
]);

export async function POST(request: NextRequest) {
  const auth = await getNightAuditAuthActor();
  if (!auth.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const raw = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const normalized = raw.action ? raw : { action: "execute_rollover" };
    const parsed = executeActionSchema.safeParse(normalized);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid request payload." },
        { status: 400 }
      );
    }

    const store = getNightAuditStore();
    const d = parsed.data;

    if (d.action === "post_adjustment") {
      const bDate = store.config.currentBusinessDate;
      const entry = {
        id: Date.now(),
        code: `ADJ-${Math.floor(1000 + Math.random() * 9000)}`,
        businessDate: bDate,
        nightAuditId: null,
        kind: "adjustment" as const,
        reference: `${d.reference} — Adj: ${d.reason}`,
        idempotencyKey: null,
        amount: d.amount,
        status: "open" as const,
      };
      store.ledgerEntries.unshift(entry);
      void syncNightAuditRecordToDirectus({
        recordType: "ledger_entry",
        code: entry.code,
        status: entry.status,
        payload: entry as unknown as Record<string, unknown>,
      });
      store.activityLogs.unshift({
        id: `log-${Date.now()}`,
        time: getManilaTimeLabel(),
        actor: auth.actorName,
        action: "Signed Adjustment Posted",
        detail: `${d.reference}: ₱${d.amount.toLocaleString()} on ${bDate} (${d.reason}).`,
      });
      const snapshot = await buildNightAuditSnapshot();
      return NextResponse.json({ success: true, data: snapshot }, { status: 201 });
    }

    if (d.action === "save_policies") {
      store.config.vatPct = d.vatPct;
      store.config.serviceChargePct = d.serviceChargePct;
      store.config.noShowPenaltyFee = d.noShowPenaltyFee;
      store.config.targetCutoff = d.targetCutoff;
      store.config.flashRecipients = d.flashRecipients;
      store.config.autoEmailEnabled = d.autoEmailEnabled;

      void syncNightAuditRecordToDirectus({
        recordType: "property_config",
        code: "PROP-SETTINGS",
        status: "active",
        payload: store.config as unknown as Record<string, unknown>,
      });
      store.activityLogs.unshift({
        id: `log-${Date.now()}`,
        time: getManilaTimeLabel(),
        actor: auth.actorName,
        action: "Audit & Tax Policies Updated",
        detail: `VAT ${d.vatPct}%, Service Charge ${d.serviceChargePct}%, No-Show Fee ₱${d.noShowPenaltyFee.toLocaleString()}.`,
      });
      const snapshot = await buildNightAuditSnapshot();
      return NextResponse.json({ success: true, data: snapshot });
    }

    // execute_rollover
    const bDate = store.config.currentBusinessDate;
    const openBlockers = store.exceptions.filter(
      (e) => e.businessDate === bDate && e.status === "open"
    );
    if (openBlockers.length > 0) {
      return NextResponse.json(
        {
          error: `Rollover blocked: ${openBlockers.length} unresolved exception(s) remain.`,
        },
        { status: 409 }
      );
    }

    const preview = computeNightAuditPreview({
      config: store.config,
      stays: store.stays,
      ledgerEntries: store.ledgerEntries,
    });
    const runId = Date.now();
    let postedCount = 0;

    for (const row of preview.rows) {
      if (!row.alreadyPosted) {
        const chg = {
          id: runId + postedCount + 10,
          code: `CHG-${preview.businessDate}-${row.resItemId}`,
          businessDate: preview.businessDate,
          nightAuditId: runId,
          kind: "room_charge" as const,
          reference: `${row.code} (${row.roomNumber}) — Room + Tax`,
          idempotencyKey: row.idempotencyKey,
          amount: row.tonightTotal,
          status: "locked" as const,
        };
        store.ledgerEntries.unshift(chg);
        void syncNightAuditRecordToDirectus({
          recordType: "ledger_entry",
          code: chg.code,
          status: chg.status,
          payload: chg as unknown as Record<string, unknown>,
        });

        const stay = store.stays.find((s) => s.id === row.id);
        if (stay) {
          stay.currentBalance += row.tonightTotal;
          stay.nightsStayed += 1;
          stay.nightsRemaining = Math.max(0, stay.nightsRemaining - 1);
        }
        postedCount += 1;
      }
    }

    for (const entry of store.ledgerEntries) {
      if (
        entry.businessDate === preview.businessDate &&
        entry.nightAuditId === null
      ) {
        entry.nightAuditId = runId;
        entry.status = "locked";
      }
    }

    const prevRun = store.runs[0];
    const occPct = Number(
      (
        (preview.roomsCount / Math.max(1, store.config.totalInventoryRooms)) *
        100
      ).toFixed(1)
    );
    const adr =
      preview.roomsCount > 0
        ? Math.round(preview.roomRevenueTotal / preview.roomsCount)
        : 0;
    const revpar = Math.round(
      preview.roomRevenueTotal / Math.max(1, store.config.totalInventoryRooms)
    );

    const newRun = {
      id: runId,
      code: `NA-${preview.businessDate}`,
      businessDate: preview.businessDate,
      auditor: auth.actorName,
      completedAt: `${getManilaTimeLabel()} PHT`,
      roomsPostedCount: postedCount,
      roomRevenueTotal: preview.roomRevenueTotal,
      taxTotal: preview.taxTotal,
      incidentalTotal: preview.incidentalTotal,
      paymentsTotal: preview.paymentsTotal,
      occupancyPct: occPct,
      adr,
      revpar,
      mtdRoomRevenue:
        (prevRun?.mtdRoomRevenue ?? 1894000) + preview.roomRevenueTotal,
      ytdRoomRevenue:
        (prevRun?.ytdRoomRevenue ?? 41250000) + preview.roomRevenueTotal,
      paymentMix: { cash: 24, card: 44, paymongo: 32 },
      variance: preview.variance,
    };

    store.runs.unshift(newRun);
    void syncNightAuditRecordToDirectus({
      recordType: "audit_run",
      code: newRun.code,
      status: "completed",
      payload: newRun as unknown as Record<string, unknown>,
    });

    store.config.currentBusinessDate = preview.nextBusinessDate;
    void syncNightAuditRecordToDirectus({
      recordType: "property_config",
      code: "PROP-SETTINGS",
      status: "active",
      payload: store.config as unknown as Record<string, unknown>,
    });

    store.activityLogs.unshift({
      id: `log-${Date.now()}`,
      time: getManilaTimeLabel(),
      actor: auth.actorName,
      action: `Rollover Completed (${bDate} → ${preview.nextBusinessDate})`,
      detail: `Posted ${postedCount} room/tax charge(s), locked prior ledger, and archived Manager Flash Report.`,
    });

    const snapshot = await buildNightAuditSnapshot();
    return NextResponse.json({
      success: true,
      data: snapshot,
      nextBusinessDate: preview.nextBusinessDate,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to execute Night Audit." },
      { status: 500 }
    );
  }
}
