import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getActiveCardsForRoom,
  getCardDenialReason,
  getRoomDisplayStatus,
  MAX_GUEST_CARDS_PER_ROOM,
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
    // Required by the module audit rules (revoked_reason).
    reason: z.enum(["manual", "checkout", "room_transfer", "expired"]),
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
    // Staff must say why they override the room power.
    reason: z.enum([
      "pre_arrival_cool",
      "emergency",
      "maintenance_test",
      "guest_request",
    ]),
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
    const missingReason = parsed.error.issues.some((i) =>
      i.path.includes("reason")
    );
    return NextResponse.json(
      {
        error: missingReason
          ? "Choose a reason before continuing."
          : "Invalid RFID/Power operation payload.",
      },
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
  let message = "RFID & Power state updated.";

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

    if (
      getActiveCardsForRoom(store.cards, room.id, now).length >=
      MAX_GUEST_CARDS_PER_ROOM
    ) {
      return NextResponse.json(
        {
          error: `Cannot issue guest card: this room already has ${MAX_GUEST_CARDS_PER_ROOM} active cards.`,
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
    message = `Guest card ${cardId} issued.`;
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
        {
          error: `Card ${card.id} is already ${card.status}. Nothing to change.`,
        },
        { status: 409 }
      );
    }
    const reason = input.action === "report_lost" ? "lost_card" : input.reason;
    card.status = input.action === "report_lost" ? "lost" : "revoked";
    card.revokedReason = reason;
    card.revokedAt = now;
    card.revokedBy = auth.actorName;
    if (input.action === "report_lost") {
      room.keyGeneration += 1;
      for (const other of store.cards) {
        if (other.roomId === room.id && other.status === "active") {
          other.status = "revoked";
          other.revokedReason = "lost_card";
          other.revokedAt = now;
          other.revokedBy = auth.actorName;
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
      `${card.id} · reason: ${reason} · key generation ${room.keyGeneration}`,
      auth.actorName
    );
    message =
      input.action === "report_lost"
        ? `Card ${card.id} reported lost. Key generation is now ${room.keyGeneration}; the other cards of this room were cancelled.`
        : `Card ${card.id} revoked (${reason}).`;
  } else if (input.action === "insert_card") {
    // Look the card up everywhere, so a lost, revoked, expired or wrong-room
    // card is refused with its real reason instead of "not found".
    const found = store.cards.find((c) => c.id === input.cardId);
    const denial = getCardDenialReason(found, room, now);
    if (denial || !found) {
      pushRoomOpsAudit(
        room,
        "access_denied",
        `${input.cardId}: ${denial ?? "unregistered card"}`,
        found ? `Card ${found.id}` : "Unknown Card"
      );
      const data = await getRoomOpsWorkspace(auth.token);
      return NextResponse.json(
        {
          error: `Access Denied: ${denial ?? "unregistered card"}.`,
          reason: denial,
          data,
        },
        { status: 403 }
      );
    }
    if (room.insertedCardId) {
      return NextResponse.json(
        {
          error:
            room.insertedCardId === found.id
              ? `Card ${found.id} is already in the slot.`
              : `Slot is busy with card ${room.insertedCardId}. Remove it first.`,
        },
        { status: 409 }
      );
    }
    const validCard = found;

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
    message = `Card ${validCard.id} accepted. Switched power is on.`;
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
    message = `Card ${prev} removed. Power goes off after the grace delay.`;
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
    room.cutoffAt = null;
    room.powerStatus = input.mode;
    room.lastPowerEventAt = now;
    store.roomOverrides[room.id] = {
      ...store.roomOverrides[room.id],
      cutoffAt: null,
      powerStatus: input.mode,
      lastPowerEventAt: now,
    };
    pushRoomOpsAudit(
      room,
      "remote_override",
      `${input.mode} · reason: ${input.reason}`,
      auth.actorName
    );
  }

  const data = await getRoomOpsWorkspace(auth.token);
  return NextResponse.json({ success: true, message, data });
}
