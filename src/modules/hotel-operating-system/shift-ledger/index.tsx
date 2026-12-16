"use client";

import { useEffect, useState, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Clock, DoorOpen, DoorClosed, RotateCcw, Download } from "lucide-react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

import { ShiftStatCards } from "./components/stat-cards";
import { TransactionTable } from "./components/transaction-table";
import { OpenShiftDialog } from "./components/open-shift-dialog";
import { CloseShiftDialog } from "./components/close-shift-dialog";
import { HandoverStatusLink } from "../staff-operations/widgets";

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
    notes?: string;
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

interface RosterSummary {
    rosterStatus: string;
    clockedInCashiers: Array<{ id: string; name: string; shift: string }>;
}

export default function ShiftLedgerModule() {
    const [loading, setLoading] = useState(true);
    const [activeShift, setActiveShift] = useState<ActiveShift | null>(null);
    const [payments, setPayments] = useState<PaymentRecord[]>([]);
    const [charges, setCharges] = useState<ChargeRecord[]>([]);
    const [aggregates, setAggregates] = useState<Aggregates>({
        recognizedRevenue: 0,
        liabilities: 0,
        expectedCash: 0,
    });
    const [rosterSummary, setRosterSummary] = useState<RosterSummary | null>(null);

    // Dialog states
    const [openShiftDialog, setOpenShiftDialog] = useState(false);
    const [closeShiftDialog, setCloseShiftDialog] = useState(false);
    const [fetchError, setFetchError] = useState<string | null>(null);

    const fetchLedger = useCallback(async () => {
        setLoading(true);
        setFetchError(null);
        try {
            const res = await fetch("/api/hos/shift-ledger");
            if (!res.ok) throw new Error("Failed to load shift ledger");
            const result = await res.json();
            if (result.data) {
                setActiveShift(result.data.activeShift || null);
                setPayments(result.data.payments || []);
                setCharges(result.data.charges || []);
                setAggregates(
                    result.data.aggregates || {
                        recognizedRevenue: 0,
                        liabilities: 0,
                        expectedCash: 0,
                    }
                );
                setRosterSummary(result.data.rosterSummary || null);
            }
        } catch {
            setFetchError("Unable to load shift ledger. Please retry.");
            toast.error("Failed to load shift ledger data.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchLedger();
    }, [fetchLedger]);

    // Date display
    const today = new Date();
    const dateStr = today.toLocaleDateString("en-US", {
        weekday: "long",
        month: "long",
        day: "numeric",
    });

    const fmtTime = (iso: string) => {
        try {
            const dateStr = iso.endsWith("Z") || iso.includes("+") ? iso : `${iso}Z`;
            return new Date(dateStr).toLocaleString("en-PH", {
                timeZone: "Asia/Manila",
                month: "short",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit",
                hour12: true,
            });
        } catch {
            return iso;
        }
    };

    const handleExportShiftPdf = () => {
        const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
        const fmt = (n: number) =>
            `PHP ${n.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        const shiftLabel = activeShift ? `Shift #${activeShift.id}` : "No Active Shift";

        doc.setFontSize(16);
        doc.setFont("helvetica", "bold");
        doc.text(`Shift Ledger Handover Report (${shiftLabel})`, 14, 18);

        doc.setFontSize(10);
        doc.setFont("helvetica", "normal");
        doc.setTextColor(80);
        doc.text(`Generated: ${new Date().toLocaleString("en-PH")}`, 14, 25);
        doc.setTextColor(0);

        autoTable(doc, {
            startY: 32,
            head: [["Shift Summary Metric", "Amount"]],
            body: [
                ["Starting Cash", fmt(activeShift ? parseFloat(String(activeShift.starting_cash)) || 0 : 0)],
                ["Recognized Revenue", fmt(aggregates.recognizedRevenue)],
                ["Held Liabilities / Deposits", fmt(aggregates.liabilities)],
                ["Expected Cash Drawer", fmt(aggregates.expectedCash)],
            ],
            theme: "striped",
            headStyles: { fillColor: [24, 24, 27] },
        });

        const afterSummaryY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 75;

        autoTable(doc, {
            startY: afterSummaryY + 8,
            head: [["Payment Time", "Reservation", "Method", "Status", "Amount"]],
            body:
                payments.length > 0
                    ? payments.map((p) => [
                          fmtTime(p.payment_date),
                          `#${p.reservation_id}`,
                          p.payment_method,
                          p.status,
                          fmt(parseFloat(String(p.amount)) || 0),
                      ])
                    : [["-", "No shift payments recorded", "-", "-", fmt(0)]],
            theme: "striped",
            headStyles: { fillColor: [24, 24, 27] },
        });

        const fileTag = activeShift ? `Shift_${activeShift.id}` : "Summary";
        doc.save(`HOS_Shift_Ledger_${fileTag}.pdf`);
        toast.success(`Exported HOS_Shift_Ledger_${fileTag}.pdf`);
    };

    return (
        <div className="p-4 space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight">
                        Shift Ledger
                    </h1>
                    <div className="flex flex-wrap items-center gap-2 mt-1.5 text-muted-foreground">
                        <Clock className="h-4 w-4" />
                        <span className="text-sm">{dateStr}</span>
                        {rosterSummary ? (
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/60 px-2.5 py-0.5 text-xs text-foreground">
                                Roster ({rosterSummary.rosterStatus}):{" "}
                                {rosterSummary.clockedInCashiers.length > 0
                                    ? rosterSummary.clockedInCashiers
                                          .map((c) => `${c.name} (${c.shift})`)
                                          .join(", ")
                                    : "No clocked-in cashiers"}
                            </span>
                        ) : null}
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={handleExportShiftPdf}
                        disabled={loading}
                    >
                        <Download className="h-4 w-4 mr-2" />
                        Export PDF
                    </Button>

                    <Button
                        variant="outline"
                        size="sm"
                        onClick={fetchLedger}
                        disabled={loading}
                    >
                        <RotateCcw className="h-4 w-4 mr-2" />
                        Refresh
                    </Button>

                    {!activeShift ? (
                        <Button onClick={() => setOpenShiftDialog(true)}>
                            <DoorOpen className="h-4 w-4 mr-2" />
                            Open Shift
                        </Button>
                    ) : (
                        <Button
                            variant="destructive"
                            onClick={() => setCloseShiftDialog(true)}
                        >
                            <DoorClosed className="h-4 w-4 mr-2" />
                            Close Shift
                        </Button>
                    )}
                </div>
            </div>

            {fetchError ? (
                <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 flex items-center justify-between gap-4 text-sm text-destructive">
                    <span>{fetchError}</span>
                    <Button variant="outline" size="sm" onClick={fetchLedger}>
                        Retry
                    </Button>
                </div>
            ) : null}

            {/* Staff Operations: Front Desk handover sign-off for the shift that just ended */}
            <HandoverStatusLink />

            {/* Active Shift Banner */}
            {activeShift ? (
                <Card className="border-emerald-200 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/20">
                    <CardContent className="px-5 py-3 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <Badge className="bg-emerald-600 hover:bg-emerald-700 text-white">
                                Active
                            </Badge>
                            <span className="text-sm font-medium">
                                Shift #{activeShift.id}
                            </span>
                            <span className="text-sm text-muted-foreground">
                                Opened at {fmtTime(activeShift.opened_at)}
                            </span>
                        </div>
                    </CardContent>
                </Card>
            ) : (
                <Card className="border-amber-200 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/20">
                    <CardContent className="px-5 py-3 flex items-center gap-3">
                        <Badge
                            variant="outline"
                            className="border-amber-500 text-amber-700 dark:text-amber-400"
                        >
                            No Active Shift
                        </Badge>
                        <span className="text-sm text-muted-foreground">
                            Open a shift to begin tracking transactions.
                        </span>
                    </CardContent>
                </Card>
            )}

            {/* Stat Cards */}
            <ShiftStatCards
                recognizedRevenue={aggregates.recognizedRevenue}
                liabilities={aggregates.liabilities}
                expectedCash={aggregates.expectedCash}
                startingCash={
                    activeShift
                        ? parseFloat(String(activeShift.starting_cash)) || 0
                        : 0
                }
                isLoading={loading}
            />

            {/* Transaction Ledger */}
            <Card>
                <CardHeader className="pb-3">
                    <CardTitle className="text-lg">Transaction Ledger</CardTitle>
                </CardHeader>
                <CardContent>
                    <TransactionTable
                        payments={payments}
                        charges={charges}
                        isLoading={loading}
                    />
                </CardContent>
            </Card>

            {/* Dialogs */}
            <OpenShiftDialog
                open={openShiftDialog}
                onOpenChange={setOpenShiftDialog}
                onSuccess={fetchLedger}
            />
            <CloseShiftDialog
                open={closeShiftDialog}
                onOpenChange={setCloseShiftDialog}
                shiftId={activeShift?.id || null}
                expectedCash={aggregates.expectedCash}
                onSuccess={fetchLedger}
            />
        </div>
    );
}
