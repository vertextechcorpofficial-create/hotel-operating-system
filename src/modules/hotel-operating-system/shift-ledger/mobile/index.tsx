"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { DoorClosed, DoorOpen, Receipt, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
    MobileCard,
    MobileChips,
    MobileEmpty,
    MobileError,
    MobileListSkeleton,
    MobilePageHeading,
    MobileSection,
    MobileStat,
    php,
} from "@/modules/hotel-operating-system/hos-mobile/components/ui";
import { OpenShiftDialog } from "../components/open-shift-dialog";
import { CloseShiftDialog } from "../components/close-shift-dialog";

// Same shapes as the desktop module (GET /api/hos/shift-ledger).
interface ActiveShift {
    id: number;
    user_id: number | null;
    opened_at: string;
    starting_cash: number;
    status: string;
}
interface PaymentRecord {
    id: number;
    reservation_id: number;
    amount: number;
    payment_method: string;
    payment_date: string;
    reference_number?: string;
    status: string;
}
interface ChargeRecord {
    id: number;
    reservation_id: number;
    charge_type: string;
    description: string;
    amount: number;
    charge_date: string;
}
interface Aggregates {
    recognizedRevenue: number;
    liabilities: number;
    expectedCash: number;
}
interface Entry {
    key: string;
    kind: "Payment" | "Charge";
    reservationId: number;
    title: string;
    sub: string;
    amount: number;
    status: string;
    date: string;
}

type Filter = "all" | "Payment" | "Charge";

const num = (v: unknown) => parseFloat(String(v)) || 0;

function fmtTime(iso: string) {
    try {
        const s = iso.endsWith("Z") || iso.includes("+") ? iso : `${iso}Z`;
        return new Date(s).toLocaleString("en-PH", { timeZone: "Asia/Manila", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: true });
    } catch {
        return iso;
    }
}

function statusClass(status: string) {
    const s = status.toLowerCase();
    if (s === "settled" || s === "completed") return "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400";
    if (s === "liability held") return "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-400";
    if (s === "refunded" || s === "voided") return "border-destructive/30 bg-destructive/10 text-destructive";
    return "";
}

