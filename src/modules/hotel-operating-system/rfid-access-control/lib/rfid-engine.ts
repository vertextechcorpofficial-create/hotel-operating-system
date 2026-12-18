/** Pure card and power rules (no I/O). Each action returns a new state and an optional error. */
import type { Card, CardStatus, CardType, OverrideMode, PowerState, RfidState, Room } from "../types";

export const GRACE_MS = 60_000;
export const CHECKOUT_CUTOFF_MS = 300_000;
export const MAX_GUEST_CARDS = 4;
export const MAX_MASTER_CARDS = 3;
const CHECKOUT_GRACE_MS = 30 * 60_000;
const STAFF_HOURS = { housekeeping: 12, maintenance: 24, master: 720 } as const;

export interface Result {
    state: RfidState;
    error?: string;
}

export function cardStatus(card: Card, now: number): CardStatus {
    return card.status === "active" && now > card.validUntil ? "expired" : card.status;
}

/** Why a controller rejects a card, or "" when the card is accepted. */
export function rejectReason(card: Card | undefined, room: Room, now: number): string {
    if (!card) return "unregistered card";
    const status = cardStatus(card, now);
    if (status !== "active") return `${status} card`;
    if (card.type === "master") return "";
    if (card.type === "guest") {
        if (card.roomId !== room.id) return "wrong room";
        const generation = room.online ? room.generation : (room.cache?.generation ?? room.generation);
        return card.generation === generation ? "" : "old key generation";
    }
    if (card.type === "housekeeping") return room.stay || room.dirty ? "" : "room not flagged dirty";
    return room.outOfOrder ? "" : "no active work order";
}

export function powerState(room: Room): PowerState {
    if (!room.online) return "offline";
    if (room.override) return room.override.mode === "OFF" ? "off" : "override";
    if (room.slot.length) return "on";
    if (room.graceEnd) return "grace";
    return room.stay ? "eco_setback" : "off";
}

export const guestCards = (state: RfidState, roomId: number) =>
    state.cards.filter((c) => c.type === "guest" && c.roomId === roomId && c.status === "active");

export function guestIssueBlock(state: RfidState, room: Room): string {
    if (!room.stay) return "no active reservation";
    if (room.outOfOrder) return "room is out of order";
    if (room.dirty) return "room is dirty";
    if (!room.online) return "controller is offline";
    return guestCards(state, room.id).length >= MAX_GUEST_CARDS ? `maximum ${MAX_GUEST_CARDS} guest cards` : "";
}

function log(state: RfidState, now: number, roomId: number | null, event: string, detail = "") {
    state.logs.unshift({ time: now, roomId, event, detail });
}

/** Drops cards the controller no longer accepts and runs the timers. Returns true if anything changed. */
function settle(state: RfidState, room: Room, now: number): boolean {
    let changed = false;
    const known = room.online ? state.cards : (room.cache?.cards ?? []);
    for (const id of [...room.slot]) {
        const card = known.find((c) => c.id === id);
        if (!rejectReason(card, room, now)) continue;
        // A guest card left in the slot after checkout keeps power until the cutoff.
        if (card?.revokedReason === "checkout") {
            if (!room.cutoffEnd) {
                room.cutoffEnd = now + CHECKOUT_CUTOFF_MS;
                log(state, now, room.id, "card_left_after_checkout", `${id}: power cut in 300 s`);
                changed = true;
            }
            if (now < room.cutoffEnd) continue;
        }
        room.slot = room.slot.filter((x) => x !== id);
        log(state, now, room.id, "card_removed", `${id}: no longer valid`);
        if (card?.revokedReason !== "checkout" && !room.slot.length && room.online) room.graceEnd = now + GRACE_MS;
        changed = true;
    }
    if (room.cutoffEnd && !room.slot.length) {
        room.cutoffEnd = 0;
        changed = true;
    }
    if (room.graceEnd && now >= room.graceEnd) {
        room.graceEnd = 0;
        log(state, now, room.id, room.stay ? "eco_setback" : "power_off", "grace period ended");
        changed = true;
    }
    if (room.override?.until && now >= room.override.until) {
        room.override = null;
        log(state, now, room.id, "remote_override_off", "timed out");
        changed = true;
    }
    return changed;
}

export function tick(state: RfidState, now: number): RfidState {
    const next = structuredClone(state);
    let changed = false;
    for (const room of next.rooms) changed = settle(next, room, now) || changed;
    return changed ? next : state;
}

function onRoom(state: RfidState, roomId: number, now: number, run: (draft: RfidState, room: Room) => string | void): Result {
    const draft = structuredClone(state);
    const room = draft.rooms.find((r) => r.id === roomId);
    if (!room) return { state, error: "Choose a room." };
    const error = run(draft, room);
    if (error) return { state, error };
    settle(draft, room, now);
    return { state: draft };
}

export function issueGuestCard(state: RfidState, roomId: number, now: number): Result {
    return onRoom(state, roomId, now, (draft, room) => {
        const block = guestIssueBlock(draft, room);
        if (block || !room.stay) return `Cannot issue: ${block}.`;
        const id = `RF-${room.id}-${draft.next++}`;
        draft.cards.push({
            id, type: "guest", roomId: room.id, holder: room.stay.guest, ticket: "", generation: room.generation,
            status: "active", validUntil: room.stay.until + CHECKOUT_GRACE_MS, revokedReason: null,
        });
        log(draft, now, room.id, "card_issued", id);
    });
}

