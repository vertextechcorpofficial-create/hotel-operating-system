"use client";

import { useEffect, useMemo, useState } from "react";
import { differenceInDays, parseISO } from "date-fns";
import { ChevronRight, IdCard, Mail, Phone, Users } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
    MobileCard,
    MobileEmpty,
    MobileError,
    MobileListSkeleton,
    MobilePageHeading,
    MobileSearch,
    MobileSection,
} from "@/modules/hotel-operating-system/hos-mobile/components/ui";
import type { Guest } from "../components/guest-history-modal";

const PAGE = 30;

function statusClass(status: string) {
    const s = status.toLowerCase();
    if (s === "completed") return "border-emerald-500/20 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400";
    if (s === "pending") return "border-amber-500/20 bg-amber-500/15 text-amber-700 dark:text-amber-400";
    if (s === "cancelled") return "border-destructive/20 bg-destructive/15 text-destructive";
    if (s === "in-house" || s === "checked in" || s === "checked-in") return "border-blue-500/20 bg-blue-500/15 text-blue-700 dark:text-blue-400";
    return "";
}

function nights(a: string, b: string) {
    try {
        const n = differenceInDays(parseISO(b), parseISO(a));
        return Number.isFinite(n) && n > 0 ? n : null;
    } catch {
        return null;
    }
}

export default function MasterGuestListMobile() {
    const [guests, setGuests] = useState<Guest[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [query, setQuery] = useState("");
    const [limit, setLimit] = useState(PAGE);
    const [selected, setSelected] = useState<Guest | null>(null);

    const load = async () => {
        setLoading(true);
        setError(null);
        try {
            const res = await fetch("/api/hos/master-guest-list");
            if (!res.ok) throw new Error();
            const json = await res.json();
            setGuests(json.data ?? []);
        } catch {
            setError("Unable to load guest list.");
            toast.error("Failed to load guest list");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        load();
    }, []);

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        if (!q) return guests;
        return guests.filter((g) =>
            [`${g.first_name} ${g.last_name}`, g.email ?? "", g.contact_number ?? ""].some((v) => v.toLowerCase().includes(q)),
        );
    }, [guests, query]);

    const history = useMemo(
        () => [...(selected?.reservations ?? [])].sort((a, b) => new Date(b.check_in).getTime() - new Date(a.check_in).getTime()),
        [selected],
    );

    return (
        <div className="space-y-4 pb-4">
            <MobilePageHeading title="Guests" subtitle={loading ? "Loading…" : `${guests.length} guests on file`} />

            {error ? <MobileError message={error} onRetry={load} /> : null}

            <MobileSearch
                value={query}
                onChange={(v) => {
                    setQuery(v);
                    setLimit(PAGE);
                }}
                placeholder="Search name, email or phone"
            />

            {loading ? (
                <MobileListSkeleton rows={6} />
            ) : filtered.length === 0 ? (
                <MobileEmpty icon={<Users className="h-6 w-6" />} title={query ? "No matching guests" : "No guests found"} />
            ) : (
                <>
                    <ul className="space-y-2">
                        {filtered.slice(0, limit).map((g) => (
                            <li key={g.id}>
                                <MobileCard onClick={() => setSelected(g)} className="flex items-center justify-between gap-3 py-3">
                                    <div className="min-w-0">
                                        <p className="truncate font-semibold">
                                            {g.first_name} {g.last_name}
                                        </p>
                                        <p className="truncate text-sm text-muted-foreground">{g.email || g.contact_number || "No contact info"}</p>
                                    </div>
                                    <div className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                                        {g.reservations?.length ?? 0} stays
                                        <ChevronRight className="h-4 w-4" />
                                    </div>
                                </MobileCard>
                            </li>
                        ))}
                    </ul>
                    {filtered.length > limit ? (
                        <button
                            type="button"
                            onClick={() => setLimit((l) => l + PAGE)}
                            className="h-11 w-full rounded-xl border bg-card text-sm font-medium hover:bg-muted"
                        >
                            Show more ({filtered.length - limit} left)
                        </button>
                    ) : null}
                </>
            )}

            <Sheet open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
                <SheetContent side="bottom" className="max-h-[90dvh] overflow-y-auto rounded-t-2xl">
                    {selected ? (
                        <>
                            <SheetHeader>
                                <SheetTitle>
                                    {selected.first_name} {selected.last_name}
                                </SheetTitle>
                                <SheetDescription>Contact details and stay history</SheetDescription>
                            </SheetHeader>
                            <div className="space-y-4 px-4 pb-6">
                                <MobileCard className="space-y-2 text-sm">
                                    <p className="flex items-center gap-2">
                                        <Mail className="h-4 w-4 shrink-0 text-muted-foreground" />
                                        {selected.email ? (
                                            <a href={`mailto:${selected.email}`} className="truncate text-primary underline-offset-2 hover:underline">
                                                {selected.email}
                                            </a>
                                        ) : (
                                            <span className="text-muted-foreground">No email provided</span>
                                        )}
                                    </p>
                                    <p className="flex items-center gap-2">
                                        <Phone className="h-4 w-4 shrink-0 text-muted-foreground" />
                                        {selected.contact_number ? (
                                            <a href={`tel:${selected.contact_number}`} className="text-primary underline-offset-2 hover:underline">
                                                {selected.contact_number}
                                            </a>
                                        ) : (
                                            <span className="text-muted-foreground">No contact number</span>
                                        )}
                                    </p>
                                    <p className="flex items-center gap-2">
                                        <IdCard className="h-4 w-4 shrink-0 text-muted-foreground" />
                                        <span>{selected.id_passport_number || <span className="text-muted-foreground">ID not on file</span>}</span>
                                    </p>
                                </MobileCard>

                                <MobileSection title={`Stay history (${history.length})`}>
                                    {history.length === 0 ? (
                                        <MobileEmpty title="No stay history" />
                                    ) : (
                                        <ul className="space-y-2">
                                            {history.map((r) => {
                                                const item = r.reservation_items?.[0];
                                                const n = nights(r.check_in, r.check_out);
                                                return (
                                                    <li key={r.id}>
                                                        <MobileCard className="py-3">
                                                            <div className="flex items-start justify-between gap-3">
                                                                <div className="min-w-0">
                                                                    <p className="truncate text-sm font-semibold">
                                                                        {item?.room_id?.room_number ? `Room ${item.room_id.room_number}` : "Room not assigned"}
                                                                        {item?.room_type_id?.name ? (
                                                                            <span className="font-normal text-muted-foreground"> · {item.room_type_id.name}</span>
                                                                        ) : null}
                                                                    </p>
                                                                    <p className="text-xs text-muted-foreground">
                                                                        {r.check_in} → {r.check_out}
                                                                        {n ? ` · ${n} night${n > 1 ? "s" : ""}` : ""}
                                                                    </p>
                                                                </div>
                                                                <Badge variant="outline" className={`shrink-0 ${statusClass(r.status)}`}>
                                                                    {r.status}
                                                                </Badge>
                                                            </div>
                                                        </MobileCard>
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                    )}
                                </MobileSection>
                            </div>
                        </>
                    ) : null}
                </SheetContent>
            </Sheet>
        </div>
    );
}
