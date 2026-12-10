"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CardsTab } from "./components/cards-tab";
import { RoomsTab } from "./components/rooms-tab";
import { seedState, tick, type Result } from "./lib/rfid-engine";
import type { RfidState } from "./types";

const KEY = "hos-rfid-preview-v1";

function load(): RfidState {
    try {
        const saved = localStorage.getItem(KEY);
        if (saved) return JSON.parse(saved) as RfidState;
    } catch {
        // storage blocked or corrupted: start from demo data
    }
    return seedState(Date.now());
}

function Workspace() {
    const [state, setState] = useState(load);
    const latest = useRef(state);

    useEffect(() => {
        latest.current = state;
        try {
            localStorage.setItem(KEY, JSON.stringify(state));
        } catch {
            // keep working in memory
        }
    }, [state]);

    useEffect(() => {
        const timer = setInterval(() => setState((s) => tick(s, Date.now())), 1000);
        return () => clearInterval(timer);
    }, []);

    const run = (action: (s: RfidState, now: number) => Result, done: string) => {
        const result = action(latest.current, Date.now());
        latest.current = result.state;
        setState(result.state);
        if (result.error) toast.error(result.error);
        else toast.success(done);
    };

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                    <h1 className="text-xl font-semibold">RFID &amp; Access Control</h1>
                    <p className="text-sm text-muted-foreground">Guest and staff cards, room power and controllers.</p>
                </div>
                <Badge variant="outline">Demo data · no real hardware</Badge>
            </div>
            <Tabs defaultValue="cards">
                <TabsList>
                    <TabsTrigger value="cards">Cards</TabsTrigger>
                    <TabsTrigger value="rooms">Rooms</TabsTrigger>
                </TabsList>
                <TabsContent value="cards"><CardsTab state={state} run={run} /></TabsContent>
                <TabsContent value="rooms"><RoomsTab state={state} run={run} /></TabsContent>
            </Tabs>
        </div>
    );
}

const subscribe = () => () => {};

export default function RfidPreview() {
    // Demo data lives in the browser, so render only after the page is on screen.
    const mounted = useSyncExternalStore(subscribe, () => true, () => false);
    return mounted ? <Workspace /> : <p className="text-sm text-muted-foreground">Loading…</p>;
}
