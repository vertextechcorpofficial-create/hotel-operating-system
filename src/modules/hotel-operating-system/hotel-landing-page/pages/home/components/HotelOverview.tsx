"use client";

import React, { useState, useEffect } from "react";
import {
  Plane,
  Waves,
  UtensilsCrossed,
  Sparkles,
  Wifi,
  Dumbbell,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";

const GALLERY_SLIDES = [
  {
    src: "/images/hotel/manila-bay-pool.jpg",
    title: "Skyline Infinity Pool",
    caption: "Golden-hour bayfront deck",
  },
  {
    src: "/images/hotel/manila-suite-interior.jpg",
    title: "Bayfront Suite Lounge",
    caption: "Warm oak & floor-to-ceiling views",
  },
  {
    src: "/images/hotel/manila-marble-bath.jpg",
    title: "Travertine Bath Sanctuary",
    caption: "Soaking tub & rain shower",
  },
  {
    src: "/images/hotel/manila-bay-balcony.jpg",
    title: "Private Sunset Terrace",
    caption: "Manila Bay panoramic balcony",
  },
];

const GALLERY_INTERVAL_MS = 4500;

export function HotelOverview() {
  const [activeSlide, setActiveSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    if (isPaused) return;
    const timer = setInterval(() => {
      setActiveSlide((s) => (s + 1) % GALLERY_SLIDES.length);
    }, GALLERY_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [isPaused, activeSlide]);
  const stats = [
    { value: "48", label: "Luxury Rooms & Villas" },
    { value: "3", label: "Private Infinity Pools" },
    { value: "5★", label: "Service Rating" },
    { value: "24/7", label: "Personal Concierge" },
  ];

  const amenities = [
    {
      icon: <Plane size={18} className="text-zinc-800" />,
      label: "Airport Shuttle",
      desc: "Direct NAIA Skyway transfers",
    },
    {
      icon: <Waves size={18} className="text-zinc-800" />,
      label: "Skyline Infinity Pool",
      desc: "Heated bayfront pool & lounge",
    },
    {
      icon: <UtensilsCrossed size={18} className="text-zinc-800" />,
      label: "Fine Dining",
      desc: "Michelin-starred culinary experiences",
    },
    {
      icon: <Sparkles size={18} className="text-zinc-800" />,
      label: "Spa & Wellness",
      desc: "Rejuvenating holistic therapies",
    },
    {
      icon: <Wifi size={18} className="text-zinc-800" />,
      label: "Free WiFi",
      desc: "High-speed coverage everywhere",
    },
    {
      icon: <Dumbbell size={18} className="text-zinc-800" />,
      label: "Fitness Center",
      desc: "State-of-the-art training gear",
    },
  ];

  return (
    <section className="w-full max-w-[1400px] mx-auto py-16 md:py-24 px-4 select-none">
      <style jsx>{`
        @keyframes hosGalleryProgress {
          from {
            transform: scaleX(0);
          }
          to {
            transform: scaleX(1);
          }
        }
      `}</style>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
        
        {/* Left Column — Content, Stats & Interactive Amenities Grid */}
        <div className="lg:col-span-7 flex flex-col justify-between h-full">
          <div className="flex flex-col items-center lg:items-start text-center lg:text-left w-full">
            {/* Tiny tagline indicator */}
            <div className="flex items-center justify-center lg:justify-start gap-2 mb-4">
              <span className="text-[13px] font-semibold text-zinc-500 tracking-wider uppercase">
                Hotel Overview
              </span>
            </div>

            {/* Premium Header */}
            <h2 className="text-4xl md:text-5xl font-medium tracking-tight text-zinc-900 leading-[1.15] mb-5">
              Your Perfect <span className="font-serif italic font-normal text-zinc-800">Staycation</span> Awaits
            </h2>

            {/* Description */}
            <p className="text-zinc-600 text-[15px] leading-relaxed max-w-2xl mb-10 font-light">
              Overlooking the golden-hour waters of Manila Bay, our bayfront sanctuary pairs modern architectural calm with effortless Skyway access to Makati, BGC, and NAIA.
            </p>

            {/* Stat Row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 py-6 border-y border-zinc-100 mb-10 w-full text-center lg:text-left">
              {stats.map((stat) => (
                <div key={stat.label} className="group">
                  <div className="text-3xl md:text-4xl font-light tracking-tight text-zinc-900 mb-1 group-hover:text-black transition-colors duration-200">
                    {stat.value}
                  </div>
                  <div className="text-[12px] text-zinc-600 font-normal leading-normal">
                    {stat.label}
                  </div>
                </div>
              ))}
            </div>

            {/* Interactive Amenities Grid */}
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 w-full">
              {amenities.map((amenity) => (
                <Link
                  key={amenity.label}
                  href="/hotel-landing-page/availability"
                  className="flex flex-col items-center lg:items-start text-center lg:text-left gap-3 p-4 rounded-xl border border-zinc-100 hover:border-zinc-300 hover:bg-zinc-50/50 transition-all duration-300 group cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-lg bg-zinc-100 group-hover:bg-black group-hover:text-white flex items-center justify-center transition-all duration-300 shrink-0">
                    <span className="group-hover:scale-110 group-hover:text-white transition-all duration-300">
                      {React.cloneElement(amenity.icon, {
                        className: "text-zinc-800 group-hover:text-white transition-colors duration-300"
                      })}
                    </span>
                  </div>
                  <div className="flex flex-col items-center lg:items-start">
                    <h4 className="text-[14px] font-semibold text-zinc-900 mb-0.5 flex items-center justify-center lg:justify-start gap-1">
                      {amenity.label}
                      <ArrowUpRight size={12} className="opacity-0 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all duration-300 text-zinc-400" />
                    </h4>
                    <p className="hidden md:block text-[12px] text-zinc-600 font-light leading-snug">
                      {amenity.desc}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column — Interactive Rotating Manila Bayfront Gallery */}
        <div
          className="lg:col-span-5 flex flex-col gap-3"
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
        >
          <div className="relative overflow-hidden rounded-2xl shadow-sm border border-zinc-200/70 bg-zinc-100 h-[380px] md:h-[440px]">
            <Image
              width={800}
              height={900}
              unoptimized
              src={GALLERY_SLIDES[activeSlide].src}
              alt={GALLERY_SLIDES[activeSlide].title}
              className="w-full h-full object-cover transition-all duration-700 ease-out"
            />
            <div className="absolute inset-0 bg-linear-to-t from-black/65 via-black/10 to-transparent" />

            <div className="absolute top-4 left-4 bg-black/60 backdrop-blur-xs text-white text-[10px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-sm">
              {activeSlide + 1} / {GALLERY_SLIDES.length}
            </div>

            <div className="absolute top-4 right-4 flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Previous gallery photo"
                onClick={() =>
                  setActiveSlide(
                    (prev) => (prev - 1 + GALLERY_SLIDES.length) % GALLERY_SLIDES.length
                  )
                }
                className="w-8 h-8 rounded-full bg-white/90 hover:bg-white text-zinc-900 flex items-center justify-center shadow-xs cursor-pointer transition-colors"
              >
                <ChevronLeft size={15} />
              </button>
              <button
                type="button"
                aria-label="Next gallery photo"
                onClick={() =>
                  setActiveSlide((prev) => (prev + 1) % GALLERY_SLIDES.length)
                }
                className="w-8 h-8 rounded-full bg-white/90 hover:bg-white text-zinc-900 flex items-center justify-center shadow-xs cursor-pointer transition-colors"
              >
                <ChevronRight size={15} />
              </button>
            </div>

            <div className="absolute bottom-4 left-4 right-4 text-white space-y-2.5">
              <div>
                <p className="font-serif text-xl leading-tight">
                  {GALLERY_SLIDES[activeSlide].title}
                </p>
                <p className="text-xs text-white/85 mt-0.5">
                  {GALLERY_SLIDES[activeSlide].caption}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {GALLERY_SLIDES.map((slide, idx) => (
                  <button
                    key={slide.src}
                    type="button"
                    aria-label={`Jump to gallery slide ${idx + 1}: ${slide.title}`}
                    onClick={() => setActiveSlide(idx)}
                    className="flex-1 h-1 rounded-full bg-white/30 overflow-hidden cursor-pointer"
                  >
                    {idx < activeSlide ? (
                      <div className="h-full w-full bg-white rounded-full" />
                    ) : idx === activeSlide ? (
                      <div
                        key={`overview-bar-${activeSlide}`}
                        className="h-full w-full bg-white rounded-full origin-left"
                        style={{
                          animation: `hosGalleryProgress ${GALLERY_INTERVAL_MS}ms linear forwards`,
                          animationPlayState: isPaused ? "paused" : "running",
                        }}
                      />
                    ) : null}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2.5">
            {GALLERY_SLIDES.map((slide, idx) => (
              <button
                key={slide.src}
                type="button"
                aria-label={`View ${slide.title}`}
                onClick={() => setActiveSlide(idx)}
                className={`relative aspect-[4/3] rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${
                  activeSlide === idx
                    ? "border-zinc-950 ring-1 ring-zinc-950"
                    : "border-transparent opacity-70 hover:opacity-100"
                }`}
              >
                <Image
                  width={200}
                  height={150}
                  unoptimized
                  src={slide.src}
                  alt={slide.title}
                  className="w-full h-full object-cover"
                />
              </button>
            ))}
          </div>
        </div>

      </div>
    </section>
  );
}
