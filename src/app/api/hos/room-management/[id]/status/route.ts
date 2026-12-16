import { NextResponse } from "next/server";
import { z } from "zod";
import { validateMeaningfulReason } from "@/modules/hotel-operating-system/room-management/lib/room-ops-engine";
import {
  getAuthActor,
  getRoomOpsStore,
  getRoomOpsWorkspace,
  pushRoomOpsAudit,
  syncDirectusRoomPatch,
} from "@/modules/hotel-operating-system/room-management/lib/room-ops-store";

import { isOccupied, maintenanceHold } from "@/app/api/hos/maintenance-engineering/_lib";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const patchSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("toggle_clean"),
  }),
  z.object({
    action: z.literal("place_ooo"),
    reason: z.string().trim().min(3).max(200),
    oooUntil: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
  }),
  z.object({
    action: z.literal("release_ooo"),
  }),
]);

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await getAuthActor();
  if (!auth.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const roomId = Number(id);
  if (!Number.isInteger(roomId) || roomId <= 0) {
    return NextResponse.json({ error: "Invalid room ID." }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid status update payload." },
      { status: 400 }
    );
  }

  const store = getRoomOpsStore();
  if (store.rooms.length === 0) {
    await getRoomOpsWorkspace(auth.token);
  }
  const room = store.rooms.find((r) => r.id === roomId);
  if (!room) {
    return NextResponse.json({ error: "Room not found." }, { status: 404 });
  }

  const input = parsed.data;

  if (input.action === "place_ooo" || input.action === "release_ooo") {
    const tickets = await maintenanceHold(room.id);
    if (tickets) {
      return NextResponse.json(
        { error: `Blocked by Maintenance (${tickets}). Close the work order there.` },
        { status: 409 }
      );
    }
  }

  if (input.action === "toggle_clean") {
    const nextClean = room.cleanStatus === "Clean" ? "Dirty" : "Clean";
    const nextHkId = nextClean === "Clean" ? 1 : 2;
    room.cleanStatus = nextClean;
    room.housekeepingStatusId = nextHkId;
    store.roomOverrides[room.id] = {
      ...store.roomOverrides[room.id],
      cleanStatus: nextClean,
      housekeepingStatusId: nextHkId,
    };
    await syncDirectusRoomPatch(
      room.id,
      { housekeeping_status_id: nextHkId },
      auth.token
    );
    pushRoomOpsAudit(room, "housekeeping_updated", nextClean, auth.actorName);
  } else if (input.action === "place_ooo") {
    // Same reservation check as Maintenance; skipped if Directus cannot answer.
    if (room.stay || (await isOccupied(room.id, room.operationalStatusId).catch(() => room.operationalStatusId === 2))) {
      return NextResponse.json(
        {
          error:
            "Cannot place an Occupied room Out of Order until guest is checked out or transferred.",
        },
        { status: 409 }
      );
    }
    const reasonCheck = validateMeaningfulReason(input.reason, "OOO Reason");
    if (!reasonCheck.ok) {
      return NextResponse.json({ error: reasonCheck.error }, { status: 400 });
    }
    if (
      input.oooUntil &&
      (input.oooUntil < "2025-01-01" || input.oooUntil > "2028-12-31")
    ) {
      return NextResponse.json(
        { error: "Expected release date must be between 2025 and 2028." },
        { status: 400 }
      );
    }

    room.isOoo = true;
    room.oooReason = input.reason.trim();
    room.oooUntil = input.oooUntil || null;
    room.operationalStatusId = 5;
    store.roomOverrides[room.id] = {
      ...store.roomOverrides[room.id],
      isOoo: true,
      oooReason: room.oooReason,
      oooUntil: room.oooUntil,
      operationalStatusId: 5,
    };
    await syncDirectusRoomPatch(
      room.id,
      { operational_status_id: 5 },
      auth.token
    );
    // Sent separately so the status still saves if these fields do not exist yet.
    await syncDirectusRoomPatch(
      room.id,
      { is_ooo: true, ooo_reason: room.oooReason, ooo_until: room.oooUntil },
      auth.token
    );
    pushRoomOpsAudit(room, "ooo_placed", room.oooReason, auth.actorName);
  } else if (input.action === "release_ooo") {
    room.isOoo = false;
    room.oooReason = null;
    room.oooUntil = null;
    room.operationalStatusId = 1;
    store.roomOverrides[room.id] = {
      ...store.roomOverrides[room.id],
      isOoo: false,
      oooReason: null,
      oooUntil: null,
      operationalStatusId: 1,
    };
    await syncDirectusRoomPatch(
      room.id,
      { operational_status_id: 1 },
      auth.token
    );
    await syncDirectusRoomPatch(
      room.id,
      { is_ooo: false, ooo_reason: null, ooo_until: null },
      auth.token
    );
    pushRoomOpsAudit(room, "ooo_released", "Returned to service", auth.actorName);
  }

  const data = await getRoomOpsWorkspace(auth.token);
  return NextResponse.json({ success: true, data });
}
