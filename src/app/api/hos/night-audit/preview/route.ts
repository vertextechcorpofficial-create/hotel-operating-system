import { NextResponse } from "next/server";
import {
  buildNightAuditSnapshot,
  getManilaTimeLabel,
  getNightAuditAuthActor,
  getNightAuditStore,
  syncNightAuditRecordToDirectus,
} from "@/modules/hotel-operating-system/night-audit/lib/night-audit-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await getNightAuditAuthActor();
  if (!auth.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const snapshot = await buildNightAuditSnapshot();
  return NextResponse.json({ success: true, data: snapshot });
}

export async function POST() {
  const auth = await getNightAuditAuthActor();
  if (!auth.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const store = getNightAuditStore();
  const snapshot = await buildNightAuditSnapshot();

  const logEntry = {
    id: `log-${Date.now()}`,
    time: getManilaTimeLabel(),
    actor: auth.actorName,
    action: "Pre-Audit Dry-Run Scan",
    detail: `Scanned ${snapshot.config.currentBusinessDate}: ${snapshot.openExceptionsCount} open blocker(s), ${snapshot.preview.roomsCount} stays queued.`,
  };
  store.activityLogs.unshift(logEntry);
  void syncNightAuditRecordToDirectus({
    recordType: "audit_log",
    code: logEntry.id,
    status: "logged",
    payload: logEntry as unknown as Record<string, unknown>,
  });

  const updated = await buildNightAuditSnapshot();
  return NextResponse.json({ success: true, data: updated });
}
