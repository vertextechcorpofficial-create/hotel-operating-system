"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import {
  Instagram,
  Twitter,
  Facebook,
  MessageCircle,
  Music2,
} from "lucide-react";
import { toast } from "sonner";

export function Footer() {
  const brandText = "Your Brand Name Here";
  const charCount = brandText.length || 5;
  const [email, setEmail] = useState("");
  const [subscribedMsg, setSubscribedMsg] = useState<string | null>(null);

  const fontSizeStyle = {
    fontSize: `clamp(24px, calc(145vw / ${charCount}), calc(1900px / ${charCount}))`,
  };

  const handleSubscribe = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      toast.error("Please enter a valid email address.");
      return;
    }
    setSubscribedMsg("Subscribed! Watch your inbox for seasonal offers.");
    toast.success("Subscribed to seasonal hotel offers & updates.");
    setEmail("");
  };

  return (
    <footer className="w-full bg-[#000000] text-white pt-16 font-sans antialiased relative overflow-hidden select-none">
      {/* 1. Main Content Container */}
      <div className="w-full max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-6 relative z-10">
        {/* Top level link layout grid */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-y-10 gap-x-8 pb-14 border-b border-zinc-800/50">
          {/* Column 1 — Brand and Mission Description */}
          <div className="md:col-span-5 flex flex-col gap-4">
            <Link
              href="/hotel-landing-page/home"
              className="flex items-center gap-2.5 w-fit"
            >
              <svg
                className="w-[22px] h-[22px] text-white fill-current"
                viewBox="0 0 24 24"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path d="M18 2H6c-1.1 0-2 .9-2 2v4c0 2.2 1.8 4 4 4s4-1.8 4-4V4h4v4c0 2.2 1.8 4 4 4s4-1.8 4-4V4c0-1.1-.9-2-2-2zm-6 10c-2.2 0-4 1.8-4 4v4c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2v-4c0-2.2-1.8-4-4-4h-4zm2 8h-4v-4c0-1.1.9-2 2-2s2 .9 2 2v4z" />
              </svg>
              <span className="text-xl font-bold tracking-tight">
                Brand
              </span>
            </Link>
            <p className="text-[13px] text-[#aaaaaa] leading-relaxed max-w-[300px]">
              Curated luxury rooms, wellness amenities, and seamless concierge
              hospitality designed for every stay.
            </p>
          </div>

          {/* Unified Links Row Layer */}
          <div className="col-span-full md:col-span-4 grid grid-cols-2 gap-x-8">
            {/* Sub-Column A — Explore Navigation Links */}
            <div className="flex flex-col gap-4">
              <h3 className="text-sm font-semibold text-white tracking-wide">
                Explore
              </h3>
              <ul className="flex flex-col gap-2.5 text-[13px] text-[#aaaaaa]">
                <li>
                  <Link
                    href="/hotel-landing-page/rooms"
                    className="hover:text-white transition-colors duration-200"
                  >
                    Rooms &amp; Suites
                  </Link>
                </li>
                <li>
                  <Link
                    href="/hotel-landing-page/amenities"
                    className="hover:text-white transition-colors duration-200"
                  >
                    Amenities
                  </Link>
                </li>
                <li>
                  <Link
                    href="/hotel-landing-page/offers"
                    className="hover:text-white transition-colors duration-200"
                  >
                    Special Offers
                  </Link>
                </li>
              </ul>
            </div>

            {/* Sub-Column B — Guest Support Navigation Links */}
            <div className="flex flex-col gap-4">
              <h3 className="text-sm font-semibold text-white tracking-wide">
                Guest Support
              </h3>
              <ul className="flex flex-col gap-2.5 text-[13px] text-[#aaaaaa]">
                <li>
                  <Link
                    href="/hotel-landing-page/contact"
                    className="hover:text-white transition-colors duration-200"
                  >
                    Contact &amp; Concierge
                  </Link>
                </li>
                <li>
                  <Link
                    href="/hotel-landing-page/availability"
                    className="hover:text-white transition-colors duration-200"
                  >
                    Check Availability
                  </Link>
                </li>
                <li>
                  <Link
                    href="/hotel-landing-page/booking"
                    className="hover:text-white transition-colors duration-200"
                  >
                    Book a Stay
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          {/* Column 4 — Newsletter Updates Block */}
          <div className="md:col-span-3 flex flex-col gap-4 w-full">
            <h3 className="text-md sm:text-sm font-semibold text-white tracking-wide w-full">
              Get Updates
            </h3>

            <form
              onSubmit={handleSubscribe}
              className="flex items-center bg-[#222222] border border-[#2b2b2b] rounded-lg p-1 focus-within:border-zinc-700 transition-colors duration-200 w-full"
            >
              <input
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (subscribedMsg) setSubscribedMsg(null);
                }}
                placeholder="Enter your email"
                aria-label="Email address for hotel updates"
                className="bg-transparent text-white text-[13px] pl-3 pr-2 py-2 flex-1 placeholder-[#666666] outline-none min-w-0"
              />
              <button
                type="submit"
                className="bg-white text-black text-[13px] font-semibold rounded-md px-4 py-2 hover:bg-[#e5e5e5] transition-colors duration-200 shrink-0 cursor-pointer"
              >
                Subscribe
              </button>
            </form>
            {subscribedMsg ? (
              <p className="text-[11px] text-emerald-400">{subscribedMsg}</p>
            ) : null}

            <div className="flex items-center justify-between w-full mt-1">
              {[
                {
                  label: "Instagram",
                  icon: Instagram,
                  href: "https://instagram.com",
                },
                { label: "X / Twitter", icon: Twitter, href: "https://x.com" },
                {
                  label: "Facebook",
                  icon: Facebook,
                  href: "https://facebook.com",
                },
                {
                  label: "Concierge Chat",
                  icon: MessageCircle,
                  href: "/hotel-landing-page/contact",
                },
                { label: "TikTok", icon: Music2, href: "https://tiktok.com" },
              ].map((social, idx) => {
                const Icon = social.icon;
                const isExternal = social.href.startsWith("http");
                return isExternal ? (
                  <a
                    key={idx}
                    href={social.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={social.label}
                    className="w-16 sm:w-14 h-16 sm:h-14 rounded-full bg-[#222222] flex items-center justify-center text-white hover:bg-[#2c2c2c] transition-colors duration-200"
                  >
                    <Icon
                      strokeWidth={2}
                      className="w-8 h-8 sm:w-[24px] sm:h-[24px]"
                    />
                  </a>
                ) : (
                  <Link
                    key={idx}
                    href={social.href}
                    aria-label={social.label}
                    className="w-16 sm:w-14 h-16 sm:h-14 rounded-full bg-[#222222] flex items-center justify-center text-white hover:bg-[#2c2c2c] transition-colors duration-200"
                  >
                    <Icon
                      strokeWidth={2}
                      className="w-8 h-8 sm:w-[24px] sm:h-[24px]"
                    />
                  </Link>
                );
              })}
            </div>
          </div>
        </div>

        {/* 2. Legal Row Area */}
        <div className="pt-6 pb-4 flex flex-col gap-4 sm:flex-row justify-between items-center text-[13px] text-[#666666] relative z-20">
          <span className="text-center sm:text-left">
            &copy; 2026 Brand. All rights reserved.
          </span>
          <div className="flex items-center gap-6">
            <Link
              href="/hotel-landing-page/contact"
              className="hover:text-zinc-400 transition-colors duration-200"
            >
              Guest Policies
            </Link>
            <Link
              href="/hotel-landing-page/availability"
              className="hover:text-zinc-400 transition-colors duration-200"
            >
              Booking Terms
            </Link>
          </div>
        </div>
      </div>

      {/* 3. Giant Footer Brand Text Watermark */}
      <div
        aria-hidden="true"
        className="w-full max-w-[1400px] mx-auto flex justify-center pointer-events-none select-none overflow-hidden"
      >
        <div
          style={fontSizeStyle}
          className="font-bold leading-[1.3] bg-linear-to-b from-[#222222] to-[#111111] bg-clip-text text-transparent w-full text-center whitespace-nowrap"
        >
          {brandText}
        </div>
      </div>
    </footer>
  );
}
