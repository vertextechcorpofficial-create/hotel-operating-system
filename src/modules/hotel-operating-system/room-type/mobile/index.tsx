"use client";

import { useEffect, useState } from "react";
import { BedDouble, Edit, MoreVertical, Plus, Ruler, Trash, Users } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import {
    MobileCard,
    MobileEmpty,
    MobileError,
    MobileListSkeleton,
    MobilePageHeading,
    php,
} from "@/modules/hotel-operating-system/hos-mobile/components/ui";
import { RoomTypeForm } from "../components/type-form";

// Same shape as the desktop data-table (GET /api/hos/room-type).
interface RoomTypeRow {
    id: string;
    name: string;
    price: number;
    max_adults: number;
    max_children: number;
    bed: string;
    description?: string;
    original_price?: number;
    sqm?: string;
    badge?: string;
}

export default function RoomTypeMobile() {
    const [rows, setRows] = useState<RoomTypeRow[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [formOpen, setFormOpen] = useState(false);
    const [editing, setEditing] = useState<RoomTypeRow | null>(null);
    const [expanded, setExpanded] = useState<string | null>(null);

    const load = async () => {
        setLoading(true);
        setError(null);
        try {
            const res = await fetch("/api/hos/room-type");
            if (!res.ok) throw new Error();
            const json = await res.json();
            setRows(json.data ?? []);
        } catch {
            setError("Unable to load room types.");
            toast.error("Failed to fetch room types");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        load();
    }, []);

    const handleDelete = async (row: RoomTypeRow) => {
        if (!confirm(`Delete room type "${row.name}"?`)) return;
        try {
            const res = await fetch(`/api/hos/room-type/${row.id}`, { method: "DELETE" });
            if (!res.ok) throw new Error();
            toast.success("Room type deleted successfully");
            load();
        } catch {
            toast.error("Failed to delete room type");
        }
    };

    return (
        <div className="space-y-4 pb-4">
            <MobilePageHeading
                title="Room Types"
                subtitle={loading ? "Loading…" : `${rows.length} types`}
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

            {loading ? (
                <MobileListSkeleton rows={4} />
            ) : rows.length === 0 ? (
                <MobileEmpty icon={<BedDouble className="h-6 w-6" />} title="No room types yet" description="Tap Add to create one." />
            ) : (
                <ul className="space-y-2">
                    {rows.map((row) => {
                        const open = expanded === row.id;
                        const discounted = row.original_price && Number(row.original_price) > Number(row.price);
                        return (
                            <li key={row.id}>
                                <MobileCard>
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <p className="font-semibold">{row.name}</p>
                                                {row.badge ? <Badge variant="secondary" className="text-[11px]">{row.badge}</Badge> : null}
                                            </div>
                                            <p className="mt-0.5 text-lg font-bold tabular-nums">
                                                {php(Number(row.price))}
                                                <span className="text-xs font-normal text-muted-foreground"> / night</span>
                                                {discounted ? (
                                                    <span className="ml-2 text-xs font-normal text-muted-foreground line-through">{php(Number(row.original_price))}</span>
                                                ) : null}
                                            </p>
                                        </div>
                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                                <Button variant="ghost" size="icon" className="h-10 w-10 shrink-0" aria-label={`Actions for ${row.name}`}>
                                                    <MoreVertical className="h-4 w-4" />
                                                </Button>
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent align="end">
                                                <DropdownMenuItem
                                                    onClick={() => {
                                                        setEditing(row);
                                                        setFormOpen(true);
                                                    }}
                                                >
                                                    <Edit className="mr-2 h-4 w-4" /> Edit
                                                </DropdownMenuItem>
                                                <DropdownMenuItem className="text-destructive" onClick={() => handleDelete(row)}>
                                                    <Trash className="mr-2 h-4 w-4" /> Delete
                                                </DropdownMenuItem>
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                    </div>
                                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                                        <span className="flex items-center gap-1">
                                            <Users className="h-4 w-4" />
                                            {row.max_adults} adults, {row.max_children} kids
                                        </span>
                                        <span className="flex items-center gap-1">
                                            <BedDouble className="h-4 w-4" />
                                            {row.bed}
                                        </span>
                                        {row.sqm ? (
                                            <span className="flex items-center gap-1">
                                                <Ruler className="h-4 w-4" />
                                                {row.sqm} sqm
                                            </span>
                                        ) : null}
                                    </div>
                                    {row.description ? (
                                        <button type="button" onClick={() => setExpanded(open ? null : row.id)} className="mt-2 w-full text-left text-sm text-muted-foreground">
                                            <span className={open ? "" : "line-clamp-2"}>{row.description}</span>
                                            <span className="text-xs text-primary">{open ? "Show less" : "Show more"}</span>
                                        </button>
                                    ) : null}
                                </MobileCard>
                            </li>
                        );
                    })}
                </ul>
            )}

            {/* Reused desktop form: same Zod schema and API calls. */}
            <RoomTypeForm open={formOpen} onOpenChange={setFormOpen} initialData={editing ?? undefined} onSuccess={load} />
        </div>
    );
}
