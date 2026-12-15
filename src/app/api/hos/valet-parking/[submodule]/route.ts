import { NextResponse } from "next/server";
import { fee, PAGES, type PageKey } from "@/modules/hotel-operating-system/valet-parking/data";
import {
  getAuthActor,
  getValetWorkspace,
} from "@/modules/hotel-operating-system/valet-parking/lib/valet-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ submodule: string }> },
) {
  const auth = await getAuthActor();
  if (!auth.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { submodule } = await params;
  if (!Object.hasOwn(PAGES, submodule)) {
    return NextResponse.json({ error: "Unknown valet submodule." }, { status: 404 });
  }

  const { source, data } = await getValetWorkspace(auth.token);
  const open = data.tickets.filter((t) => t.status !== "checked_out");
  const key = submodule as PageKey;

  switch (key) {
    case "lot-map":
      return NextResponse.json({
        success: true,
        source,
        submodule: key,
        zones: data.zones,
        occupied: open,
      });
    case "check-in":
      return NextResponse.json({
        success: true,
        source,
        submodule: key,
        zones: data.zones.filter((z) => z.active !== false),
        stays: data.stays.filter((s) => s.status === "Checked In"),
      });
    case "tickets":
      return NextResponse.json({
        success: true,
        source,
        submodule: key,
        tickets: open,
        zones: data.zones,
      });
    case "retrieval": {
      const queue = open
        .filter((t) => t.status === "retrieval_requested")
        .sort((a, b) => (a.requestedAt ?? 0) - (b.requestedAt ?? 0));
      return NextResponse.json({
        success: true,
        source,
        submodule: key,
        queue,
        parked: open.filter((t) => t.status === "parked"),
      });
    }
    case "billing":
      return NextResponse.json({
        success: true,
        source,
        submodule: key,
        items: open
          .filter((t) => t.rate !== "complimentary")
          .map((t) => {
            const z = data.zones.find((x) => x.id === t.zone);
            return { ...t, calculatedAmount: t.amount ?? (z ? fee(t, z) : 0) };
          }),
      });
    case "reports": {
      const overnight = data.tickets.filter((t) => t.rate === "overnight_folio");
      const captureRate = Math.round(
        (overnight.filter((t) => t.settled).length / (overnight.length || 1)) * 100,
      );
      return NextResponse.json({
        success: true,
        source,
        submodule: key,
        captureRate,
        tickets: data.tickets,
        zones: data.zones,
        logs: data.logs,
      });
    }
    case "custody-log":
      return NextResponse.json({
        success: true,
        source,
        submodule: key,
        logs: data.logs,
      });
    case "alerts":
      return NextResponse.json({
        success: true,
        source,
        submodule: key,
        stays: data.stays,
        openTickets: open,
        zones: data.zones,
      });
    default:
      return NextResponse.json({ success: true, source, submodule: key, data });
  }
}
