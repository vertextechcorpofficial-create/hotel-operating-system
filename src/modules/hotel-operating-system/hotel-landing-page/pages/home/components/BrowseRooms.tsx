"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowRight,
  BedDouble,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Sparkles,
  Users,
} from "lucide-react";
import { RoomCard } from "./RoomCard";
import { useRooms } from "../hooks/useRooms";

export function BrowseRooms() {
  const { rooms, loading } = useRooms();
  const [activeFilter, setActiveFilter] = useState<string>("All");
  const [spotlightIndex, setSpotlightIndex] = useState(0);

  const filterTabs = useMemo(
    () => ["All", ...Array.from(new Set(rooms.map((r) => r.badge || "Standard")))],
    [rooms]
  );

  const filteredRooms = useMemo(
    () =>
      activeFilter === "All"
        ? rooms
        : rooms.filter((r) => r.badge === activeFilter),
    [activeFilter, rooms]
  );

  const safeSpotlightIndex =
    filteredRooms.length > 0 ? spotlightIndex % filteredRooms.length : 0;
  const featuredRoom = filteredRooms[safeSpotlightIndex];

  const handleFilterChange = (tab: string) => {
    setActiveFilter(tab);
    setSpotlightIndex(0);
  };

  const handlePrev = () => {
    if (filteredRooms.length === 0) return;
    setSpotlightIndex(
      (prev) => (prev - 1 + filteredRooms.length) % filteredRooms.length
    );
  };

  const handleNext = () => {
    if (filteredRooms.length === 0) return;
    setSpotlightIndex((prev) => (prev + 1) % filteredRooms.length);
  };

  if (loading) {
    return (
      <section className="max-w-[1400px] mx-auto py-20 px-4 text-center text-sm text-[#1C1A17]/60">
        Loading suites &amp; villas...
      </section>
    );
  }

  return (
    <section
      id="suites"
      className="max-w-[1400px] mx-auto py-16 md:py-24 px-4 select-none"
    >
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end mb-8 gap-4">
        <div>
          <span className="text-[11px] font-bold text-[#B8891E] tracking-[0.22em] uppercase">
            Select Your Sanctuary
          </span>
          <h2 className="font-serif text-4xl md:text-5xl font-normal tracking-tight text-[#1C1A17] leading-[1.15] mt-2">
            The Luxury Suites &amp; <span className="italic">Villas</span>
          </h2>
          <p className="text-sm text-[#1C1A17]/65 mt-2 max-w-xl">
            Spacious bayfront accommodations crafted for quiet coastal mornings and private sunset views.
          </p>
        </div>

        <Link
          href="/hotel-landing-page/rooms"
          className="inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.16em] bg-[#1C1A17] text-white border border-[#D4AF37]/40 hover:bg-[#C59B27] transition-colors shrink-0"
        >
          See All Suites
          <ArrowRight size={14} />
        </Link>
      </div>

      {/* Category Filter Pills */}
      <div className="flex gap-2.5 mb-10 overflow-x-auto pb-2 scrollbar-none">
        {filterTabs.map((tab) => {
          const isActive = activeFilter === tab;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => handleFilterChange(tab)}
              className={`rounded-xl px-4 py-2 text-[11px] font-bold uppercase tracking-[0.16em] cursor-pointer transition-all shrink-0 border ${
                isActive
                  ? "bg-[#1C1A17] text-[#E6C875] border-[#D4AF37]/50 shadow-sm"
                  : "bg-white text-[#1C1A17]/65 border-[#D4AF37]/20 hover:border-[#C59B27]/50 hover:text-[#1C1A17]"
              }`}
            >
              {tab}
            </button>
          );
        })}
      </div>

      {/* Featured Split-Panel Suite Spotlight */}
      {featuredRoom && (
        <div className="grid grid-cols-1 lg:grid-cols-12 rounded-2xl overflow-hidden bg-white border border-[#D4AF37]/25 shadow-sm mb-12">
          {/* Media Panel */}
          <div className="lg:col-span-7 relative min-h-[300px] sm:min-h-[380px] lg:min-h-[440px] bg-[#1C1A17]">
            <Image
              fill
              unoptimized
              src={featuredRoom.image}
              alt={featuredRoom.name}
              className="object-cover"
              sizes="(max-width: 1024px) 100vw, 58vw"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />

            <div className="absolute top-4 left-4 right-4 flex items-center justify-between gap-2">
              <span className="rounded-full bg-[#1C1A17]/80 backdrop-blur-sm text-[#E6C875] border border-[#D4AF37]/35 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em]">
                {featuredRoom.badge || "Signature Suite"}
              </span>
              <span className="rounded-full bg-black/55 backdrop-blur-sm text-white/90 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.16em]">
                Suite {safeSpotlightIndex + 1} of {filteredRooms.length}
              </span>
            </div>

            <div className="absolute bottom-4 left-4 right-4 flex items-end justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3 text-xs text-white/90">
                <span className="inline-flex items-center gap-1.5 bg-black/45 backdrop-blur-xs px-3 py-1.5 rounded-lg">
                  <Maximize2 size={13} className="text-[#E6C875]" />
                  {featuredRoom.sqm}
                </span>
                <span className="inline-flex items-center gap-1.5 bg-black/45 backdrop-blur-xs px-3 py-1.5 rounded-lg">
                  <BedDouble size={13} className="text-[#E6C875]" />
                  {featuredRoom.bed}
                </span>
                <span className="inline-flex items-center gap-1.5 bg-black/45 backdrop-blur-xs px-3 py-1.5 rounded-lg">
                  <Users size={13} className="text-[#E6C875]" />
                  Up to {(featuredRoom.maxAdults ?? 2) + (featuredRoom.maxChildren ?? 0)} Guests
                </span>
              </div>

              {filteredRooms.length > 1 && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handlePrev}
                    aria-label="Previous suite"
                    className="w-9 h-9 rounded-full bg-white/90 text-[#1C1A17] hover:bg-[#D4AF37] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={handleNext}
                    aria-label="Next suite"
                    className="w-9 h-9 rounded-full bg-white/90 text-[#1C1A17] hover:bg-[#D4AF37] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Editorial Details Panel */}
          <div className="lg:col-span-5 p-6 sm:p-8 lg:p-10 flex flex-col justify-between bg-white">
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#B8891E]">
                  {featuredRoom.type} Collection
                </span>
                <span className="text-xs font-semibold text-[#1C1A17]/70">
                  ★ {featuredRoom.rating.toFixed(1)} ({featuredRoom.reviews} stays)
                </span>
              </div>

              <h3 className="font-serif text-2xl sm:text-3xl font-normal text-[#1C1A17] leading-snug mb-3">
                {featuredRoom.name}
              </h3>

              <div className="flex items-baseline gap-2 mb-5 pb-5 border-b border-[#D4AF37]/20">
                <span className="font-serif text-3xl text-[#1C1A17]">
                  ₱{featuredRoom.price.toLocaleString()}
                </span>
                <span className="text-xs uppercase tracking-[0.16em] text-[#1C1A17]/55">
                  / night
                </span>
              </div>

              <p className="text-sm text-[#1C1A17]/70 leading-relaxed mb-6">
                {featuredRoom.description ||
                  "Thoughtfully appointed coastal suite featuring private lounge seating, curated linens, and serene bayfront views."}
              </p>

              <div className="mb-8">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#1C1A17]/55 mb-3">
                  Suite Privileges
                </p>
                <div className="flex flex-wrap gap-2">
                  {featuredRoom.amenities.slice(0, 5).map((item) => (
                    <span
                      key={item}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#FAF8F5] border border-[#D4AF37]/20 px-3 py-1.5 text-xs text-[#1C1A17]/80"
                    >
                      <Sparkles size={11} className="text-[#C59B27]" />
                      {item}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                href={`/hotel-landing-page/rooms/${featuredRoom.id}`}
                className="flex-1 min-w-[180px] inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-xs font-bold uppercase tracking-[0.16em] bg-[#1C1A17] text-white border border-[#D4AF37]/40 hover:bg-[#C59B27] transition-colors"
              >
                Reserve Suite
                <ArrowRight size={14} />
              </Link>
              <Link
                href="/hotel-landing-page/availability"
                className="inline-flex items-center justify-center rounded-xl px-4 py-3 text-xs font-semibold uppercase tracking-[0.14em] border border-[#D4AF37]/35 text-[#1C1A17] hover:bg-[#FAF8F5] transition-colors"
              >
                Check Dates
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Horizontal Suite Strip */}
      <div className="relative group/carousel">
        <div className="flex gap-6 overflow-x-auto snap-x snap-mandatory scroll-smooth scrollbar-none pb-4 w-full">
          {filteredRooms.map((room) => (
            <div
              key={room.id}
              className="w-[290px] sm:w-[340px] md:w-[360px] shrink-0 snap-start"
            >
              <RoomCard room={room} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
