"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { QRCodeSVG } from "qrcode.react";
import { Camera, Mail, QrCode, X } from "lucide-react";
import type { QrReservationRecord } from "../types";

const BarcodeScannerComponent = dynamic(
  () => import("react-qr-barcode-scanner"),
  { ssr: false }
);

interface ScannerModalProps {
  open: boolean;
  reservations: QrReservationRecord[];
  submitting: boolean;
  onClose: () => void;
  onLookup: (query: string, viaScan: boolean) => Promise<void>;
  onLogAudit: (type: string, details: string) => void;
}

export function ScannerModal({
  open,
  reservations,
  submitting,
  onClose,
  onLookup,
  onLogAudit,
}: ScannerModalProps) {
  const [camMode, setCamMode] = useState<
    "simulated" | "live" | "denied" | "damaged"
  >("simulated");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [manualQuery, setManualQuery] = useState("");

  if (!open) return null;

  const handleToggleDenied = () => {
    if (camMode === "denied") {
      setCamMode("simulated");
      setErrorMsg(null);
      return;
    }
    setCamMode("denied");
    setErrorMsg(
      "Camera permission denied. Use the instant Manual Confirmation Code fallback below."
    );
    onLogAudit(
      "Scanner Fallback",
      "Camera permission denied — routed agent to manual lookup."
    );
  };

  const handleDamagedQr = () => {
    setCamMode("damaged");
    setErrorMsg(
      "Unreadable / damaged QR voucher. Enter the guest confirmation code below."
    );
    onLogAudit(
      "Scanner Fallback",
      "Damaged/unreadable QR voucher — routed agent to manual lookup."
    );
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = manualQuery.trim();
    if (!q) {
      setErrorMsg("Enter a confirmation code or signed QR token.");
      return;
    }
    setErrorMsg(null);
    await onLookup(q, false);
  };

  const quickTestItems = reservations.slice(0, 4);

  return (
    <div className="fixed inset-0 bg-slate-950/45 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div className="bg-card text-card-foreground rounded-2xl border border-border shadow-xl max-w-2xl w-full max-h-[92vh] overflow-y-auto animate-in fade-in zoom-in-95 duration-200 ease-out">
        <div className="px-5 py-4 border-b border-border flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
              <QrCode className="w-4 h-4 text-[#2563EB] dark:text-blue-400" />
              Live Camera QR Scanner
            </h3>
            <p className="text-[11px] text-muted-foreground font-mono">
              react-qr-barcode-scanner · Instant fallback to manual lookup
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close scanner"
            className="text-muted-foreground hover:text-foreground p-1 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Viewfinder */}
          <div className="relative w-full aspect-video rounded-xl bg-slate-950 overflow-hidden flex items-center justify-center border border-slate-800">
            {camMode === "live" ? (
              <div className="w-full h-full flex items-center justify-center">
                <BarcodeScannerComponent
                  width={560}
                  height={315}
                  onUpdate={(_err, result) => {
                    const text = result?.getText?.();
                    if (text) {
                      setCamMode("simulated");
                      void onLookup(text, true);
                    }
                  }}
                  onError={() => {
                    setCamMode("denied");
                    setErrorMsg(
                      "Webcam unavailable or permission denied. Use manual confirmation code lookup below."
                    );
                  }}
                />
              </div>
            ) : camMode === "denied" ? (
              <div className="p-6 text-center max-w-md space-y-1.5">
                <div className="text-sm font-bold text-rose-400">
                  Camera Permission Denied
                </div>
                <p className="text-xs text-slate-300">
                  Browser webcam access is blocked. Use the manual confirmation
                  code fallback below.
                </p>
              </div>
            ) : camMode === "damaged" ? (
              <div className="p-6 text-center max-w-md space-y-1.5">
                <div className="text-sm font-bold text-amber-400">
                  Damaged / Unreadable QR Code
                </div>
                <p className="text-xs text-slate-300">
                  Unable to decode QR matrix. Enter the guest&apos;s
                  confirmation code below.
                </p>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center">
                <div className="w-44 h-44 border-2 border-slate-600 rounded-lg relative overflow-hidden">
                  <div className="absolute top-0 left-0 w-4 h-4 border-t-2 border-l-2 border-[#2563EB]" />
                  <div className="absolute top-0 right-0 w-4 h-4 border-t-2 border-r-2 border-[#2563EB]" />
                  <div className="absolute bottom-0 left-0 w-4 h-4 border-b-2 border-l-2 border-[#2563EB]" />
                  <div className="absolute bottom-0 right-0 w-4 h-4 border-b-2 border-r-2 border-[#2563EB]" />
                  <div className="w-full h-0.5 bg-[#2563EB] shadow-[0_0_10px_#2563EB] animate-pulse mt-20" />
                </div>
                <span className="mt-3 text-[11px] font-mono text-slate-300">
                  Ready to scan signed VOS-QR token...
                </span>
              </div>
            )}
          </div>

          {/* Quick-Test Scans */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                Quick-Test Guest QR Scans
              </span>
              <button
                type="button"
                onClick={() =>
                  setCamMode((prev) =>
                    prev === "live" ? "simulated" : "live"
                  )
                }
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-border bg-muted/60 hover:bg-muted text-[11px] font-semibold text-foreground transition cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                {camMode === "live" ? "Stop Live Webcam" : "Enable Live Webcam"}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              {quickTestItems.map((res) => (
                <button
                  key={res.id}
                  type="button"
                  disabled={submitting}
                  onClick={() => void onLookup(res.qrToken, true)}
                  className="p-2.5 rounded-lg border border-border hover:border-[#2563EB] hover:bg-blue-50/50 dark:hover:bg-blue-950/30 text-left transition cursor-pointer disabled:opacity-50"
                >
                  <div className="font-bold text-foreground">
                    {res.guestName}{" "}
                    <span className="text-[10px] font-medium text-muted-foreground">
                      ({res.isEarlyArrival ? "Early Arrival" : res.status})
                    </span>
                  </div>
                  <div className="font-mono text-[11px] text-muted-foreground">
                    {res.qrToken}
                  </div>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={handleToggleDenied}
                className="px-3 py-1.5 rounded-lg border border-border hover:bg-muted text-xs font-semibold text-muted-foreground hover:text-foreground transition cursor-pointer"
              >
                {camMode === "denied"
                  ? "Restore Camera Access"
                  : "Simulate Camera Permission Denied"}
              </button>
              <button
                type="button"
                onClick={handleDamagedQr}
                className="px-3 py-1.5 rounded-lg border border-border hover:bg-muted text-xs font-semibold text-muted-foreground hover:text-foreground transition cursor-pointer"
              >
                Simulate Damaged / Unreadable QR
              </button>
            </div>
          </div>

          {errorMsg ? (
            <div className="rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 p-3 text-xs text-rose-700 dark:text-rose-300 font-medium">
              {errorMsg}
            </div>
          ) : null}

          {/* Manual Fallback */}
          <form
            onSubmit={handleManualSubmit}
            className="pt-3 border-t border-border space-y-1.5"
          >
            <label className="block text-xs font-bold text-foreground">
              Manual Confirmation Code / Token Fallback
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={manualQuery}
                onChange={(e) => setManualQuery(e.target.value)}
                placeholder="e.g. RES-2026-8841 or VOS-QR-9F3A-7C12-E84B"
                className="flex-1 rounded-lg border border-border bg-background px-3 py-2 font-mono text-xs text-foreground focus:outline-none focus:border-[#2563EB]"
              />
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white text-xs font-semibold transition cursor-pointer"
              >
                Lookup
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

interface VoucherModalProps {
  reservation: QrReservationRecord | null;
  submitting: boolean;
  onClose: () => void;
  onResend: (reservationId: string) => Promise<void>;
}

export function VoucherPreviewModal({
  reservation,
  submitting,
  onClose,
  onResend,
}: VoucherModalProps) {
  if (!reservation) return null;

  return (
    <div className="fixed inset-0 bg-slate-950/45 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div className="bg-card text-card-foreground rounded-2xl border border-border shadow-xl max-w-lg w-full overflow-hidden animate-in fade-in zoom-in-95 duration-200 ease-out">
        <div className="px-5 py-4 border-b border-border flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
              <Mail className="w-4 h-4 text-[#2563EB] dark:text-blue-400" />
              Nodemailer QR Voucher Preview
            </h3>
            <p className="text-[11px] text-muted-foreground font-mono">
              qrcode.react · Signed non-guessable token
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close voucher modal"
            className="text-muted-foreground hover:text-foreground p-1 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <div className="p-3 rounded-lg bg-muted/50 border border-border space-y-1">
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">To:</span>
              <span className="font-mono text-foreground truncate">
                {reservation.email}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Subject:</span>
              <span className="font-semibold text-foreground text-right">
                Manila Bayfront QR Express Check-In ({reservation.id})
              </span>
            </div>
          </div>

          <div className="p-4 rounded-xl border border-border bg-background flex flex-col sm:flex-row items-center gap-4">
            <div className="bg-white p-2 rounded-lg border border-slate-200 shrink-0">
              <QRCodeSVG value={reservation.qrToken} size={116} level="M" />
            </div>
            <div className="space-y-1 flex-1 min-w-0">
              <div className="text-sm font-bold text-foreground">
                {reservation.guestName}
              </div>
              <div className="text-muted-foreground">
                {reservation.roomType} · {reservation.checkIn} →{" "}
                {reservation.checkOut}
              </div>
              <div className="font-mono text-[11px] pt-1 text-foreground">
                Code: <strong>{reservation.id}</strong>
              </div>
              <div className="font-mono text-[11px] text-[#2563EB] dark:text-blue-400 break-all">
                Token: <strong>{reservation.qrToken}</strong>
              </div>
              <div className="font-mono text-[11px] text-foreground">
                Portal PIN: <strong>{reservation.pin}</strong>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg border border-border font-semibold text-foreground hover:bg-muted transition cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void onResend(reservation.id)}
              className="px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white font-semibold transition cursor-pointer"
            >
              {submitting ? "Sending..." : "Resend via Nodemailer"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
