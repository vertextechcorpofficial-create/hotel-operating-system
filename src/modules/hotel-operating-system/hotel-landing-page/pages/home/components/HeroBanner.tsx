"use client";

import { useMemo, useState, useEffect } from "react";
import { BookingWidget } from "./BookingWidget";
import Image from "next/image";
import { useRooms } from "../hooks/useRooms";

const HERO_SLIDES = [
  {
    src: "/images/hotel/manila-bay-pool.jpg",
    alt: "Manila Bayfront infinity pool at sunset",
    label: "Skyline Infinity Pool",
  },
  {
    src: "/images/hotel/manila-royal-suite.jpg",
    alt: "Manila Bayfront Royal Suite interior",
    label: "Royal Bayfront Suite",
  },
  {
    src: "/images/hotel/manila-bay-balcony.jpg",
    alt: "Private sunset balcony overlooking Manila Bay",
    label: "Private Sunset Terrace",
  },
  {
    src: "/images/hotel/manila-pool-villa.jpg",
    alt: "Private Pool Villa overlooking Manila Bay",
    label: "Private Pool Villa",
  },
];

const HERO_INTERVAL_MS = 5000;

export function HeroBanner() {
  const { rooms } = useRooms();
  const [activeSlide, setActiveSlide] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setActiveSlide((s) => (s + 1) % HERO_SLIDES.length);
    }, HERO_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [activeSlide]);

  // Extract unique badge strings from the actual database rows
  const dynamicBadges = useMemo(() => {
    return rooms
      .map((r) => r.badge)
      .filter((b): b is string => !!b && b !== "N/A");
  }, [rooms]);

  return (
    <section className="w-full px-2 sm:px-4 pt-[68px] pb-6 select-none bg-white">
      <style jsx>{`
        @keyframes hosHeroProgress {
          from {
            transform: scaleX(0);
          }
          to {
            transform: scaleX(1);
          }
        }
      `}</style>
      {/* ── Inner Banner Container ── */}
      <div className="relative w-full min-h-[90vh] md:h-[calc(100vh-100px)] rounded-[24px] md:rounded-2xl overflow-hidden flex flex-col justify-between p-0 sm:p-4 bg-zinc-950">
        {HERO_SLIDES.map((slide, idx) => (
          <Image
            key={slide.src}
            fill
            priority={idx === 0}
            unoptimized
            src={slide.src}
            alt={slide.alt}
            className={`absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-1000 ease-in-out ${
              idx === activeSlide ? "opacity-100" : "opacity-0 pointer-events-none"
            }`}
          />
        ))}
        {/* Gradient overlay */}
        <div className="absolute inset-0 bg-gradient-to-b from-black/25 via-black/15 to-black/70" />

        {/* Top-right Mig's-style Timer Progress Slider */}
        <div className="relative z-10 flex items-center justify-between gap-4 px-4 pt-4 sm:px-2 sm:pt-1">
          <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/90 bg-black/35 backdrop-blur-xs px-3 py-1 rounded-full border border-white/15">
            {HERO_SLIDES[activeSlide].label}
          </span>
          <div className="flex items-center gap-2 w-40 sm:w-56">
            {HERO_SLIDES.map((slide, idx) => (
              <button
                key={slide.src}
                type="button"
                aria-label={`Show hero slide ${idx + 1}: ${slide.label}`}
                onClick={() => setActiveSlide(idx)}
                className="flex-1 h-1.5 rounded-full bg-white/30 overflow-hidden cursor-pointer hover:bg-white/45 transition-colors"
              >
                {idx < activeSlide ? (
                  <div className="h-full w-full bg-white rounded-full" />
                ) : idx === activeSlide ? (
                  <div
                    key={`hero-bar-${activeSlide}`}
                    className="h-full w-full bg-white rounded-full origin-left"
                    style={{
                      animation: `hosHeroProgress ${HERO_INTERVAL_MS}ms linear forwards`,
                    }}
                  />
                ) : null}
              </button>
            ))}
          </div>
        </div>

        {/* Hero Title (Bottom Left, directly above BookingWidget) */}
        <div className="relative z-10 px-4 sm:px-2 pb-4 md:pb-6 max-w-2xl mt-auto">
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#E6C875] mb-2">
            Manila Bayfront Sanctuary
          </p>
          <h1 className="font-serif text-4xl sm:text-5xl md:text-[62px] text-white font-normal leading-[1.08] tracking-tight">
            Where Sky Meets <span className="italic">Coastal Calm</span>
          </h1>
        </div>

        {/* Booking Widget (Inner Bottom) */}
        <div className="relative z-10 w-full">
          <BookingWidget dynamicBadges={dynamicBadges} />
        </div>
      </div>
    </section>
  );
}

