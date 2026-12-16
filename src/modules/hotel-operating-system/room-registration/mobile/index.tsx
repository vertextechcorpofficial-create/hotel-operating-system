"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { DoorOpen, Edit, Image as ImageIcon, MoreVertical, Plus, Trash } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import {
    MobileCard,
    MobileChips,
    MobileEmpty,
    MobileError,
    MobileListSkeleton,
    MobilePageHeading,
    MobileSearch,
} from "@/modules/hotel-operating-system/hos-mobile/components/ui";
import { RoomForm } from "../components/room-form";

// Same record shape as the desktop data-table (GET /api/hos/room-registration).
interface RoomRecord {
    id: string;
    main_image_url?: string;
    room_number: string;
    floor_number?: number;
    type_id?: { id: number; name: string } | number;
    operational_status_id?: { id: number; status_name: string } | number;
    is_ooo?: boolean | number | null;
    housekeeping_status_id?: { id: number; status_name: string } | number;
    [key: string]: unknown;
}
interface StatusRow {
    id: number;
    status_name: string;
    ui_color_code?: string;
}

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8055";

const imageUrl = (v?: string) => (!v ? null : v.startsWith("http") || v.startsWith("data:") ? v : `${API_BASE_URL}/assets/${v}`);
const relName = <T extends { id: number }>(v: T | number | undefined, key: keyof T): string =>
    typeof v === "object" && v !== null ? String(v[key] ?? "") : "";
const relId = (v: { id: number } | number | undefined) => (typeof v === "object" && v !== null ? v.id : typeof v === "number" ? v : null);

