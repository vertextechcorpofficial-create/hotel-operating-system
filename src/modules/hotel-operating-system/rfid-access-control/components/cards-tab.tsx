"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cardStatus, issueGuestCard, issueStaffCard, revokeCard, type Result } from "../lib/rfid-engine";
import type { CardType, RfidState } from "../types";
import { formatTime } from "./format";

export function CardsTab({ state, run }: { state: RfidState; run: (action: (s: RfidState, now: number) => Result, done: string) => void }) {
    const [type, setType] = useState<CardType>("guest");
    const [roomId, setRoomId] = useState(state.rooms[0]?.id ?? 0);
    const [holder, setHolder] = useState("");
    const [ticket, setTicket] = useState("");
    const [filter, setFilter] = useState("all");

    const issue = () =>
        run(
            (s, now) => (type === "guest" ? issueGuestCard(s, roomId, now) : issueStaffCard(s, type, holder, ticket, now)),
            "Card issued.",
        );

    // eslint-disable-next-line react-hooks/purity -- status shown as of this render; the 1 s tick re-renders
    const now = Date.now();
    const rows = state.cards.filter((c) => filter === "all" || cardStatus(c, now) === filter);

    return (
        <div className="space-y-4">
            <Card>
                <CardHeader>
                    <CardTitle className="text-base">Issue a card</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-wrap items-center gap-2">
                    <NativeSelect aria-label="Card type" value={type} onChange={(e) => setType(e.target.value as CardType)}>
                        {["guest", "housekeeping", "maintenance", "master"].map((t) => (
                            <NativeSelectOption key={t} value={t}>{t}</NativeSelectOption>
                        ))}
                    </NativeSelect>
                    {type === "guest" ? (
                        <NativeSelect aria-label="Room" value={roomId} onChange={(e) => setRoomId(Number(e.target.value))}>
                            {state.rooms.map((r) => (
                                <NativeSelectOption key={r.id} value={r.id}>Room {r.id}{r.stay ? ` · ${r.stay.guest}` : ""}</NativeSelectOption>
                            ))}
                        </NativeSelect>
                    ) : (
                        <Input aria-label="Staff name" placeholder="Staff name" value={holder} onChange={(e) => setHolder(e.target.value)} className="w-48" maxLength={60} />
                    )}
                    {type === "maintenance" && (
                        <Input aria-label="Ticket number" placeholder="Ticket number" value={ticket} onChange={(e) => setTicket(e.target.value)} className="w-40" maxLength={30} />
                    )}
                    <Button onClick={issue}>Issue card</Button>
                </CardContent>
            </Card>

            <NativeSelect aria-label="Filter by status" value={filter} onChange={(e) => setFilter(e.target.value)}>
                {["all", "active", "expired", "revoked", "lost"].map((f) => (
                    <NativeSelectOption key={f} value={f}>{f === "all" ? "All statuses" : f}</NativeSelectOption>
                ))}
            </NativeSelect>

            <div className="overflow-x-auto rounded-xl border bg-card">
                <Table>
                    <TableHeader>
                        <TableRow>
                            {["Card", "Type", "Room", "Holder", "Valid until", "Status", ""].map((h) => (
                                <TableHead key={h}>{h}</TableHead>
                            ))}
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {rows.map((c) => (
                            <TableRow key={c.id}>
                                <TableCell className="font-medium">{c.id}</TableCell>
                                <TableCell>{c.type}</TableCell>
                                <TableCell>{c.roomId ?? "—"}</TableCell>
                                <TableCell>{c.holder}</TableCell>
                                <TableCell>{formatTime(c.validUntil)}</TableCell>
                                <TableCell>
                                    <Badge variant={cardStatus(c, now) === "active" ? "default" : "secondary"}>{cardStatus(c, now)}</Badge>
                                </TableCell>
                                <TableCell className="space-x-2 whitespace-nowrap text-right">
                                    {c.status === "active" && (
                                        <>
                                            <Button size="sm" variant="outline" onClick={() => run((s, t) => revokeCard(s, c.id, false, t), "Card revoked.")}>Revoke</Button>
                                            <Button size="sm" variant="outline" onClick={() => run((s, t) => revokeCard(s, c.id, true, t), "Card reported lost.")}>Lost</Button>
                                        </>
                                    )}
                                </TableCell>
                            </TableRow>
                        ))}
                        {!rows.length && (
                            <TableRow>
                                <TableCell colSpan={7} className="text-center text-muted-foreground">No cards match this filter.</TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </div>
        </div>
    );
}
