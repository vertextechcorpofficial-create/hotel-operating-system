"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, CheckCircle2, Circle, Eye, EyeOff } from "lucide-react";
import { z } from "zod";
import { toast } from "sonner";
import { GuestAuthOAuthRow, GuestAuthShell } from "./GuestAuthShell";
import { GuestOtpChallengeCard } from "./GuestOtpChallengeCard";

const signupSchema = z
  .object({
    firstName: z.string().trim().min(1, "First name is required.").max(80),
    lastName: z.string().trim().min(1, "Last name is required.").max(80),
    email: z.string().trim().email("Enter a valid email address."),
    phone: z
      .string()
      .trim()
      .regex(
        /^\d{10,11}$/,
        "Enter a 10–11 digit contact number (e.g. 9084505932)."
      ),
    password: z
      .string()
      .min(8, "At least 8 characters required.")
      .regex(/[A-Z]/, "Add an uppercase letter.")
      .regex(/[a-z]/, "Add a lowercase letter.")
      .regex(/[0-9]/, "Add a number.")
      .regex(/[^A-Za-z0-9]/, "Add a special character."),
    confirmPassword: z.string(),
    acceptedTerms: z.literal(true, {
      message: "Please accept the guest terms to continue.",
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

const SIGNUP_HIGHLIGHTS = [
  {
    number: "1",
    title: "Faster Direct Checkout",
    description:
      "Auto-fill your guest details during booking with zero extra fees.",
  },
  {
    number: "2",
    title: "Stay & Transfer Tracking",
    description:
      "View confirmed rooms, special requests, and shuttle schedules.",
  },
  {
    number: "3",
    title: "Seasonal Promo Access",
    description:
      "Redeem member-only discounts directly from the Offers catalog.",
  },
];

export function GuestSignUpView() {
  const router = useRouter();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [otpChallenge, setOtpChallenge] = useState<{
    challengeToken: string;
    email: string;
    emailSent: boolean;
  } | null>(null);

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

  const passwordRules = [
    { label: "8+ characters", ok: password.length >= 8 },
    { label: "Uppercase (A-Z)", ok: /[A-Z]/.test(password) },
    { label: "Lowercase (a-z)", ok: /[a-z]/.test(password) },
    {
      label: "Number & symbol",
      ok: /[0-9]/.test(password) && /[^A-Za-z0-9]/.test(password),
    },
  ];
  const passedCount = passwordRules.filter((r) => r.ok).length;
  const strengthLabel =
    password.length === 0
      ? ""
      : passedCount <= 1
        ? "Weak"
        : passedCount <= 3
          ? "Fair"
          : "Strong";

  const clearFieldError = (key: string) => {
    if (errors[key]) {
      setErrors((prev) => ({ ...prev, [key]: undefined }));
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrors({});

    const parsed = signupSchema.safeParse({
      firstName,
      lastName,
      email,
      phone,
      password,
      confirmPassword,
      acceptedTerms,
    });

    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setErrors({
        firstName: flat.firstName?.[0],
        lastName: flat.lastName?.[0],
        email: flat.email?.[0],
        phone: flat.phone?.[0],
        password: flat.password?.[0],
        confirmPassword: flat.confirmPassword?.[0],
        acceptedTerms: flat.acceptedTerms?.[0],
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/hotel-landing-page/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...parsed.data,
          phone: `+63${parsed.data.phone.replace(/^0/, "")}`,
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        requiresVerification?: boolean;
        challengeToken?: string;
        email?: string;
        emailSent?: boolean;
        error?: string;
        fieldErrors?: Record<string, string[] | undefined>;
      };

      if (!res.ok || !json.success || !json.challengeToken) {
        if (json.fieldErrors) {
          setErrors({
            firstName: json.fieldErrors.firstName?.[0],
            lastName: json.fieldErrors.lastName?.[0],
            email: json.fieldErrors.email?.[0],
            phone: json.fieldErrors.phone?.[0],
            password: json.fieldErrors.password?.[0],
            confirmPassword: json.fieldErrors.confirmPassword?.[0],
            acceptedTerms: json.fieldErrors.acceptedTerms?.[0],
          });
        }
        toast.error(json.error || "Failed to create guest account.");
        return;
      }

      toast.success(
        json.emailSent
          ? "Verification code sent to your email."
          : "Account created! Enter the verification code to activate."
      );
      setOtpChallenge({
        challengeToken: json.challengeToken,
        email: json.email || parsed.data.email,
        emailSent: Boolean(json.emailSent),
      });
    } catch {
      toast.error("Network error while creating your account. Please retry.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <GuestAuthShell
      activeMode="signup"
      eyebrow="Hotel & Resort · Guest Circle"
      headline="Join for a seamless"
      headlineItalic="stay."
      subtitle="One guest account for bookings, seasonal offers, and concierge requests."
      highlights={SIGNUP_HIGHLIGHTS}
      footerNote="Instant Booking Confirmation"
    >
      {otpChallenge ? (
        <GuestOtpChallengeCard
          email={otpChallenge.email}
          purpose="signup_verify"
          challengeToken={otpChallenge.challengeToken}
          emailSent={otpChallenge.emailSent}
          onBack={() => setOtpChallenge(null)}
          onTokenUpdate={(nextToken) =>
            setOtpChallenge((prev) =>
              prev ? { ...prev, challengeToken: nextToken } : null
            )
          }
          onVerified={() => router.push("/hotel-landing-page/home")}
        />
      ) : (
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="space-y-1">
          <h2 className="text-3xl font-serif font-normal tracking-tight text-zinc-950">
            Create Account
          </h2>
          <p className="text-[13px] text-zinc-500">
            Book faster and manage your stays in one place.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="guest-signup-first"
              className="block text-[12px] font-medium text-zinc-900 mb-1"
            >
              First name <span className="text-red-500 dark:text-red-400">*</span>
            </label>
            <input
              id="guest-signup-first"
              type="text"
              maxLength={80}
              value={firstName}
              onChange={(e) => {
                setFirstName(e.target.value);
                clearFieldError("firstName");
              }}
              placeholder="Clara"
              className={`w-full h-10 rounded-lg border px-3 text-sm text-zinc-950 placeholder:text-zinc-400 outline-none transition-colors ${errors.firstName
                ? "border-red-500 bg-red-50/40"
                : "border-zinc-200 bg-white focus:border-zinc-900"
                }`}
            />
            {errors.firstName ? (
              <p className="mt-1 text-[11px] font-medium text-red-600">
                {errors.firstName}
              </p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor="guest-signup-last"
              className="block text-[12px] font-medium text-zinc-900 mb-1"
            >
              Last name <span className="text-red-500 dark:text-red-400">*</span>
            </label>
            <input
              id="guest-signup-last"
              type="text"
              maxLength={80}
              value={lastName}
              onChange={(e) => {
                setLastName(e.target.value);
                clearFieldError("lastName");
              }}
              placeholder="Mendoza"
              className={`w-full h-10 rounded-lg border px-3 text-sm text-zinc-950 placeholder:text-zinc-400 outline-none transition-colors ${errors.lastName
                ? "border-red-500 bg-red-50/40"
                : "border-zinc-200 bg-white focus:border-zinc-900"
                }`}
            />
            {errors.lastName ? (
              <p className="mt-1 text-[11px] font-medium text-red-600">
                {errors.lastName}
              </p>
            ) : null}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="guest-signup-email"
              className="block text-[12px] font-medium text-zinc-900 mb-1"
            >
              Email Address <span className="text-red-500 dark:text-red-400">*</span>
            </label>
            <input
              id="guest-signup-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                clearFieldError("email");
              }}
              placeholder="guest@example.com"
              className={`w-full h-10 rounded-lg border px-3 text-sm text-zinc-950 placeholder:text-zinc-400 outline-none transition-colors ${errors.email
                ? "border-red-500 bg-red-50/40"
                : "border-zinc-200 bg-white focus:border-zinc-900"
                }`}
            />
            {errors.email ? (
              <p className="mt-1 text-[11px] font-medium text-red-600">
                {errors.email}
              </p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor="guest-signup-phone"
              className="block text-[12px] font-medium text-zinc-900 mb-1"
            >
              Contact Number <span className="text-red-500 dark:text-red-400">*</span>
            </label>
            <div
              className={`flex items-center h-10 rounded-lg border overflow-hidden transition-colors ${errors.phone
                ? "border-red-500 bg-red-50/40"
                : "border-zinc-200 bg-white focus-within:border-zinc-900"
                }`}
            >
              <span className="px-2.5 text-xs font-semibold text-zinc-600 bg-zinc-50 border-r border-zinc-200 h-full flex items-center shrink-0">
                +63
              </span>
              <input
                id="guest-signup-phone"
                type="tel"
                inputMode="numeric"
                maxLength={11}
                value={phone}
                onChange={(e) => {
                  const digits = e.target.value
                    .replace(/^\+?63/, "")
                    .replace(/\D/g, "")
                    .slice(0, 11);
                  setPhone(digits);
                  clearFieldError("phone");
                }}
                placeholder="9084505932"
                className="w-full h-full px-2.5 text-sm text-zinc-950 placeholder:text-zinc-400 bg-transparent outline-none"
              />
            </div>
            {errors.phone ? (
              <p className="mt-1 text-[11px] font-medium text-red-600">
                {errors.phone}
              </p>
            ) : null}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="guest-signup-password"
              className="block text-[12px] font-medium text-zinc-900 mb-1"
            >
              Password <span className="text-red-500 dark:text-red-400">*</span>
            </label>
            <div className="relative">
              <input
                id="guest-signup-password"
                type={showPw ? "text" : "password"}
                autoComplete="new-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  clearFieldError("password");
                }}
                placeholder="Create password"
                className={`w-full h-10 rounded-lg border pl-3 pr-9 text-sm text-zinc-950 placeholder:text-zinc-400 outline-none transition-colors ${errors.password
                  ? "border-red-500 bg-red-50/40"
                  : "border-zinc-200 bg-white focus:border-zinc-900"
                  }`}
              />
              <button
                type="button"
                aria-label={showPw ? "Hide password" : "Show password"}
                onClick={() => setShowPw((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 cursor-pointer"
              >
                {showPw ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
            {errors.password ? (
              <p className="mt-1 text-[11px] font-medium text-red-600">
                {errors.password}
              </p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor="guest-signup-confirm"
              className="block text-[12px] font-medium text-zinc-900 mb-1"
            >
              Confirm Password <span className="text-red-500 dark:text-red-400">*</span>
            </label>
            <div className="relative">
              <input
                id="guest-signup-confirm"
                type={showConfirmPw ? "text" : "password"}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  clearFieldError("confirmPassword");
                }}
                placeholder="Repeat password"
                className={`w-full h-10 rounded-lg border pl-3 pr-9 text-sm text-zinc-950 placeholder:text-zinc-400 outline-none transition-colors ${errors.confirmPassword
                  ? "border-red-500 bg-red-50/40"
                  : "border-zinc-200 bg-white focus:border-zinc-900"
                  }`}
              />
              <button
                type="button"
                aria-label={
                  showConfirmPw ? "Hide confirm password" : "Show confirm password"
                }
                onClick={() => setShowConfirmPw((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 cursor-pointer"
              >
                {showConfirmPw ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
            {errors.confirmPassword ? (
              <p className="mt-1 text-[11px] font-medium text-red-600">
                {errors.confirmPassword}
              </p>
            ) : null}
          </div>
        </div>

        {/* Live Password Strength & Checklist */}
        <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              Password Requirements
            </span>
            {strengthLabel ? (
              <span
                className={`text-[10px] font-bold uppercase tracking-wider ${passedCount === 4
                  ? "text-emerald-600"
                  : passedCount >= 2
                    ? "text-amber-600"
                    : "text-red-600"
                  }`}
              >
                {strengthLabel}
              </span>
            ) : null}
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            {[1, 2, 3, 4].map((seg) => (
              <div
                key={seg}
                className={`h-1 rounded-full transition-colors ${passedCount >= seg
                  ? passedCount === 4
                    ? "bg-emerald-500"
                    : passedCount >= 2
                      ? "bg-amber-500"
                      : "bg-red-500"
                  : "bg-zinc-200"
                  }`}
              />
            ))}
          </div>

          <div className="grid grid-cols-2 gap-x-3 gap-y-1">
            {passwordRules.map((rule) => (
              <span
                key={rule.label}
                className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${rule.ok ? "text-emerald-600" : "text-zinc-500"
                  }`}
              >
                {rule.ok ? <CheckCircle2 size={12} /> : <Circle size={12} />}
                {rule.label}
              </span>
            ))}
          </div>
        </div>

        <div>
          <label className="flex items-start gap-2.5 text-[12px] text-zinc-600 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={acceptedTerms}
              onChange={(e) => {
                setAcceptedTerms(e.target.checked);
                clearFieldError("acceptedTerms");
              }}
              className="w-4 h-4 mt-0.5 rounded border-zinc-300 accent-zinc-900 cursor-pointer"
            />
            <span>
              I agree to the{" "}
              <Link
                href="/hotel-landing-page/availability"
                className="font-medium text-zinc-900 underline underline-offset-2"
              >
                Booking Terms
              </Link>{" "}
              and{" "}
              <Link
                href="/hotel-landing-page/contact"
                className="font-medium text-zinc-900 underline underline-offset-2"
              >
                Guest Policies
              </Link>
              .
            </span>
          </label>
          {errors.acceptedTerms ? (
            <p className="mt-1 text-[11px] font-medium text-red-600">
              {errors.acceptedTerms}
            </p>
          ) : null}
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full h-11 rounded-lg bg-[#111111] hover:bg-black text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
        >
          <span>{submitting ? "Creating Account..." : "Create Account"}</span>
          {!submitting ? <ArrowRight size={15} /> : null}
        </button>

        <GuestAuthOAuthRow />

        <p className="text-center text-[13px] text-zinc-500">
          Already have an account?{" "}
          <Link
            href="/hotel-landing-page/login"
            className="font-semibold text-zinc-950 hover:underline"
          >
            Sign in
          </Link>
        </p>
      </form>
      )}
    </GuestAuthShell>
  );
}
