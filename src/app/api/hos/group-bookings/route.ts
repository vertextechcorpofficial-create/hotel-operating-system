import { NextResponse } from "next/server";
import { z } from "zod";
import { canRoleTransitionPreArrival } from "@/modules/hotel-operating-system/group-bookings/lib/group-engine";
import {
  API_BASE_URL,
  fetchDirectusGroupBlocks,
  getAuthActor,
  getDirectusHeaders,
  getGroupStore,
  getManilaBusinessDate,
  getManilaTimestamp,
  mapDirectusGroupBlockRow,
  toDirectusGroupBlockPayload,
} from "@/modules/hotel-operating-system/group-bookings/lib/group-store";
import type {
  GroupBlock,
  GroupBlockStatus,
  GroupRole,
} from "@/modules/hotel-operating-system/group-bookings/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const createBlockSchema = z.object({
  role: z.enum(["Manager", "Supervisor", "Accounting"]).default("Manager"),
  name: z.string().min(2).max(160),
  status: z
    .enum(["Inquiry", "Tentative Hold", "Definite / Confirmed"])
    .default("Definite / Confirmed"),
  allottedRooms: z.coerce.number().int().min(5).max(500),
  negotiatedRate: z.coerce.number().min(500).max(500000),
  roomTypeMix: z.string().min(1).max(160),
  depositPaid: z.coerce.number().min(0).max(10000000),
  arrivalDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  departureDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  cutoffDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  routingRule: z.string().min(1).max(200),
});

export async function GET() {
  const auth = await getAuthActor();
  if (!auth.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const store = getGroupStore();
  const today = getManilaBusinessDate();
  const live = await fetchDirectusGroupBlocks(today);

  return NextResponse.json({
    success: true,
    data: {
      groupBlocks: live.ok ? live.groupBlocks : store.groupBlocks,
      folioPostings: store.folioPostings,
      meta: {
        businessDate: today,
        directusGroupsMode: live.ok ? "live" : "fallback",
      },
    },
  });
}

export async function POST(request: Request) {
  const auth = await getAuthActor();
  if (!auth.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = createBlockSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed.", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const input = parsed.data;
  if (!canRoleTransitionPreArrival(input.role as GroupRole)) {
    return NextResponse.json(
      {
        error:
          "Permission Denied: Only Sales / Reservations Managers can create new group blocks.",
      },
      { status: 403 }
    );
  }

  if (input.arrivalDate >= input.departureDate) {
    return NextResponse.json(
      { error: "Departure date must be after arrival date." },
      { status: 400 }
    );
  }

  const store = getGroupStore();
  const live = await fetchDirectusGroupBlocks(input.arrivalDate);
  const existingBlocks = live.ok ? live.groupBlocks : store.groupBlocks;
  const candidateId = `GRP-2026-${String(existingBlocks.length + 1).padStart(2, "0")}`;
  const blockCode = existingBlocks.some((b) => b.id === candidateId)
    ? `GRP-2026-${Date.now().toString().slice(-4)}`
    : candidateId;

  const newBlock: GroupBlock = {
    id: blockCode,
    name: input.name.trim(),
    status: input.status as GroupBlockStatus,
    arrivalDate: input.arrivalDate,
    departureDate: input.departureDate,
    cutoffDate: input.cutoffDate,
    allottedRooms: input.allottedRooms,
    roomTypeMix: input.roomTypeMix.trim(),
    depositPaid: input.depositPaid,
    negotiatedRate: input.negotiatedRate,
    routingRule: input.routingRule,
    masterFolioTotal: 0,
    incidentalFolioTotal: 0,
    auditLogs: [
      {
        timestamp: getManilaTimestamp(),
        actor: `${input.role} (${auth.actorName})`,
        action: "Created Group Block",
        reason: `Held ${input.allottedRooms} rooms (${input.status})`,
      },
    ],
    roomingList: [],
  };

  if (live.ok && API_BASE_URL) {
    const res = await fetch(`${API_BASE_URL}/items/group_blocks_hos`, {
      method: "POST",
      headers: getDirectusHeaders(),
      body: JSON.stringify(toDirectusGroupBlockPayload(newBlock)),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      return NextResponse.json(
        { error: `Directus save failed (${res.status}): ${errText || res.statusText}` },
        { status: 502 }
      );
    }
    const createdJson = (await res.json().catch(() => null)) as {
      data?: Record<string, unknown>;
    } | null;
    const saved = createdJson?.data
      ? mapDirectusGroupBlockRow(createdJson.data, input.arrivalDate, 0)
      : newBlock;
    return NextResponse.json({ success: true, data: saved }, { status: 201 });
  }

  store.groupBlocks.unshift(newBlock);
  return NextResponse.json({ success: true, data: newBlock }, { status: 201 });
}
