import { NextResponse } from "next/server";
import {
  buildNightAuditSnapshot,
  getNightAuditAuthActor,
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
