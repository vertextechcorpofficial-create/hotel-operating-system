import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getRoomDisplayStatus,
  validateGuestName,
} from "@/modules/hotel-operating-system/room-management/lib/room-ops-engine";
import {
  getAuthActor,
  getRoomOpsStore,
  getRoomOpsWorkspace,
  pushRoomOpsAudit,
  syncDirectusRoomPatch,
} from "@/modules/hotel-operating-system/room-management/lib/room-ops-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const postSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("checkin"),
    roomId: z.coerce.number().int().positive(),
    guestName: z.string().trim().min(2).max(80),
  }),
  z.object({
    action: z.literal("extend"),
    roomId: z.coerce.number().int().positive(),
    nights: z.coerce.number().int().min(1).max(30).optional(),
    newCheckOutDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  }),
  z.object({
    action: z.literal("transfer"),
    roomId: z.coerce.number().int().positive(),
    targetRoomId: z.coerce.number().int().positive(),
  }),
  z.object({
    action: z.literal("checkout"),
    roomId: z.coerce.number().int().positive(),
  }),
]);

export async function GET() {
  const auth = await getAuthActor();
  if (!auth.authenticated) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const data = await getRoomOpsWorkspace(auth.token);
  return NextResponse.json({ success: true, data });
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

  const parsed = postSchema.safeParse(body);
  if (!parsed.success) {
    const firstErr =
      Object.values(parsed.error.flatten().fieldErrors).flat()[0] ||
      "Invalid room operation payload.";
    return NextResponse.json({ error: firstErr }, { status: 400 });
  }

  const input = parsed.data;
  const store = getRoomOpsStore();
  if (store.rooms.length === 0) {
    await getRoomOpsWorkspace(auth.token);
  }

  const room = store.rooms.find((r) => r.id === input.roomId);
  if (!room) {
    return NextResponse.json({ error: "Room not found." }, { status: 404 });
  }

  if (input.action === "checkin") {
    const nameCheck = validateGuestName(input.guestName);
    if (!nameCheck.ok) {
      return NextResponse.json({ error: nameCheck.error }, { status: 400 });
    }
    if (getRoomDisplayStatus(room) !== "Ready") {
      return NextResponse.json(
        {
          error:
            "Check-in blocked: Room must be Clean, Inspected, and not Out of Order.",
        },
        { status: 409 }
      );
    }

    const resId = `RES-${room.roomNumber}-${store.cardNextSeq++}`;
    const until = Date.now() + 86_400_000;
    room.stay = {
      guestName: input.guestName.trim(),
      reservationId: resId,
      checkOutAt: until,
    };
    room.operationalStatusId = 2;
    store.roomOverrides[room.id] = {
      ...store.roomOverrides[room.id],
      stay: room.stay,
      operationalStatusId: 2,
    };

    await syncDirectusRoomPatch(
      room.id,
      { operational_status_id: 2 },
      auth.token
    );
    pushRoomOpsAudit(room, "checkin", `${resId} (${room.stay.guestName})`, auth.actorName);

    const data = await getRoomOpsWorkspace(auth.token);
    return NextResponse.json({ success: true, data });
  }

  if (input.action === "extend") {
    if (room.isOoo) {
      return NextResponse.json(
        { error: "Cannot extend stay while room is Out of Order." },
        { status: 409 }
      );
    }
    if (!room.stay) {
      return NextResponse.json(
        { error: "Room has no active stay to extend." },
        { status: 409 }
      );
    }
    if (input.newCheckOutDate) {
      const targetMs = Date.parse(`${input.newCheckOutDate}T12:00:00+08:00`);
      if (isNaN(targetMs) || targetMs <= room.stay.checkOutAt) {
        return NextResponse.json(
          { error: "New check-out date must be after current check-out date." },
          { status: 400 }
        );
      }
      room.stay.checkOutAt = targetMs;
    } else {
      const nightsToAdd = input.nights ?? 1;
      room.stay.checkOutAt += nightsToAdd * 86_400_000;
    }
    store.roomOverrides[room.id] = {
      ...store.roomOverrides[room.id],
      stay: { ...room.stay },
    };
    for (const c of store.cards) {
      if (c.roomId === room.id && c.status === "active") {
        c.validUntil = room.stay.checkOutAt;
      }
    }
    pushRoomOpsAudit(
      room,
      "stay_extended",
      `Extended to ${new Date(room.stay.checkOutAt).toISOString().split("T")[0]}`,
      auth.actorName
    );
    const data = await getRoomOpsWorkspace(auth.token);
    return NextResponse.json({ success: true, data });
  }

  if (input.action === "transfer") {
    if (!room.stay) {
      return NextResponse.json(
        { error: "Room has no active stay to transfer." },
        { status: 409 }
      );
    }
    const target = store.rooms.find((r) => r.id === input.targetRoomId);
    if (!target || getRoomDisplayStatus(target) !== "Ready") {
      return NextResponse.json(
        { error: "Target room must be Clean, Inspected, and Ready." },
        { status: 409 }
      );
    }

    const movingStay = { ...room.stay };
    // Revoke old room active guest cards and start power cutoff if inserted
    for (const c of store.cards) {
      if (c.roomId === room.id && c.status === "active") {
        c.status = "revoked";
      }
    }
    if (room.online && room.insertedCardId) {
      room.cutoffAt = Date.now() + 10_000;
      room.powerStatus = "GRACE_DELAY";
    } else if (room.online) {
      room.powerStatus = "POWER_OFF";
    }

    room.stay = null;
    room.operationalStatusId = 1;
    room.housekeepingStatusId = 2;
    room.cleanStatus = "Dirty";

    target.stay = movingStay;
    target.operationalStatusId = 2;

    store.roomOverrides[room.id] = {
      ...store.roomOverrides[room.id],
      stay: null,
      operationalStatusId: 1,
      housekeepingStatusId: 2,
      cleanStatus: "Dirty",
      cutoffAt: room.cutoffAt,
      powerStatus: room.powerStatus,
    };
    store.roomOverrides[target.id] = {
      ...store.roomOverrides[target.id],
      stay: movingStay,
      operationalStatusId: 2,
    };

    await Promise.all([
      syncDirectusRoomPatch(
        room.id,
        { operational_status_id: 1, housekeeping_status_id: 2 },
        auth.token
      ),
      syncDirectusRoomPatch(
        target.id,
        { operational_status_id: 2 },
        auth.token
      ),
    ]);

    pushRoomOpsAudit(
      room,
      "guest_cards_revoked",
      `Room transfer to Room ${target.roomNumber}`,
      auth.actorName
    );
    pushRoomOpsAudit(
      target,
      "room_transfer",
      `Transferred from Room ${room.roomNumber} (${movingStay.guestName})`,
      auth.actorName
    );

    const data = await getRoomOpsWorkspace(auth.token);
    return NextResponse.json({
      success: true,
      transferredToRoomId: target.id,
      data,
    });
  }

  // checkout
  if (!room.stay) {
    return NextResponse.json(
      { error: "Room is already vacant." },
      { status: 409 }
    );
  }
  for (const c of store.cards) {
    if (c.roomId === room.id && c.status === "active") {
      c.status = "revoked";
    }
  }
  if (room.online && room.insertedCardId) {
    room.cutoffAt = Date.now() + 10_000;
    room.powerStatus = "GRACE_DELAY";
  } else if (room.online) {
    room.powerStatus = "POWER_OFF";
  }

  const checkedOutNumericResId =
    room.stay.numericReservationId ??
    (room.stay.reservationId.match(/^RES-(\d+)$/i)?.[1]
      ? Number(room.stay.reservationId.match(/^RES-(\d+)$/i)![1])
      : null);

  room.stay = null;
  room.operationalStatusId = 1;
  room.housekeepingStatusId = 2;
  room.cleanStatus = "Dirty";

  store.roomOverrides[room.id] = {
    ...store.roomOverrides[room.id],
    stay: null,
    operationalStatusId: 1,
    housekeepingStatusId: 2,
    cleanStatus: "Dirty",
    cutoffAt: room.cutoffAt,
    powerStatus: room.powerStatus,
  };

  await syncDirectusRoomPatch(
    room.id,
    { operational_status_id: 1, housekeeping_status_id: 2 },
    auth.token
  );
  if (checkedOutNumericResId && Number.isInteger(checkedOutNumericResId)) {
    const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL || process.env.API_BASE_URL;
    const directusToken = process.env.DIRECTUS_STATIC_TOKEN || auth.token;
    if (apiBase && directusToken) {
      await fetch(`${apiBase}/items/reservations_hos/${checkedOutNumericResId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${directusToken}`,
        },
        body: JSON.stringify({ status: "Checked-Out" }),
      }).catch(() => null);
    }
  }
  pushRoomOpsAudit(
    room,
    "guest_cards_revoked",
    "Checkout auto-revocation",
    auth.actorName
  );
  pushRoomOpsAudit(
    room,
    "checkout",
    "Room marked Vacant & Dirty",
    auth.actorName
  );

  const data = await getRoomOpsWorkspace(auth.token);
  return NextResponse.json({ success: true, data });
}
