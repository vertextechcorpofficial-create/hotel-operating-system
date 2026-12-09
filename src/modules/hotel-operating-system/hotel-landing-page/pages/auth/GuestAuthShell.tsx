"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, Star } from "lucide-react";
import { toast } from "sonner";

export interface AuthHighlightItem {
  number: string;
  title: string;
  description: string;
}

interface GuestAuthShellProps {
  activeMode: "login" | "signup";
  eyebrow: string;
  headline: string;
  headlineItalic: string;
  subtitle: string;
  highlights: AuthHighlightItem[];
  footerNote: string;
  children: React.ReactNode;
}

export function GuestAuthShell({
  activeMode,
  eyebrow,
  headline,
  headlineItalic,
  subtitle,
  highlights,
  footerNote,
  children,
}: GuestAuthShellProps) {
  return (
    <section className="relative min-h-[calc(100vh-60px)] w-full flex items-center justify-center px-4 py-10 sm:py-14 overflow-hidden">
      {/* Full-bleed luxury resort backdrop */}
      <Image
        fill
        unoptimized
        priority
        src="https://images.unsplash.com/photo-1540541338287-41700207dee6?w=1600&auto=format&fit=crop"
        alt="Luxury coastal resort pool at dusk"
        className="object-cover object-center scale-[1.02] z-0"
      />
      <div className="absolute inset-0 bg-gradient-to-br from-zinc-950/75 via-zinc-950/55 to-zinc-950/80 backdrop-blur-[3px] z-10" />

      {/* Frosted Split-Screen Card */}
      <div className="relative z-20 w-full max-w-[1140px] rounded-2xl overflow-hidden border border-[#D4AF37]/25 bg-white/95 backdrop-blur-2xl shadow-[0_24px_80px_rgba(0,0,0,0.35)] grid grid-cols-1 lg:grid-cols-12">
        {/* Left Editorial Hospitality Panel */}
        <div className="lg:col-span-5 relative bg-[#1C1A17] text-white p-8 sm:p-10 flex flex-col justify-between gap-8 overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -left-24 w-72 h-72 rounded-full bg-[#D4AF37]/15 blur-3xl"
          />

          <div className="relative z-10 space-y-5">
            <Link
              href="/hotel-landing-page/home"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-white transition-colors"
            >
              <ArrowLeft size={14} />
              Back to Home
            </Link>

            <div className="space-y-3">
              <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#D4AF37]">
                {eyebrow}
              </p>
              <h1 className="text-3xl sm:text-[34px] font-serif font-normal leading-[1.16] tracking-tight text-white">
                {headline}{" "}
                <span className="italic text-zinc-400">{headlineItalic}</span>
              </h1>
              <p className="text-[13px] text-zinc-400 leading-relaxed max-w-sm">
                {subtitle}
              </p>
            </div>
          </div>

          <div className="relative z-10 space-y-3">
            {highlights.map((item) => (
              <div
                key={item.number}
                className="flex items-start gap-3.5 p-4 rounded-xl bg-white/[0.04] border border-white/[0.08] hover:border-white/[0.14] transition-colors"
              >
                <div className="w-7 h-7 rounded-lg bg-[#F5A623] text-[#09090B] font-bold text-xs flex items-center justify-center shrink-0 mt-0.5 shadow-sm">
                  {item.number}
                </div>
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-white">
                    {item.title}
                  </p>
                  <p className="text-[12px] text-zinc-400 leading-relaxed mt-0.5">
                    {item.description}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <div className="relative z-10 pt-4 border-t border-white/10 flex items-center justify-between gap-2 text-[11px] text-zinc-400">
            <span className="inline-flex items-center gap-1.5 font-medium text-zinc-300">
              <Star size={12} className="text-[#F5A623] fill-[#F5A623]" />
              4.9 / 5.0 Verified Stays
            </span>
            <span className="truncate">{footerNote}</span>
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="lg:col-span-7 bg-white p-6 sm:p-10 lg:p-12 flex flex-col justify-center items-center">
          <div className="w-full max-w-[460px] space-y-6">
            {/* Segmented Mode Switcher */}
            <div className="grid grid-cols-2 p-1 rounded-xl bg-zinc-100 border border-zinc-200/70">
              <Link
                href="/hotel-landing-page/login"
                className={`py-2 text-center text-xs font-semibold rounded-lg transition-all ${
                  activeMode === "login"
                    ? "bg-white text-zinc-950 shadow-xs"
                    : "text-zinc-500 hover:text-zinc-800"
                }`}
              >
                Log In
              </Link>
              <Link
                href="/hotel-landing-page/signup"
                className={`py-2 text-center text-xs font-semibold rounded-lg transition-all ${
                  activeMode === "signup"
                    ? "bg-white text-zinc-950 shadow-xs"
                    : "text-zinc-500 hover:text-zinc-800"
                }`}
              >
                Sign Up
              </Link>
            </div>

            {children}
          </div>
        </div>
      </div>
    </section>
  );
}

export function GuestAuthOAuthRow() {
  const handleProvider = (provider: string) => {
    toast.info(
      `${provider} sign-in is UI-ready and will activate once guest auth APIs are enabled.`
    );
  };

  return (
    <div className="space-y-3 pt-1">
      <div className="flex items-center gap-3">
        <div className="h-px flex-1 bg-zinc-200" />
        <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
          Or continue with
        </span>
        <div className="h-px flex-1 bg-zinc-200" />
      </div>

      <div className="grid grid-cols-3 gap-2.5">
        <button
          type="button"
          onClick={() => handleProvider("Google")}
          aria-label="Continue with Google"
          className="h-11 rounded-lg border border-zinc-200 bg-zinc-50/70 hover:bg-zinc-100 hover:border-zinc-300 text-zinc-800 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
            />
            <path
              fill="#34A853"
              d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
            />
            <path
              fill="#FBBC05"
              d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"
            />
            <path
              fill="#EA4335"
              d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
            />
          </svg>
          Google
        </button>

        <button
          type="button"
          onClick={() => handleProvider("Facebook")}
          aria-label="Continue with Facebook"
          className="h-11 rounded-lg border border-zinc-200 bg-zinc-50/70 hover:bg-zinc-100 hover:border-zinc-300 text-zinc-800 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <svg className="w-4 h-4 fill-[#1877F2]" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M24 12.073C24 5.405 18.627 0 12 0S0 5.405 0 12.073c0 6.026 4.388 11.021 10.125 11.927v-8.437H7.078v-3.49h3.047V9.41c0-3.025 1.792-4.697 4.533-4.697 1.312 0 2.686.236 2.686.236v2.971H15.83c-1.491 0-1.956.931-1.956 1.886v2.267h3.328l-.532 3.49h-2.796V24C19.612 23.094 24 18.099 24 12.073z" />
          </svg>
          Facebook
        </button>

        <button
          type="button"
          onClick={() => handleProvider("Apple")}
          aria-label="Continue with Apple"
          className="h-11 rounded-lg border border-zinc-200 bg-zinc-50/70 hover:bg-zinc-100 hover:border-zinc-300 text-zinc-800 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <svg className="w-4 h-4 fill-zinc-900" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z" />
          </svg>
          Apple
        </button>
      </div>
    </div>
  );
}
