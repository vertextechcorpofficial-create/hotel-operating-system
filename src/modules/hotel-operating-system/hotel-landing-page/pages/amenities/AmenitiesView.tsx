"use client";

import { useState } from "react";
import { AmenityPostRow } from "./AmenityPostRow";
import { amenities } from "../../data/amenitiesData";
import type { AmenityCategory } from "../../types/types";

type FilterCategory = "all" | AmenityCategory;

const CATEGORY_TABS: Array<{ id: FilterCategory; label: string }> = [
  { id: "all", label: "All Spaces" },
  { id: "leisure", label: "Leisure & Pool" },
  { id: "wellness", label: "Wellness & Spa" },
  { id: "culinary", label: "Culinary & Cellar" },
  { id: "services", label: "Concierge & Transfers" },
];

export function AmenitiesView() {
  const [activeCategory, setActiveCategory] = useState<FilterCategory>("all");

  const filteredAmenities =
    activeCategory === "all"
      ? amenities
      : amenities.filter((item) => item.category === activeCategory);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 text-[#1C1A17] pb-20">
      {/* Editorial Magazine Header Section */}
      <div className="mb-8 pb-6 border-b border-[#D4AF37]/25 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5 text-left max-w-2xl">
          <span className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#B8891E] block">
            Manila Bayfront Inclusions &amp; Services
          </span>
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-serif font-normal tracking-tight text-[#1C1A17]">
            Spaces designed for{" "}
            <span className="italic font-normal text-[#1C1A17]/75">
              absolute elevation
            </span>
          </h1>
        </div>
        <div className="rounded-xl text-[11px] font-bold uppercase tracking-wider text-[#B8891E] bg-[#FAF8F5] border border-[#D4AF37]/30 px-3.5 py-2 w-fit">
          {filteredAmenities.length}{" "}
          {filteredAmenities.length === 1 ? "Space" : "Spaces"} Available
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2.5 mb-6">
        {CATEGORY_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveCategory(tab.id)}
            className={`px-4 py-2 rounded-xl text-[11px] font-bold uppercase tracking-[0.14em] transition-all cursor-pointer border ${
              activeCategory === tab.id
                ? "bg-[#1C1A17] text-[#E6C875] border-[#D4AF37]/50 shadow-xs"
                : "bg-white hover:bg-[#FAF8F5] text-[#1C1A17]/70 border-[#D4AF37]/25"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Sequential Long-form Editorial Feed */}
      <div className="space-y-4 divide-y divide-zinc-100 animate-fade-in">
        {filteredAmenities.map((amenity, index) => (
          <AmenityPostRow key={amenity.id} amenity={amenity} index={index} />
        ))}
      </div>
    </div>
  );
}