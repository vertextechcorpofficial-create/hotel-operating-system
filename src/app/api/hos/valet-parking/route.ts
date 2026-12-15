import { NextResponse } from "next/server";
import { getAuthActor, getValetWorkspace } from "@/modules/hotel-operating-system/valet-parking/lib/valet-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/hos/valet-parking: the whole workspace. Changes go through the zones and tickets routes, never a full upload. */
export async function GET() {
  const auth = await getAuthActor();
  if (!auth.authenticated) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const res = await getValetWorkspace();
  return NextResponse.json({ success: true, ...res });
}