export function issueStaffCard(state: RfidState, type: Exclude<CardType, "guest">, holder: string, ticket: string, now: number): Result {
    const name = holder.trim();
    if (!name) return { state, error: "Enter the staff name." };
    if (type === "maintenance" && !ticket.trim()) return { state, error: "Maintenance cards need a ticket number." };
    if (type === "master" && state.cards.filter((c) => c.type === "master" && cardStatus(c, now) === "active").length >= MAX_MASTER_CARDS) {
        return { state, error: `Master card limit reached (${MAX_MASTER_CARDS}).` };
    }
    const draft = structuredClone(state);
    const id = `${{ housekeeping: "HK", maintenance: "MT", master: "MS" }[type]}-${draft.next++}`;
    draft.cards.push({
        id, type, roomId: null, holder: name, ticket: ticket.trim(), generation: 0,
        status: "active", validUntil: now + STAFF_HOURS[type] * 3_600_000, revokedReason: null,
    });
    log(draft, now, null, "card_issued", `${id} (${type})`);
    return { state: draft };
}

/** Revoke a card. Reporting a guest card lost also raises the room key generation. */
export function revokeCard(
    state: RfidState,
    cardId: string,
    lost: boolean,
    now: number,
    reason: NonNullable<Card["revokedReason"]> = "manual",
): Result {
    const draft = structuredClone(state);
    const card = draft.cards.find((c) => c.id === cardId);
    if (!card || card.status !== "active") return { state, error: "Card is not active." };
    card.status = lost ? "lost" : "revoked";
    card.revokedReason = lost ? "lost_card" : reason;
    const room = draft.rooms.find((r) => r.id === card.roomId);
    if (lost && room) {
        room.generation++;
        for (const other of guestCards(draft, room.id)) {
            other.status = "revoked";
            other.revokedReason = "lost_card";
        }
    }
    log(draft, now, card.roomId, lost ? "card_lost" : "card_revoked", room && lost ? `${card.id}: key generation ${room.generation}` : card.id);
    for (const r of draft.rooms) settle(draft, r, now);
    return { state: draft };
}

export function insertCard(state: RfidState, roomId: number, cardId: string, now: number): Result {
    const draft = structuredClone(state);
    const room = draft.rooms.find((r) => r.id === roomId);
    if (!room) return { state, error: "Choose a room." };
    if (room.slot.includes(cardId)) return { state, error: "Card is already in the slot." };
    const known = room.online ? draft.cards : (room.cache?.cards ?? []);
    const why = rejectReason(known.find((c) => c.id === cardId), room, now);
    if (why) {
        log(draft, now, room.id, "access_denied", `${cardId}: ${why}`);
        return { state: draft, error: `Card rejected: ${why}.` };
    }
    room.slot.push(cardId);
    room.graceEnd = 0;
    room.override = null;
    log(draft, now, room.id, "card_inserted", cardId);
    if (cardId.startsWith("MS-")) log(draft, now, room.id, "master_card_used", cardId);
    return { state: draft };
}

export function removeCards(state: RfidState, roomId: number, now: number): Result {
    return onRoom(state, roomId, now, (draft, room) => {
        if (!room.slot.length) return "The slot is empty.";
        log(draft, now, room.id, "card_removed", room.slot.join(", "));
        room.slot = [];
        room.cutoffEnd = 0;
        if (!room.override && room.online) room.graceEnd = now + GRACE_MS;
    });
}

export function overridePower(state: RfidState, roomId: number, mode: OverrideMode, reason: string, now: number): Result {
    return onRoom(state, roomId, now, (draft, room) => {
        if (!reason) return "Select a reason for the override.";
        if (!room.online) return "Controller is offline.";
        const minutes = mode === "PRE_COOL" ? 15 : mode === "ON" ? 30 : 0;
        room.graceEnd = 0;
        room.override = { mode, until: minutes ? now + minutes * 60_000 : 0, reason };
        log(draft, now, room.id, mode === "OFF" ? "remote_override_off" : "remote_override_on", `${mode}: ${reason}`);
    });
}

export function toggleConnection(state: RfidState, roomId: number, now: number): Result {
    return onRoom(state, roomId, now, (draft, room) => {
        room.online = !room.online;
        room.cache = room.online ? null : { cards: structuredClone(draft.cards), generation: room.generation };
        log(draft, now, room.id, room.online ? "device_online" : "device_offline", room.online ? "synchronized" : "cached cards stay valid");
    });
}

export function checkOutRoom(state: RfidState, roomId: number, now: number): Result {
    return onRoom(state, roomId, now, (draft, room) => {
        if (!room.stay) return "Room has no active stay.";
        for (const card of guestCards(draft, room.id)) {
            card.status = "revoked";
            card.revokedReason = "checkout";
        }
        room.stay = null;
        room.dirty = true;
        room.override = null;
        room.graceEnd = 0;
        log(draft, now, room.id, "checkout", "guest cards revoked");
    });
}

export function seedState(now: number): RfidState {
    const until = now + 86_400_000;
    const rooms: Room[] = [201, 202, 203, 204, 205, 206].map((id, i) => ({
        id,
        stay: i === 0 ? { guest: "Alex Reyes", until } : i === 3 ? { guest: "Sam Cruz", until } : null,
        dirty: i === 2, outOfOrder: i === 5, generation: 1, online: true, cache: null,
        slot: [], graceEnd: 0, cutoffEnd: 0, override: null,
    }));
    let state: RfidState = { rooms, cards: [], logs: [], next: 1 };
    state = issueGuestCard(state, 201, now).state;
    state = issueGuestCard(state, 204, now).state;
    return { ...state, logs: [] };
}