export default function ShiftLedgerMobile() {
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [shift, setShift] = useState<ActiveShift | null>(null);
    const [payments, setPayments] = useState<PaymentRecord[]>([]);
    const [charges, setCharges] = useState<ChargeRecord[]>([]);
    const [agg, setAgg] = useState<Aggregates>({ recognizedRevenue: 0, liabilities: 0, expectedCash: 0 });
    const [filter, setFilter] = useState<Filter>("all");
    const [openDlg, setOpenDlg] = useState(false);
    const [closeDlg, setCloseDlg] = useState(false);

    const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const res = await fetch("/api/hos/shift-ledger");
            if (!res.ok) throw new Error();
            const json = await res.json();
            setShift(json.data?.activeShift ?? null);
            setPayments(json.data?.payments ?? []);
            setCharges(json.data?.charges ?? []);
            setAgg(json.data?.aggregates ?? { recognizedRevenue: 0, liabilities: 0, expectedCash: 0 });
        } catch {
            setError("Unable to load shift ledger.");
            toast.error("Failed to load shift ledger data.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const entries = useMemo<Entry[]>(() => {
        const list: Entry[] = [
            ...payments.map((p) => ({
                key: `p-${p.id}`,
                kind: "Payment" as const,
                reservationId: p.reservation_id,
                title: p.payment_method,
                sub: p.reference_number ? `Ref ${p.reference_number}` : "Payment",
                amount: num(p.amount),
                status: p.status,
                date: p.payment_date,
            })),
            ...charges.map((c) => ({
                key: `c-${c.id}`,
                kind: "Charge" as const,
                reservationId: c.reservation_id,
                title: c.charge_type,
                sub: c.description,
                amount: num(c.amount),
                status: "Charge",
                date: c.charge_date,
            })),
        ];
        return list
            .filter((e) => filter === "all" || e.kind === filter)
            .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    }, [payments, charges, filter]);

    return (
        <div className="space-y-4 pb-4">
            <MobilePageHeading
                title="Shift Ledger"
                subtitle={new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
                action={
                    <Button variant="outline" size="icon" className="h-10 w-10 rounded-xl" aria-label="Refresh" onClick={load} disabled={loading}>
                        <RotateCcw className={cn("h-4 w-4", loading && "animate-spin")} />
                    </Button>
                }
            />

            {error ? <MobileError message={error} onRetry={load} /> : null}

            <MobileCard
                className={
                    shift
                        ? "border-emerald-200 bg-emerald-50/60 dark:border-emerald-800 dark:bg-emerald-950/20"
                        : "border-amber-200 bg-amber-50/60 dark:border-amber-800 dark:bg-amber-950/20"
                }
            >
                <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                        {shift ? (
                            <>
                                <p className="font-semibold">Shift #{shift.id} active</p>
                                <p className="text-sm text-muted-foreground">Opened {fmtTime(shift.opened_at)}</p>
                            </>
                        ) : (
                            <>
                                <p className="font-semibold">No active shift</p>
                                <p className="text-sm text-muted-foreground">Open one to track transactions.</p>
                            </>
                        )}
                    </div>
                </div>
                {shift ? (
                    <Button variant="destructive" className="mt-3 h-11 w-full rounded-xl" onClick={() => setCloseDlg(true)}>
                        <DoorClosed className="mr-2 h-4 w-4" />
                        Close shift
                    </Button>
                ) : (
                    <Button className="mt-3 h-11 w-full rounded-xl" onClick={() => setOpenDlg(true)} disabled={loading}>
                        <DoorOpen className="mr-2 h-4 w-4" />
                        Open shift
                    </Button>
                )}
            </MobileCard>

            <div className="grid grid-cols-2 gap-2">
                <MobileStat label="Starting cash" value={loading ? "–" : php(shift ? num(shift.starting_cash) : 0)} />
                <MobileStat label="Expected drawer" tone="green" value={loading ? "–" : php(agg.expectedCash)} />
                <MobileStat label="Revenue" tone="blue" value={loading ? "–" : php(agg.recognizedRevenue)} />
                <MobileStat label="Liabilities held" tone="amber" value={loading ? "–" : php(agg.liabilities)} />
            </div>

            <MobileSection title="Transactions">
                <MobileChips<Filter>
                    label="Transaction type"
                    value={filter}
                    onChange={setFilter}
                    options={[
                        { value: "all", label: "All" },
                        { value: "Payment", label: `Payments (${payments.length})` },
                        { value: "Charge", label: `Charges (${charges.length})` },
                    ]}
                />
                {loading ? (
                    <MobileListSkeleton rows={4} />
                ) : entries.length === 0 ? (
                    <MobileEmpty icon={<Receipt className="h-6 w-6" />} title="No transactions in this shift" />
                ) : (
                    <ul className="space-y-2">
                        {entries.map((e) => (
                            <li key={e.key}>
                                <MobileCard className="py-3">
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <p className="truncate text-sm font-semibold">{e.title}</p>
                                            <p className="truncate text-xs text-muted-foreground">
                                                Res #{e.reservationId} · {e.sub}
                                            </p>
                                            <p className="text-xs text-muted-foreground">{fmtTime(e.date)}</p>
                                        </div>
                                        <div className="flex shrink-0 flex-col items-end gap-1">
                                            <span className={cn("text-sm font-bold tabular-nums", e.kind === "Payment" ? "text-emerald-600 dark:text-emerald-400" : "")}>
                                                {e.kind === "Payment" ? "+" : ""}
                                                {php(e.amount)}
                                            </span>
                                            <Badge variant="outline" className={cn("text-[11px]", statusClass(e.status))}>
                                                {e.status}
                                            </Badge>
                                        </div>
                                    </div>
                                </MobileCard>
                            </li>
                        ))}
                    </ul>
                )}
            </MobileSection>

            {/* Reused desktop dialogs: same API calls and cash variance logic. */}
            <OpenShiftDialog open={openDlg} onOpenChange={setOpenDlg} onSuccess={load} />
            <CloseShiftDialog open={closeDlg} onOpenChange={setCloseDlg} shiftId={shift?.id ?? null} expectedCash={agg.expectedCash} onSuccess={load} />
        </div>
    );
}
