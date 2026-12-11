"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, CheckCircle2, Eye, EyeOff, Lock, Mail } from "lucide-react";
import { z } from "zod";
import { toast } from "sonner";
import { GuestAuthOAuthRow, GuestAuthShell } from "./GuestAuthShell";
import { GuestOtpChallengeCard } from "./GuestOtpChallengeCard";

const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(1, "Password is required."),
});

const resetSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
});

const LOGIN_HIGHLIGHTS = [
  {
    number: "1",
    title: "Saved Guest Profile",
    description:
      "Pre-fill your contact details and room preferences during direct booking.",
  },
  {
    number: "2",
    title: "Member Offers & Promos",
    description:
      "Unlock seasonal packages and apply promo codes across available suites.",
  },
  {
    number: "3",
    title: "Instant Stay Management",
    description:
      "Review upcoming reservations, airport transfers, and digital folios.",
  },
];

export function GuestLoginView() {
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "forgot" | "otp">("signin");
  const [otpChallenge, setOtpChallenge] = useState<{
    challengeToken: string;
    email: string;
    purpose: "signup_verify" | "login_2fa";
    emailSent: boolean;
  } | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [resetSentTo, setResetSentTo] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    password?: string;
  }>({});

  useEffect(() => {
    let active = true;
    fetch("/api/hotel-landing-page/auth/me", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { authenticated?: boolean } | null) => {
        if (active && json?.authenticated) {
          router.replace("/hotel-landing-page/home");
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [router]);

  const handleSignIn = async (e: FormEvent) => {
    e.preventDefault();
    setFieldErrors({});

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        email: flat.email?.[0],
        password: flat.password?.[0],
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/hotel-landing-page/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...parsed.data, rememberMe }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        requires2fa?: boolean;
        purpose?: "signup_verify" | "login_2fa";
        challengeToken?: string;
        email?: string;
        emailSent?: boolean;
        error?: string;
      };
      if (!res.ok || !json.success) {
        toast.error(json.error || "Invalid email or password.");
        return;
      }
      if (json.requires2fa === false || !json.challengeToken) {
        toast.success("Signed in! Welcome back.");
        router.push("/hotel-landing-page/home");
        return;
      }
      toast.success(
        json.emailSent
          ? "6-digit 2FA code sent to your email."
          : "Enter your 6-digit verification code to continue."
      );
      setOtpChallenge({
        challengeToken: json.challengeToken,
        email: json.email || parsed.data.email,
        purpose: json.purpose || "login_2fa",
        emailSent: Boolean(json.emailSent),
      });
      setMode("otp");
    } catch {
      toast.error("Network error while signing in. Please retry.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = (e: FormEvent) => {
    e.preventDefault();
    setFieldErrors({});

    const parsed = resetSchema.safeParse({ email });
    if (!parsed.success) {
      setFieldErrors({ email: parsed.error.flatten().fieldErrors.email?.[0] });
      return;
    }

    setSubmitting(true);
    setTimeout(() => {
      setSubmitting(false);
      setResetSentTo(parsed.data.email);
      toast.success("Password reset preview ready (no email sent while auth API is disabled).");
    }, 300);
  };

  return (
    <GuestAuthShell
      activeMode="login"
      eyebrow="Hotel & Resort · Guest Portal"
      headline="How your stay"
      headlineItalic="begins."
      subtitle="Manage reservations, unlock seasonal offers, and enjoy express digital check-in."
      highlights={LOGIN_HIGHLIGHTS}
      footerNote="24/7 Personal Concierge"
    >
      {mode === "otp" && otpChallenge ? (
        <GuestOtpChallengeCard
          email={otpChallenge.email}
          purpose={otpChallenge.purpose}
          challengeToken={otpChallenge.challengeToken}
          emailSent={otpChallenge.emailSent}
          onBack={() => {
            setMode("signin");
            setOtpChallenge(null);
          }}
          onTokenUpdate={(nextToken) =>
            setOtpChallenge((prev) =>
              prev ? { ...prev, challengeToken: nextToken } : null
            )
          }
          onVerified={() => router.push("/hotel-landing-page/home")}
        />
      ) : mode === "forgot" ? (
        <form onSubmit={handleReset} noValidate className="space-y-5">
          <button
            type="button"
            onClick={() => {
              setMode("signin");
              setResetSentTo(null);
              setFieldErrors({});
            }}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 transition-colors cursor-pointer"
          >
            <ArrowLeft size={13} />
            Back to Sign In
          </button>

          <div className="space-y-1.5">
            <h2 className="text-3xl font-serif font-normal tracking-tight text-zinc-950">
              Reset Password
            </h2>
            <p className="text-[13px] text-zinc-500 leading-relaxed">
              Enter the email linked to your guest account and we&apos;ll send a
              recovery link.
            </p>
          </div>

          <div>
            <label
              htmlFor="guest-reset-email"
              className="block text-[13px] font-medium text-zinc-900 mb-1.5"
            >
              Email Address
            </label>
            <div className="relative">
              <Mail
                size={15}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none"
              />
              <input
                id="guest-reset-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (fieldErrors.email) setFieldErrors({});
                }}
                placeholder="guest@example.com"
                className={`w-full h-11 rounded-lg border pl-10 pr-3.5 text-sm text-zinc-950 placeholder:text-zinc-400 outline-none transition-colors ${fieldErrors.email
                  ? "border-red-500 bg-red-50/40"
                  : "border-zinc-200 bg-white focus:border-zinc-900"
                  }`}
              />
            </div>
            {fieldErrors.email ? (
              <p className="mt-1 text-xs font-medium text-red-600">
                {fieldErrors.email}
              </p>
            ) : null}
          </div>

          {resetSentTo ? (
            <div className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-xs text-emerald-800">
              <CheckCircle2 size={15} className="shrink-0 mt-0.5 text-emerald-600" />
              <span>
                Recovery link preview triggered for <strong>{resetSentTo}</strong>.
              </span>
            </div>
          ) : null}

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-11 rounded-lg bg-[#111111] hover:bg-black text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
          >
            <span>{submitting ? "Sending..." : "Send Reset Link"}</span>
            {!submitting ? <ArrowRight size={15} /> : null}
          </button>
        </form>
      ) : (
        <form onSubmit={handleSignIn} noValidate className="space-y-5">
          <div className="space-y-1.5">
            <h2 className="text-3xl font-serif font-normal tracking-tight text-zinc-950">
              Sign In
            </h2>
            <p className="text-[13px] text-zinc-500">
              Welcome back! Please enter your guest details.
            </p>
          </div>

          <div className="space-y-4">
            <div>
              <label
                htmlFor="guest-login-email"
                className="block text-[13px] font-medium text-zinc-900 mb-1.5"
              >
                Email Address
              </label>
              <div className="relative">
                <Mail
                  size={15}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none"
                />
                <input
                  id="guest-login-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (fieldErrors.email) {
                      setFieldErrors((prev) => ({ ...prev, email: undefined }));
                    }
                  }}
                  placeholder="guest@example.com"
                  className={`w-full h-11 rounded-lg border pl-10 pr-3.5 text-sm text-zinc-950 placeholder:text-zinc-400 outline-none transition-colors ${fieldErrors.email
                    ? "border-red-500 bg-red-50/40 focus:border-red-600"
                    : "border-zinc-200 bg-white focus:border-zinc-900"
                    }`}
                />
              </div>
              {fieldErrors.email ? (
                <p className="mt-1 text-xs font-medium text-red-600">
                  {fieldErrors.email}
                </p>
              ) : null}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="guest-login-password"
                  className="block text-[13px] font-medium text-zinc-900"
                >
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setMode("forgot");
                    setResetSentTo(null);
                    setFieldErrors({});
                  }}
                  className="text-xs font-medium text-zinc-500 hover:text-zinc-950 transition-colors cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <Lock
                  size={15}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none"
                />
                <input
                  id="guest-login-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (fieldErrors.password) {
                      setFieldErrors((prev) => ({
                        ...prev,
                        password: undefined,
                      }));
                    }
                  }}
                  placeholder="Enter your password"
                  className={`w-full h-11 rounded-lg border pl-10 pr-11 text-sm text-zinc-950 placeholder:text-zinc-400 outline-none transition-colors ${fieldErrors.password
                    ? "border-red-500 bg-red-50/40 focus:border-red-600"
                    : "border-zinc-200 bg-white focus:border-zinc-900"
                    }`}
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              {fieldErrors.password ? (
                <p className="mt-1 text-xs font-medium text-red-600">
                  {fieldErrors.password}
                </p>
              ) : null}
            </div>

            <label className="flex items-center gap-2.5 text-[13px] text-zinc-600 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="w-4 h-4 rounded border-zinc-300 accent-zinc-900 cursor-pointer"
              />
              Remember me for 30 days
            </label>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-11 rounded-lg bg-[#111111] hover:bg-black text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
          >
            <span>{submitting ? "Signing In..." : "Sign In"}</span>
            {!submitting ? <ArrowRight size={15} /> : null}
          </button>

          <GuestAuthOAuthRow />

          <p className="text-center text-[13px] text-zinc-500 pt-1">
            Don&apos;t have an account?{" "}
            <Link
              href="/hotel-landing-page/signup"
              className="font-semibold text-zinc-950 hover:underline"
            >
              Sign up
            </Link>
          </p>
        </form>
      )}
    </GuestAuthShell>
  );
}