export default function RoomRegistrationMobile() {
    const [rooms, setRooms] = useState<RoomRecord[]>([]);
    const [types, setTypes] = useState<{ id: number; name: string }[]>([]);
    const [opStatuses, setOpStatuses] = useState<StatusRow[]>([]);
    const [hkStatuses, setHkStatuses] = useState<StatusRow[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [query, setQuery] = useState("");
    const [typeFilter, setTypeFilter] = useState("all");
    const [formOpen, setFormOpen] = useState(false);
    const [editing, setEditing] = useState<RoomRecord | null>(null);

    const load = async () => {
        setLoading(true);
        setError(null);
        try {
            const res = await fetch("/api/hos/room-registration");
            if (!res.ok) throw new Error();
            const json = await res.json();
            setRooms(json.data ?? []);
        } catch {
            setError("Unable to load registered rooms.");
            toast.error("Failed to fetch rooms");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        load();
        Promise.all([fetch("/api/hos/room-type"), fetch("/api/hos/operational-status"), fetch("/api/hos/housekeeping-status")])
            .then(async ([t, o, h]) => {
                setTypes(t.ok ? ((await t.json()).data ?? []) : []);
                setOpStatuses(o.ok ? ((await o.json()).data ?? []) : []);
                setHkStatuses(h.ok ? ((await h.json()).data ?? []) : []);
            })
            .catch(() => undefined);
    }, []);

    const handleDelete = async (room: RoomRecord) => {
        if (!confirm(`Delete room ${room.room_number}?`)) return;
        try {
            const res = await fetch(`/api/hos/room-registration/${room.id}`, { method: "DELETE" });
            if (!res.ok) throw new Error();
            toast.success("Room deleted successfully");
            load();
        } catch {
            toast.error("Failed to delete room");
        }
    };

    // The API sends the status as an id; the name comes from the status list (same as the desktop table).
    const statusName = (v: RoomRecord["operational_status_id"], list: StatusRow[]) =>
        relName(v as { id: number; status_name: string } | number | undefined, "status_name") || list.find((s) => s.id === relId(v))?.status_name || "N/A";

    const opColor = (room: RoomRecord) => opStatuses.find((s) => s.id === relId(room.operational_status_id))?.ui_color_code;

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        return rooms
            .filter((r) => typeFilter === "all" || String(relId(r.type_id)) === typeFilter)
            .filter((r) => !q || r.room_number.toLowerCase().includes(q) || relName(r.type_id, "name").toLowerCase().includes(q))
            .sort((a, b) => a.room_number.localeCompare(b.room_number, undefined, { numeric: true }));
    }, [rooms, query, typeFilter]);

    return (
        <div className="space-y-4 pb-4">
            <MobilePageHeading
                title="Rooms"
                subtitle={loading ? "Loading…" : `${rooms.length} registered`}
                action={
                    <Button
                        size="sm"
                        className="rounded-xl"
                        onClick={() => {
                            setEditing(null);
                            setFormOpen(true);
                        }}
                    >
                        <Plus className="mr-1 h-4 w-4" />
                        Add
                    </Button>
                }
            />

            {error ? <MobileError message={error} onRetry={load} /> : null}

            <MobileSearch value={query} onChange={setQuery} placeholder="Search room number or type" />
            {types.length > 0 ? (
                <MobileChips
                    label="Room type"
                    value={typeFilter}
                    onChange={setTypeFilter}
                    options={[{ value: "all", label: "All types" }, ...types.map((t) => ({ value: String(t.id), label: t.name }))]}
                />
            ) : null}

            {loading ? (
                <MobileListSkeleton rows={6} />
            ) : filtered.length === 0 ? (
                <MobileEmpty icon={<DoorOpen className="h-6 w-6" />} title={rooms.length ? "No matching rooms" : "No rooms yet"} description={rooms.length ? undefined : "Tap Add to register one."} />
            ) : (
                <ul className="space-y-2">
                    {filtered.map((room) => {
                        const img = imageUrl(room.main_image_url);
                        const color = opColor(room);
                        return (
                            <li key={room.id}>
                                <MobileCard className="flex items-center gap-3 p-3">
                                    <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-muted">
                                        {img ? (
                                            // eslint-disable-next-line @next/next/no-img-element -- Directus asset URLs, same as the desktop table
                                            <img src={img} alt={`Room ${room.room_number}`} className="h-full w-full object-cover" loading="lazy" />
                                        ) : (
                                            <ImageIcon className="absolute inset-0 m-auto h-6 w-6 text-muted-foreground" aria-hidden />
                                        )}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <p className="font-semibold">
                                            Room {room.room_number}
                                            {room.floor_number !== undefined && room.floor_number !== null ? (
                                                <span className="ml-1 text-sm font-normal text-muted-foreground">· Floor {room.floor_number}</span>
                                            ) : null}
                                        </p>
                                        <p className="truncate text-sm text-muted-foreground">{relName(room.type_id, "name") || "No type"}</p>
                                        <div className="mt-1 flex flex-wrap gap-1">
                                            <Badge
                                                variant="outline"
                                                className={cn(
                                                    "text-[11px]",
                                                    color && "border-[var(--status)] text-[var(--status)] dark:border-[color-mix(in_srgb,var(--status)_55%,white)] dark:text-[color-mix(in_srgb,var(--status)_45%,white)]",
                                                )}
                                                style={color ? ({ "--status": color } as CSSProperties) : undefined}
                                            >
                                                {statusName(room.operational_status_id, opStatuses)}
                                            </Badge>
                                            <Badge variant="secondary" className="text-[11px]">
                                                {statusName(room.housekeeping_status_id, hkStatuses)}
                                            </Badge>
                                            {room.is_ooo ? <Badge variant="destructive" className="text-[11px]">Out of Order</Badge> : null}
                                        </div>
                                    </div>
                                    <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                            <Button variant="ghost" size="icon" className="h-10 w-10 shrink-0" aria-label={`Actions for room ${room.room_number}`}>
                                                <MoreVertical className="h-4 w-4" />
                                            </Button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="end">
                                            <DropdownMenuItem
                                                onClick={() => {
                                                    setEditing(room);
                                                    setFormOpen(true);
                                                }}
                                            >
                                                <Edit className="mr-2 h-4 w-4" /> Edit
                                            </DropdownMenuItem>
                                            <DropdownMenuItem className="text-destructive" onClick={() => handleDelete(room)}>
                                                <Trash className="mr-2 h-4 w-4" /> Delete
                                            </DropdownMenuItem>
                                        </DropdownMenuContent>
                                    </DropdownMenu>
                                </MobileCard>
                            </li>
                        );
                    })}
                </ul>
            )}

            {/* Reused desktop form: same Zod schema and API calls. */}
            <RoomForm open={formOpen} onOpenChange={setFormOpen} initialData={editing ?? undefined} onSuccess={load} />
        </div>
    );
}
