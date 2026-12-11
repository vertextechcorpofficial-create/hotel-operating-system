"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, KeyRound, MailCheck } from "lucide-react";
import { toast } from "sonner";

interface GuestOtpChallengeCardProps {
  email: string;
  purpose: "signup_verify" | "login_2fa";
  challengeToken: string;
  emailSent: boolean;
  onBack: () => void;
  onTokenUpdate: (nextToken: string) => void;
  onVerified: () => void;
}

export function GuestOtpChallengeCard({
  email,
  purpose,
  challengeToken,
  emailSent,
  onBack,
  onTokenUpdate,
  onVerified,
}: GuestOtpChallengeCardProps) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(30);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const handleVerify = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = code.replace(/\D/g, "");
    if (cleaned.length !== 6) {
      setError("Enter the 6-digit verification code.");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/hotel-landing-page/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challengeToken, code: cleaned }),
      });
      const json = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        const msg = json.error || "Invalid verification code.";
        setError(msg);
        toast.error(msg);
        return;
      }
      toast.success(
        purpose === "signup_verify"
          ? "Email verified! Welcome to Manila Bayfront Hotel."
          : "2FA verified! Welcome back."
      );
      onVerified();
    } catch {
      toast.error("Network error while verifying code. Please retry.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0 || resending) return;
    setResending(true);
    try {
      const res = await fetch("/api/hotel-landing-page/auth/resend-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challengeToken }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        challengeToken?: string;
        error?: string;
      };
      if (!res.ok || !json.success || !json.challengeToken) {
        toast.error(json.error || "Unable to resend code right now.");
        return;
      }
      onTokenUpdate(json.challengeToken);
      setCooldown(30);
      toast.success(`A new 6-digit code was sent to ${email}.`);
    } catch {
      toast.error("Network error while resending code.");
    } finally {
      setResending(false);
    }
  };

  return (
    <form onSubmit={handleVerify} noValidate className="space-y-5">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 transition-colors cursor-pointer"
      >
        <ArrowLeft size={13} />
        Back
      </button>

      <div className="space-y-1.5">
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-700">
          <MailCheck size={14} />
          <span>
            {purpose === "signup_verify"
              ? "Email Verification"
              : "Two-Factor Authentication"}
          </span>
        </div>
        <h2 className="text-3xl font-serif font-normal tracking-tight text-zinc-950">
          {purpose === "signup_verify" ? "Verify Your Email" : "Enter 2FA Code"}
        </h2>
        <p className="text-[13px] text-zinc-500 leading-relaxed">
          {emailSent
            ? `We sent a 6-digit code to ${email}. Enter it below to continue.`
            : `Enter the 6-digit verification code issued for ${email}.`}
        </p>
      </div>

      <div>
        <label
          htmlFor="guest-otp-code"
          className="block text-[13px] font-medium text-zinc-900 mb-1.5"
        >
          6-Digit Code
        </label>
        <div className="relative">
          <KeyRound
            size={15}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none"
          />
          <input
            id="guest-otp-code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChange={(e) => {
              setCode(e.target.value.replace(/\D/g, "").slice(0, 6));
              if (error) setError(null);
            }}
            placeholder="000000"
            className={`w-full h-11 rounded-lg border pl-10 pr-3.5 text-base font-mono tracking-[0.35em] text-zinc-950 placeholder:text-zinc-400 outline-none transition-colors ${error
              ? "border-red-500 bg-red-50/40 focus:border-red-600"
              : "border-zinc-200 bg-white focus:border-zinc-900"
              }`}
          />
        </div>
        {error ? (
          <p className="mt-1 text-xs font-medium text-red-600">{error}</p>
        ) : null}
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="w-full h-11 rounded-full bg-zinc-950 hover:bg-zinc-800 disabled:opacity-50 text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
      >
        <span>{submitting ? "Verifying..." : "Verify & Continue"}</span>
        {!submitting ? <ArrowRight size={15} /> : null}
      </button>

      <div className="text-center text-xs text-zinc-500">
        Didn&apos;t receive the code?{" "}
        <button
          type="button"
          disabled={cooldown > 0 || resending}
          onClick={() => void handleResend()}
          className="font-semibold text-zinc-900 hover:underline disabled:opacity-50 disabled:no-underline cursor-pointer"
        >
          {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend Code"}
        </button>
      </div>
    </form>
  );
}

