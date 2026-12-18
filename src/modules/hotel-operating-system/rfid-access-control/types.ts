export type CardType = "guest" | "housekeeping" | "maintenance" | "master";
export type CardStatus = "active" | "expired" | "revoked" | "lost";
export type PowerState = "off" | "on" | "grace" | "eco_setback" | "override" | "offline";
export type OverrideMode = "ON" | "OFF" | "PRE_COOL";

export interface Card {
    id: string;
    type: CardType;
    roomId: number | null;
    holder: string;
    ticket: string;
    generation: number;
    status: "active" | "revoked" | "lost";
    validUntil: number;
    revokedReason: "checkout" | "lost_card" | "manual" | "room_transfer" | "expired" | null;
}

export interface Room {
    id: number;
    stay: { guest: string; until: number } | null;
    dirty: boolean;
    outOfOrder: boolean;
    generation: number;
    online: boolean;
    /** What the controller remembers while it cannot reach the server. */
    cache: { cards: Card[]; generation: number } | null;
    slot: string[];
    graceEnd: number;
    cutoffEnd: number;
    override: { mode: OverrideMode; until: number; reason: string } | null;
}

export interface LogEntry {
    time: number;
    roomId: number | null;
    event: string;
    detail: string;
}

export interface RfidState {
    rooms: Room[];
    cards: Card[];
    logs: LogEntry[];
    next: number;
}
