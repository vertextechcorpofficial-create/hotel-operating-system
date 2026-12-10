"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { checkOutRoom, insertCard, overridePower, powerState, removeCards, toggleConnection, type Result } from "../lib/rfid-engine";
import type { RfidState, Room } from "../types";
import { formatTime } from "./format";

type Run = (action: (s: RfidState, now: number) => Result, done: string) => void;

function RoomCard({ room, state, run }: { room: Room; state: RfidState; run: Run }) {
    const [cardId, setCardId] = useState("");
    const [reason, setReason] = useState("");
    const power = powerState(room);

    return (
        <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
                <CardTitle className="text-base">Room {room.id}</CardTitle>
                <Badge variant={power === "on" || power === "override" ? "default" : "secondary"}>{power.replace("_", " ")}</Badge>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
                <p className="text-muted-foreground">
                    {room.stay ? room.stay.guest : room.outOfOrder ? "Out of order" : room.dirty ? "Dirty" : "Vacant"} · key generation {room.generation}
                </p>
                <p className="text-muted-foreground">
                    {room.slot.length ? `In slot: ${room.slot.join(", ")}` : "Slot is empty"}
                    {room.graceEnd ? ` · power off at ${formatTime(room.graceEnd)}` : ""}
                    {room.cutoffEnd ? ` · card left after checkout, cutoff ${formatTime(room.cutoffEnd)}` : ""}
                </p>
                <div className="flex flex-wrap gap-2">
                    <NativeSelect aria-label={`Card for room ${room.id}`} value={cardId} onChange={(e) => setCardId(e.target.value)}>
                        <NativeSelectOption value="">Choose card</NativeSelectOption>
                        {state.cards.map((c) => (
                            <NativeSelectOption key={c.id} value={c.id}>{c.id}</NativeSelectOption>
                        ))}
                    </NativeSelect>
                    <Button size="sm" disabled={!cardId} onClick={() => run((s, t) => insertCard(s, room.id, cardId, t), "Card accepted.")}>Insert</Button>
                    <Button size="sm" variant="outline" disabled={!room.slot.length} onClick={() => run((s, t) => removeCards(s, room.id, t), "Card removed.")}>Remove</Button>
                </div>
                <div className="flex flex-wrap gap-2">
                    <NativeSelect aria-label={`Override reason for room ${room.id}`} value={reason} onChange={(e) => setReason(e.target.value)}>
                        <NativeSelectOption value="">Override reason</NativeSelectOption>
                        {["Pre-arrival cooling", "Maintenance", "Emergency"].map((r) => (
                            <NativeSelectOption key={r} value={r}>{r}</NativeSelectOption>
                        ))}
                    </NativeSelect>
                    {(["ON", "OFF", "PRE_COOL"] as const).map((mode) => (
                        <Button key={mode} size="sm" variant="outline" onClick={() => run((s, t) => overridePower(s, room.id, mode, reason, t), `Override ${mode} sent.`)}>
                            {mode === "PRE_COOL" ? "Pre-cool" : mode}
                        </Button>
                    ))}
                </div>
                <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="ghost" onClick={() => run((s, t) => toggleConnection(s, room.id, t), "Controller updated.")}>
                        {room.online ? "Simulate outage" : "Reconnect"}
                    </Button>
                    {room.stay && (
                        <Button size="sm" variant="ghost" onClick={() => run((s, t) => checkOutRoom(s, room.id, t), "Checked out.")}>Simulate checkout</Button>
                    )}
                </div>
            </CardContent>
        </Card>
    );
}

export function RoomsTab({ state, run }: { state: RfidState; run: Run }) {
    return (
        <div className="space-y-4">
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {state.rooms.map((room) => (
                    <RoomCard key={room.id} room={room} state={state} run={run} />
                ))}
            </div>
            <Card>
                <CardHeader>
                    <CardTitle className="text-base">Recent activity</CardTitle>
                </CardHeader>
                <CardContent className="space-y-1 text-sm">
                    {state.logs.slice(0, 10).map((l, i) => (
                        <p key={`${l.time}-${i}`} className="break-words text-muted-foreground">
                            {formatTime(l.time)} · {l.roomId ?? "Staff"} · {l.event} · {l.detail}
                        </p>
                    ))}
                    {!state.logs.length && <p className="text-muted-foreground">No events yet.</p>}
                </CardContent>
            </Card>
        </div>
    );
}
