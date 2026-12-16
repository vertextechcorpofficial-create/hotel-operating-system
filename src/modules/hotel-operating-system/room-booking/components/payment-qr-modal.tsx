"use client";

import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CreditCard, Check, QrCode, Loader2, Smartphone, ExternalLink } from "lucide-react";
import { initiateMockPaymentSession } from "../services/paymongo-mock.service";

interface PaymentQrModalProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    bookingData: {
        reservationId: number;
        guestName: string;
        roomTypeName: string;
        roomNumber: string;
        nights: number;
        basePrice: number;
        totalAmount: number;
        paymentMethod: string;
        paymentAmount: number;
    };
    onPaymentComplete: () => void;
}

export function PaymentQrModal({ open, onOpenChange, bookingData, onPaymentComplete }: PaymentQrModalProps) {
    const [referenceNumber, setReferenceNumber] = useState("");
    const [refError, setRefError] = useState<string | null>(null);
    const [verifying, setVerifying] = useState(false);
    const [verified, setVerified] = useState(false);
    const [checkoutUrl, setCheckoutUrl] = useState("");
    const [loadingCheckout, setLoadingCheckout] = useState(false);

    useEffect(() => {
        if (open && bookingData) {
            setLoadingCheckout(true);
            initiateMockPaymentSession({
                amount: bookingData.paymentAmount,
                guestName: bookingData.guestName,
                guestEmail: "",
                roomName: bookingData.roomTypeName,
                reservationId: bookingData.reservationId.toString(),
            }).then((res) => {
                if (res.success && res.checkoutUrl) {
                    setCheckoutUrl(res.checkoutUrl);
                }
                setLoadingCheckout(false);
            }).catch(() => {
                setLoadingCheckout(false);
            });
        }
    }, [open, bookingData]);

    const remainingBalance = bookingData.totalAmount - bookingData.paymentAmount;

    const validateReferenceNumber = (raw: string): string | null => {
        const ref = raw.trim();
        if (!ref) return "Payment reference number is required.";
        const isSequentialDummy =
            "01234567890123456789".includes(ref) ||
            "98765432109876543210".includes(ref);
        if (/(.)\1{5,}/.test(ref) || isSequentialDummy) {
            return "Reference number appears invalid (dummy or repeated pattern).";
        }
        if (bookingData.paymentMethod === "GCash") {
            if (!/^\d{13}$/.test(ref)) {
                return `GCash reference number must be exactly 13 digits (${ref.length}/13 entered).`;
            }
            return null;
        }
        if (bookingData.paymentMethod === "PayMaya") {
            if (!/^[A-Za-z0-9]{12,16}$/.test(ref)) {
                return `PayMaya reference number must be 12–16 alphanumeric characters (${ref.length} entered).`;
            }
            return null;
        }
        if (!/^[A-Za-z0-9-]{8,20}$/.test(ref)) {
            return "Reference number must be 8–20 alphanumeric characters.";
        }
        return null;
    };

    const handleVerifyPayment = async () => {
        const trimmedRef = referenceNumber.trim();
        const err = validateReferenceNumber(trimmedRef);
        if (err) {
            setRefError(err);
            return;
        }
        setRefError(null);

        setVerifying(true);
        try {
            const existingRes = await fetch(
                `/api/hos/folio?reservationId=${encodeURIComponent(String(bookingData.reservationId))}`,
                { cache: "no-store" }
            );
            if (existingRes.ok) {
                const existingJson = (await existingRes.json()) as {
                    data?: { transactions?: Array<{ reference_number?: string }> };
                };
                const txs = existingJson.data?.transactions || [];
                if (
                    txs.some(
                        (tx) =>
                            tx.reference_number &&
                            tx.reference_number.trim().toLowerCase() === trimmedRef.toLowerCase()
                    )
                ) {
                    setRefError("This payment reference number has already been recorded.");
                    setVerifying(false);
                    return;
                }
            }

            const paidVal = bookingData.paymentAmount;
            const roomPayAmount = Math.max(0, paidVal - 1000);
            const depositAmount = Math.min(paidVal, 1000);

            if (roomPayAmount > 0) {
                const res = await fetch("/api/hos/folio", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        type: "payment",
                        reservationId: bookingData.reservationId,
                        amount: roomPayAmount,
                        payment_method: bookingData.paymentMethod,
                        reference_number: trimmedRef,
                        notes: `Manual reference entry (pending reconciliation) via ${bookingData.paymentMethod}`,
                    }),
                });
                if (!res.ok) {
                    const errJson = (await res.json().catch(() => ({}))) as { error?: string };
                    throw new Error(errJson.error || "Failed to record room payment");
                }
            }

            if (depositAmount > 0) {
                const res = await fetch("/api/hos/folio", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        type: "payment",
                        reservationId: bookingData.reservationId,
                        amount: depositAmount,
                        payment_method: bookingData.paymentMethod,
                        reference_number: trimmedRef,
                        notes: "Incidental Deposit Hold (pending reconciliation)",
                    }),
                });
                if (!res.ok) {
                    const errJson = (await res.json().catch(() => ({}))) as { error?: string };
                    throw new Error(errJson.error || "Failed to record deposit payment");
                }
            }

            setVerified(true);

            // Show success animation for 2 seconds then complete
            setTimeout(() => {
                setVerified(false);
                setReferenceNumber("");
                setRefError(null);
                onPaymentComplete();
            }, 2000);
        } catch (err) {
            setRefError(
                err instanceof Error
                    ? err.message
                    : "Unable to verify payment right now. Please retry."
            );
            setVerifying(false);
        }
    };

    const handleSkipPayment = () => {
        setReferenceNumber("");
        setVerified(false);
        onPaymentComplete();
    };

    // Generate a mock QR code pattern using SVG
    const MockQrCode = () => {
        const size = 200;
        const cellSize = 8;
        const cells = size / cellSize;
        // Deterministic pattern based on reservation data
        const seed = bookingData.reservationId + bookingData.paymentAmount;

        const rects = [];
        for (let y = 0; y < cells; y++) {
            for (let x = 0; x < cells; x++) {
                // Create finder patterns (top-left, top-right, bottom-left)
                const isFinderArea =
                    (x < 7 && y < 7) ||
                    (x >= cells - 7 && y < 7) ||
                    (x < 7 && y >= cells - 7);

                const isFinderBorder =
                    isFinderArea &&
                    (x === 0 || x === 6 || y === 0 || y === 6 ||
                        x === cells - 7 || x === cells - 1 ||
                        y === cells - 7 || y === cells - 1);

                const isFinderInner =
                    isFinderArea &&
                    ((x >= 2 && x <= 4 && y >= 2 && y <= 4) ||
                        (x >= cells - 5 && x <= cells - 3 && y >= 2 && y <= 4) ||
                        (x >= 2 && x <= 4 && y >= cells - 5 && y <= cells - 3));

                let fill = false;
                if (isFinderBorder || isFinderInner) {
                    fill = true;
                } else if (!isFinderArea) {
                    // Pseudo-random fill for data area
                    const hash = ((x * 31 + y * 17 + seed * 7) % 100);
                    fill = hash < 40;
                }

                if (fill) {
                    rects.push(
                        <rect
                            key={`${x}-${y}`}
                            x={x * cellSize}
                            y={y * cellSize}
                            width={cellSize}
                            height={cellSize}
                            rx={1}
                            className="fill-neutral-950"
                        />
                    );
                }
            }
        }

        return (
            <svg viewBox={`0 0 ${size} ${size}`} className="w-full h-full">
                {rects}
            </svg>
        );
    };

    const getPaymentMethodColor = () => {
        switch (bookingData.paymentMethod) {
            case "GCash": return "from-blue-600 to-blue-500";
            case "PayMaya": return "from-green-600 to-green-500";
            case "Credit Card": return "from-violet-600 to-violet-500";
            default: return "from-gray-600 to-gray-500";
        }
    };

    return (
        <Dialog open={open} onOpenChange={verified ? undefined : onOpenChange}>
            <DialogContent className="sm:max-w-[720px] border-none shadow-2xl bg-background rounded-2xl overflow-hidden p-0">
                <DialogHeader className="sr-only">
                    <DialogTitle>Payment Verification</DialogTitle>
                    <DialogDescription>Verify payment for reservation</DialogDescription>
                </DialogHeader>

                {/* Success overlay */}
                {verified && (
                    <div className="absolute inset-0 z-50 flex items-center justify-center bg-background/95 backdrop-blur-sm animate-in fade-in duration-300">
                        <div className="text-center space-y-4 animate-in zoom-in-50 duration-500">
                            <div className="mx-auto w-20 h-20 rounded-full bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center">
                                <Check className="h-10 w-10 text-emerald-600 dark:text-emerald-400 animate-in zoom-in-0 duration-500" />
                            </div>
                            <div className="space-y-1">
                                <p className="text-xl font-bold text-foreground">Payment Verified!</p>
                                <p className="text-sm text-muted-foreground">
                                    ₱{bookingData.paymentAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })} received via {bookingData.paymentMethod}
                                </p>
                            </div>
                        </div>
                    </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-0">
                    {/* Left: Breakdown */}
                    <div className="p-6 space-y-5 border-r border-muted/60">
                        <div className="space-y-1">
                            <h2 className="text-lg font-bold tracking-tight text-foreground flex items-center gap-2">
                                <CreditCard className="h-5 w-5 text-muted-foreground" />
                                Reservation Breakdown
                            </h2>
                            <p className="text-xs text-muted-foreground">
                                {bookingData.guestName} &bull; {bookingData.roomTypeName}
                                {bookingData.roomNumber && ` &bull; Room ${bookingData.roomNumber}`}
                            </p>
                        </div>

                        {/* Charges */}
                        <div className="bg-muted/30 rounded-xl border border-muted/50 overflow-hidden">
                            <div className="px-4 py-2.5 bg-muted/40 border-b border-muted/50">
                                <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Account Ledger</p>
                            </div>
                            <div className="divide-y divide-muted/40">
                                <div className="flex justify-between items-center px-4 py-3">
                                    <div>
                                        <p className="text-sm font-medium text-foreground">Base Room Charge</p>
                                        <p className="text-xs text-muted-foreground">
                                            ₱{bookingData.basePrice.toLocaleString()} × {bookingData.nights} {bookingData.nights === 1 ? "night" : "nights"}
                                        </p>
                                    </div>
                                    <span className="text-sm font-semibold text-foreground">
                                        ₱{(bookingData.basePrice * bookingData.nights).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                    </span>
                                </div>
                                <div className="flex justify-between items-center px-4 py-3">
                                    <div>
                                        <p className="text-sm font-medium text-foreground">Deposit Insurance</p>
                                        <p className="text-xs text-muted-foreground">
                                            Refundable incidental deposit
                                        </p>
                                    </div>
                                    <span className="text-sm font-semibold text-foreground">
                                        ₱1,000.00
                                    </span>
                                </div>
                            </div>
                            <div className="flex justify-between items-center px-4 py-2.5 bg-muted/40 border-t border-muted/50">
                                <span className="text-xs font-bold text-muted-foreground">Total Charges</span>
                                <span className="text-sm font-bold text-foreground">
                                    ₱{bookingData.totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                </span>
                            </div>
                        </div>

                        {/* Payment Summary */}
                        <div className="space-y-2">
                            <div className="flex justify-between text-sm text-muted-foreground">
                                <span>Amount to Pay Now</span>
                                <span className="font-semibold text-foreground">
                                    ₱{bookingData.paymentAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                </span>
                            </div>
                            {remainingBalance > 0 && (
                                <div className="flex justify-between text-sm">
                                    <span className="text-muted-foreground">Remaining Balance</span>
                                    <span className="font-semibold text-amber-600 dark:text-amber-400">
                                        ₱{remainingBalance.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                    </span>
                                </div>
                            )}
                        </div>

                        {/* Method badge */}
                        <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold text-white bg-gradient-to-r ${getPaymentMethodColor()}`}>
                            <Smartphone className="h-3.5 w-3.5" />
                            {bookingData.paymentMethod}
                        </div>
                    </div>

                    {/* Right: QR Code + Verification */}
                    <div className="p-6 flex flex-col items-center justify-between gap-5 bg-muted/10">
                        <div className="text-center space-y-2">
                            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                                <QrCode className="h-3.5 w-3.5" />
                                Scan to Pay
                            </div>
                            <p className="text-xs text-muted-foreground">
                                Guest scans this QR code with their {bookingData.paymentMethod} app
                            </p>
                        </div>

                        {/* QR Code */}
                        <div className="w-44 h-44 p-3 bg-white rounded-2xl shadow-lg border border-muted/30 flex items-center justify-center relative">
                            {loadingCheckout ? (
                                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                            ) : (
                                <MockQrCode />
                            )}
                        </div>

                        {/* Live/Mock Checkout Link Helper */}
                        {checkoutUrl && !loadingCheckout && (
                            <a
                                href={checkoutUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline font-semibold"
                            >
                                Open PayMongo Checkout
                                <ExternalLink className="h-3 w-3" />
                            </a>
                        )}

                        {/* Reference Input + Verify */}
                        <div className="w-full space-y-3">
                            <div className="space-y-1.5">
                                <Label htmlFor="qr-ref" className="text-xs font-semibold text-muted-foreground">
                                    Enter Payment Reference Number
                                </Label>
                                <Input
                                    id="qr-ref"
                                    placeholder={
                                        bookingData.paymentMethod === "GCash"
                                            ? "13-digit GCash ref (e.g. 9012345678901)"
                                            : bookingData.paymentMethod === "PayMaya"
                                            ? "12–16 char PayMaya ref"
                                            : "8–20 char reference code"
                                    }
                                    maxLength={40}
                                    value={referenceNumber}
                                    onChange={(e) => {
                                        const val = e.target.value;
                                        setReferenceNumber(val);
                                        setRefError(val.trim() ? validateReferenceNumber(val) : null);
                                    }}
                                    className={`rounded-xl border text-center font-mono text-sm ${
                                        refError ? "border-destructive" : "border-muted-foreground/20"
                                    }`}
                                    disabled={verifying || verified}
                                />
                                {refError ? (
                                    <p className="text-[11px] font-medium text-destructive text-center">
                                        {refError}
                                    </p>
                                ) : (
                                    <p className="text-[10px] text-muted-foreground text-center italic">
                                        {bookingData.paymentMethod === "GCash"
                                            ? `Enter the exact 13-digit GCash reference number (${referenceNumber.trim().length}/13)`
                                            : bookingData.paymentMethod === "PayMaya"
                                            ? `Enter the 12–16 character PayMaya reference (${referenceNumber.trim().length} chars)`
                                            : "Read the reference code from the guest's payment confirmation screen"}
                                    </p>
                                )}
                            </div>

                            <Button
                                onClick={handleVerifyPayment}
                                disabled={
                                    !referenceNumber.trim() ||
                                    Boolean(validateReferenceNumber(referenceNumber)) ||
                                    verifying ||
                                    verified
                                }
                                className="w-full rounded-xl bg-foreground text-background hover:bg-foreground/90 font-bold py-5 text-sm transition-all duration-150 flex items-center justify-center gap-2 shadow-md"
                            >
                                {verifying ? (
                                    <>
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                        Verifying Payment...
                                    </>
                                ) : (
                                    <>
                                        <Check className="h-4 w-4" />
                                        Verify &amp; Complete Payment
                                    </>
                                )}
                            </Button>

                            <Button
                                variant="ghost"
                                onClick={handleSkipPayment}
                                disabled={verifying || verified}
                                className="w-full text-xs text-muted-foreground hover:text-foreground"
                            >
                                Skip — Record payment later
                            </Button>
                        </div>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}
