import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getActiveCardsForRoom,
  getRoomDisplayStatus,
} from "@/modules/hotel-operating-system/room-management/lib/room-ops-engine";
import {
  getAuthActor,
  getRoomOpsStore,
  getRoomOpsWorkspace,
  pushRoomOpsAudit,
} from "@/modules/hotel-operating-system/room-management/lib/room-ops-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const rfidPostSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("issue_card"),
    roomId: z.coerce.number().int().positive(),
  }),
  z.object({
    action: z.literal("report_lost"),
    roomId: z.coerce.number().int().positive(),
    cardId: z.string().min(1),
  }),
  z.object({
    action: z.literal("revoke_card"),
    roomId: z.coerce.number().int().positive(),
    cardId: z.string().min(1),
  }),
  z.object({
    action: z.literal("insert_card"),
    roomId: z.coerce.number().int().positive(),
    cardId: z.string().min(1),
  }),
  z.object({
    action: z.literal("remove_card"),
    roomId: z.coerce.number().int().positive(),
  }),
  z.object({
    action: z.literal("toggle_connection"),
    roomId: z.coerce.number().int().positive(),
  }),
  z.object({
    action: z.literal("override_power"),
    roomId: z.coerce.number().int().positive(),
    mode: z.enum(["POWER_ON", "POWER_OFF", "ECO_SETBACK"]),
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

  const parsed = rfidPostSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid RFID/Power operation payload." },
      { status: 400 }
    );
  }

  const store = getRoomOpsStore();
  if (store.rooms.length === 0) {
    await getRoomOpsWorkspace(auth.token);
  }

  const input = parsed.data;
  const room = store.rooms.find((r) => r.id === input.roomId);
  if (!room) {
    return NextResponse.json({ error: "Room not found." }, { status: 404 });
  }

  const now = Date.now();

  if (input.action === "issue_card") {
    if (
      !room.online ||
      !room.stay ||
      room.isOoo ||
      room.cleanStatus !== "Clean" ||
      getRoomDisplayStatus(room) !== "Occupied"
    ) {
      return NextResponse.json(
        {
          error:
            "Cannot issue guest card: Room must be Occupied, Clean, Online, and not Out of Order.",
        },
        { status: 409 }
      );
    }

    const activeGuestCards = getActiveCardsForRoom(
      store.cards,
      room.id,
      now
    ).filter((c) => c.cardType === "Guest").length;
    if (activeGuestCards >= 4) {
      return NextResponse.json(
        {
          error:
            "Maximum active guest RFID card limit (4) reached for this room. Revoke an existing card first.",
        },
        { status: 409 }
      );
    }

    const cardId = `RF-${room.roomNumber}-${store.cardNextSeq++}`;
    store.cards.unshift({
      id: cardId,
      roomId: room.id,
      roomNumber: room.roomNumber,
      reservationId: room.stay.reservationId,
      cardType: "Guest",
      keyGeneration: room.keyGeneration,
      validUntil: room.stay.checkOutAt,
      status: "active",
      issuedAt: now,
    });
    pushRoomOpsAudit(room, "card_issued", cardId, auth.actorName);
  } else if (input.action === "report_lost" || input.action === "revoke_card") {
    if (!room.online) {
      return NextResponse.json(
        { error: "Controller is offline. Reconnect before revoking cards." },
        { status: 409 }
      );
    }
    const card = store.cards.find(
      (c) => c.id === input.cardId && c.roomId === room.id
    );
    if (!card) {
      return NextResponse.json({ error: "Card not found." }, { status: 404 });
    }
    if (card.status !== "active") {
      return NextResponse.json(
        { error: `Card ${card.id} is already "${card.status}".` },
        { status: 409 }
      );
    }
    card.status = input.action === "report_lost" ? "lost" : "revoked";
    if (input.action === "report_lost") {
      room.keyGeneration += 1;
      for (const other of store.cards) {
        if (other.roomId === room.id && other.status === "active") {
          other.status = "revoked";
        }
      }
      store.roomOverrides[room.id] = {
        ...store.roomOverrides[room.id],
        keyGeneration: room.keyGeneration,
      };
    }
    if (
      room.insertedCardId &&
      !getActiveCardsForRoom(store.cards, room.id, now).some(
        (c) => c.id === room.insertedCardId
      )
    ) {
      room.insertedCardId = null;
      room.cutoffAt = null;
      room.powerStatus = "POWER_OFF";
      room.lastPowerEventAt = now;
      store.roomOverrides[room.id] = {
        ...store.roomOverrides[room.id],
        insertedCardId: null,
        cutoffAt: null,
        powerStatus: "POWER_OFF",
        lastPowerEventAt: now,
      };
    }
    pushRoomOpsAudit(
      room,
      input.action === "report_lost" ? "card_lost" : "card_revoked",
      `${card.id} (gen ${room.keyGeneration})`,
      auth.actorName
    );
  } else if (input.action === "insert_card") {
    if (!room.online) {
      return NextResponse.json(
        { error: "Controller is offline. Reconnect before inserting cards." },
        { status: 409 }
      );
    }
    const validCard = getActiveCardsForRoom(store.cards, room.id, now).find(
      (c) => c.id === input.cardId && c.keyGeneration === room.keyGeneration
    );
    if (!validCard) {
      pushRoomOpsAudit(
        room,
        "access_denied",
        `Rejected credential: ${input.cardId}`,
        "Controller"
      );
      const data = await getRoomOpsWorkspace(auth.token);
      return NextResponse.json(
        { error: "Credential rejected by room controller.", data },
        { status: 403 }
      );
    }

    room.insertedCardId = validCard.id;
    room.cutoffAt = null;
    room.powerStatus = "POWER_ON";
    room.lastPowerEventAt = now;
    store.roomOverrides[room.id] = {
      ...store.roomOverrides[room.id],
      insertedCardId: validCard.id,
      cutoffAt: null,
      powerStatus: "POWER_ON",
      lastPowerEventAt: now,
    };
    pushRoomOpsAudit(room, "card_inserted", validCard.id, "Controller");
    pushRoomOpsAudit(room, "POWER_ON", "Switched circuits energized", "Controller");
  } else if (input.action === "remove_card") {
    if (!room.insertedCardId) {
      return NextResponse.json(
        { error: "Power slot is already empty." },
        { status: 409 }
      );
    }
    const prev = room.insertedCardId;
    room.insertedCardId = null;
    room.cutoffAt = now + 5000;
    room.powerStatus = "GRACE_DELAY";
    room.lastPowerEventAt = now;
    store.roomOverrides[room.id] = {
      ...store.roomOverrides[room.id],
      insertedCardId: null,
      cutoffAt: room.cutoffAt,
      powerStatus: "GRACE_DELAY",
      lastPowerEventAt: now,
    };
    pushRoomOpsAudit(room, "card_removed", `${prev} (5s grace delay)`, "Controller");
  } else if (input.action === "toggle_connection") {
    room.online = !room.online;
    room.lastPowerEventAt = now;
    if (!room.online) {
      room.powerStatus = "DEVICE_OFFLINE";
      pushRoomOpsAudit(
        room,
        "DEVICE_OFFLINE",
        "Simulated missed heartbeat",
        "Controller"
      );
    } else {
      room.powerStatus = room.insertedCardId ? "POWER_ON" : "POWER_OFF";
      pushRoomOpsAudit(
        room,
        "DEVICE_ONLINE",
        "Credentials synchronized",
        "Controller"
      );
    }
    store.roomOverrides[room.id] = {
      ...store.roomOverrides[room.id],
      online: room.online,
      powerStatus: room.powerStatus,
      lastPowerEventAt: now,
    };
  } else if (input.action === "override_power") {
    if (!room.online) {
      return NextResponse.json(
        { error: "Controller is offline." },
        { status: 409 }
      );
    }
    if (room.isOoo && input.mode === "POWER_ON") {
      return NextResponse.json(
        {
          error:
            "Cannot remotely energize an Out of Order room. Release OOO first.",
        },
        { status: 409 }
      );
    }
    room.cutoffAt = null;
    room.powerStatus = input.mode;
    room.lastPowerEventAt = now;
    store.roomOverrides[room.id] = {
      ...store.roomOverrides[room.id],
      cutoffAt: null,
      powerStatus: input.mode,
      lastPowerEventAt: now,
    };
    pushRoomOpsAudit(room, "remote_override", input.mode, auth.actorName);
  }

  const data = await getRoomOpsWorkspace(auth.token);
  return NextResponse.json({ success: true, data });
}
