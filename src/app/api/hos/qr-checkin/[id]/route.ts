import { NextResponse } from "next/server";
import { z } from "zod";
import { getNextTicketStatus } from "@/modules/hotel-operating-system/qr-checkin/lib/qr-engine";
import {
  getAuthActor,
  getQrFallbackStore,
  getQrWorkspace,
  persistDirectusPortalTicket,
  pushQrAuditLog,
  syncDirectusReservationAndRoom,
  syncDirectusTokenRecord,
} from "@/modules/hotel-operating-system/qr-checkin/lib/qr-store";
import {
  getRoomOpsStore,
  pushRoomOpsAudit,
} from "@/modules/hotel-operating-system/room-management/lib/room-ops-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const patchSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("complete_checkin"),
    roomNumber: z.string().trim().min(1).max(20),
    idType: z.string().trim().min(2).max(60),
    idLast4: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9]{4}$/, "ID Last 4 must be 4 alphanumeric characters."),
    idVerified: z.literal(true),
  }),
  z.object({
    action: z.literal("queue_early_arrival"),
  }),
  z.object({
    action: z.literal("upgrade_room"),
    targetRoomNumber: z.string().trim().min(1).max(20),
  }),
  z.object({
    action: z.literal("checkout"),
  }),
  z.object({
    action: z.literal("advance_ticket"),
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
  const targetId = decodeURIComponent(id || "").trim();
  if (!targetId) {
    return NextResponse.json({ error: "Missing target ID." }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    const firstErr =
      Object.values(parsed.error.flatten().fieldErrors).flat()[0] ||
      "Invalid update payload.";
    return NextResponse.json({ error: firstErr }, { status: 400 });
  }

  const input = parsed.data;
  const store = getQrFallbackStore();

  if (input.action === "advance_ticket") {
    const ticket = store.dispatchTickets.find((t) => t.id === targetId);
    if (!ticket) {
      return NextResponse.json(
        { error: `Ticket ${targetId} not found.` },
        { status: 404 }
      );
    }
    const next = getNextTicketStatus(ticket.status);
    if (!next) {
      return NextResponse.json(
        { error: "Ticket is already resolved." },
        { status: 409 }
      );
    }
    ticket.status = next;
    await persistDirectusPortalTicket(ticket, undefined, auth.token);
    pushQrAuditLog(
      "Dispatch Update",
      `${ticket.id} (Room ${ticket.room}) transitioned to "${next}".`,
      auth.actorName
    );
    const workspace = await getQrWorkspace(auth.token);
    return NextResponse.json({ success: true, data: workspace });
  }

  const res = store.reservations.find((r) => r.id === targetId);
  if (!res) {
    return NextResponse.json(
      { error: `Reservation ${targetId} not found.` },
      { status: 404 }
    );
  }

  if (input.action === "queue_early_arrival") {
    if (res.status !== "Confirmed/Arriving") {
      return NextResponse.json(
        { error: "Only arriving reservations can be queued for early arrival." },
        { status: 409 }
      );
    }
    res.earlyQueued = true;
    store.localOverrides[res.id] = {
      ...store.localOverrides[res.id],
      earlyQueued: true,
    };
    pushQrAuditLog(
      "Early-Arrival Queue",
      `${res.guestName} (${res.id}) added to priority turnover queue for ${res.roomType}.`,
      auth.actorName
    );
    const workspace = await getQrWorkspace(auth.token);
    return NextResponse.json({ success: true, data: workspace });
  }

  if (input.action === "upgrade_room") {
    if (res.status !== "Confirmed/Arriving") {
      return NextResponse.json(
        { error: "Only arriving reservations can receive an arrival upgrade." },
        { status: 409 }
      );
    }
    const room = store.roomsInventory.find(
      (rm) =>
        rm.number === input.targetRoomNumber &&
        rm.status === "Inspected / Clean"
    );
    if (!room) {
      return NextResponse.json(
        { error: `Room ${input.targetRoomNumber} is not Inspected / Clean.` },
        { status: 409 }
      );
    }
    const oldType = res.roomType;
    res.roomType = room.type;
    res.earlyQueued = false;
    store.localOverrides[res.id] = {
      ...store.localOverrides[res.id],
      roomType: room.type,
      earlyQueued: false,
    };
    pushQrAuditLog(
      "Complimentary Upgrade",
      `${res.guestName} (${res.id}) upgraded from ${oldType} → ${room.type} (Clean Room ${room.number}).`,
      auth.actorName
    );
    const workspace = await getQrWorkspace(auth.token);
    return NextResponse.json({ success: true, data: workspace });
  }

  if (input.action === "complete_checkin") {
    if (res.status !== "Confirmed/Arriving") {
      return NextResponse.json(
        { error: `Reservation ${res.id} is already ${res.status}.` },
        { status: 409 }
      );
    }
    const room = store.roomsInventory.find(
      (rm) => rm.number === input.roomNumber && rm.status === "Inspected / Clean"
    );
    if (!room) {
      return NextResponse.json(
        {
          error: `Room ${input.roomNumber} is not available as Inspected / Clean.`,
        },
        { status: 409 }
      );
    }

    const opsStore = getRoomOpsStore();
    const opsRoom = opsStore.rooms.find(
      (r) => r.roomNumber === input.roomNumber
    );
    const opsOverride = opsRoom ? opsStore.roomOverrides[opsRoom.id] : undefined;
    if (
      opsOverride?.isOoo === true ||
      (opsOverride?.isOoo === undefined && opsRoom?.isOoo === true)
    ) {
      return NextResponse.json(
        {
          error: `Room ${input.roomNumber} is marked Out of Order (OOO) and cannot be checked in.`,
        },
        { status: 409 }
      );
    }

    res.status = "Checked In";
    res.expressStep = "Checked In";
    res.assignedRoom = room.number;
    res.earlyQueued = false;
    room.status = "Occupied";
    store.localOverrides[res.id] = {
      ...store.localOverrides[res.id],
      status: "Checked In",
      expressStep: "Checked In",
      assignedRoom: room.number,
      earlyQueued: false,
    };

    if (opsRoom) {
      opsStore.roomOverrides[opsRoom.id] = {
        ...opsStore.roomOverrides[opsRoom.id],
        operationalStatusId: 2,
        housekeepingStatusId: 1,
      };
      opsRoom.operationalStatusId = 2;
      opsRoom.housekeepingStatusId = 1;
      opsRoom.cleanStatus = "Clean";
      pushRoomOpsAudit(
        { id: opsRoom.id, roomNumber: opsRoom.roomNumber },
        "check_in",
        `${res.guestName} (${res.id}) checked in via QR Express Check-In.`,
        auth.actorName
      );
    }

    await Promise.all([
      syncDirectusTokenRecord(res, auth.actorName, auth.token),
      syncDirectusReservationAndRoom(res, room, "checkin", auth.token),
    ]);
    pushQrAuditLog(
      "Express Check-In",
      `${res.guestName} (${res.id}) ID verified (${input.idType} ···${input.idLast4}) & checked into Room ${room.number}. Portal PIN activated.`,
      auth.actorName
    );

    const workspace = await getQrWorkspace(auth.token);
    return NextResponse.json({ success: true, data: workspace });
  }

  if (input.action === "checkout") {
    if (res.status !== "Checked In") {
      return NextResponse.json(
        { error: `Reservation ${res.id} is not Checked In.` },
        { status: 409 }
      );
    }
    const prevRoom = res.assignedRoom;
    res.status = "Checked Out";
    res.expressStep = "Expired";
    let prevRoomObj;
    if (prevRoom) {
      prevRoomObj = store.roomsInventory.find((rm) => rm.number === prevRoom);
      if (prevRoomObj) prevRoomObj.status = "Dirty";
    }
    store.localOverrides[res.id] = {
      ...store.localOverrides[res.id],
      status: "Checked Out",
      expressStep: "Expired",
    };

    if (prevRoom) {
      const opsStore = getRoomOpsStore();
      const opsRoom = opsStore.rooms.find((r) => r.roomNumber === prevRoom);
      if (opsRoom) {
        const now = Date.now();
        let revokedCount = 0;
        for (const card of opsStore.cards) {
          if (
            card.roomId === opsRoom.id &&
            card.cardType === "Guest" &&
            card.status === "active"
          ) {
            card.status = "revoked";
            card.revokedReason = "checkout";
            card.revokedAt = Date.now();
            card.revokedBy = "System/Auto";
            revokedCount += 1;
          }
        }
        opsStore.roomOverrides[opsRoom.id] = {
          ...opsStore.roomOverrides[opsRoom.id],
          operationalStatusId: 1,
          housekeepingStatusId: 2,
          powerStatus: "GRACE_DELAY",
          cutoffAt: now + 300_000,
          insertedCardId: null,
          lastPowerEventAt: now,
        };
        opsRoom.operationalStatusId = 1;
        opsRoom.housekeepingStatusId = 2;
        opsRoom.cleanStatus = "Dirty";
        opsRoom.powerStatus = "GRACE_DELAY";
        opsRoom.cutoffAt = now + 300_000;
        opsRoom.insertedCardId = null;
        opsRoom.lastPowerEventAt = now;
        opsRoom.stay = null;
        if (revokedCount > 0) {
          pushRoomOpsAudit(
            { id: opsRoom.id, roomNumber: opsRoom.roomNumber },
            "guest_cards_revoked",
            `Revoked ${revokedCount} active guest RFID card(s) on QR checkout.`,
            auth.actorName
          );
        }
        pushRoomOpsAudit(
          { id: opsRoom.id, roomNumber: opsRoom.roomNumber },
          "checkout",
          `Checked out ${res.id} via QR Express; room Vacant/Dirty and 5m power grace delay started.`,
          auth.actorName
        );
      }
    }
    await Promise.all([
      syncDirectusTokenRecord(res, auth.actorName, auth.token),
      syncDirectusReservationAndRoom(res, prevRoomObj, "checkout", auth.token),
    ]);
    pushQrAuditLog(
      "Checkout Invalidation",
      `Room ${prevRoom || "N/A"} (${res.guestName}, ${res.id}) checked out — QR token & In-Room Portal session immediately invalidated.`,
      auth.actorName
    );
    const workspace = await getQrWorkspace(auth.token);
    return NextResponse.json({ success: true, data: workspace });
  }

  return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
}
