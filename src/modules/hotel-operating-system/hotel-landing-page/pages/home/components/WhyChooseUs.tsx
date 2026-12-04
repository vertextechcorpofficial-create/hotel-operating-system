"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Clock } from "lucide-react";
import { amenities } from "../../../data/amenitiesData";

type PrivilegeFilter = "all" | "leisure" | "wellness" | "culinary" | "concierge";

const FILTER_OPTIONS: { key: PrivilegeFilter; label: string }[] = [
  { key: "all", label: "All Privileges" },
  { key: "leisure", label: "Pool & Recreation" },
  { key: "wellness", label: "Wellness & Spa" },
  { key: "culinary", label: "Culinary & Lounge" },
  { key: "concierge", label: "Transfer & VIP" },
];

export function WhyChooseUs() {
  const [activeCategory, setActiveCategory] = useState<PrivilegeFilter>("all");

  const counts = useMemo(() => {
    const map: Record<PrivilegeFilter, number> = {
      all: amenities.length,
      leisure: 0,
      wellness: 0,
      culinary: 0,
      concierge: 0,
    };
    for (const item of amenities) {
      if (item.category in map) {
        map[item.category as PrivilegeFilter] += 1;
      }
    }
    return map;
  }, []);

  const visiblePrivileges = useMemo(
    () =>
      activeCategory === "all"
        ? amenities.slice(0, 6)
        : amenities.filter((item) => item.category === activeCategory),
    [activeCategory]
  );

  return (
    <section className="w-full max-w-[1400px] mx-auto py-16 md:py-24 px-4 select-none">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
        <div>
          <span className="text-[11px] font-bold text-[#B8891E] tracking-[0.22em] uppercase">
            Tailored Lifestyles • Curated Privileges
          </span>
          <h2 className="font-serif text-4xl md:text-5xl font-normal tracking-tight text-[#1C1A17] leading-[1.15] mt-2">
            Your Coastal <span className="italic">Prerogative</span>
          </h2>
          <p className="text-sm text-[#1C1A17]/65 mt-2 max-w-xl">
            From sunset-facing infinity decks and traditional Hilot suites to private NAIA chauffeur transfers.
          </p>
        </div>

        <Link
          href="/hotel-landing-page/amenities"
          className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-[#1C1A17] hover:text-[#B8891E] transition-colors shrink-0"
        >
          Explore All Amenities
          <ArrowRight size={14} />
        </Link>
      </div>

      {/* Category Filter Pills with Counts */}
      <div className="flex flex-wrap gap-2.5 mb-10">
        {FILTER_OPTIONS.filter((opt) => opt.key === "all" || counts[opt.key] > 0).map(
          (opt) => {
            const isActive = activeCategory === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => setActiveCategory(opt.key)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-[11px] font-bold uppercase tracking-[0.14em] transition-all cursor-pointer border ${
                  isActive
                    ? "bg-[#C59B27] text-white border-[#C59B27] shadow-sm"
                    : "bg-white text-[#1C1A17]/70 border-[#D4AF37]/25 hover:border-[#C59B27] hover:text-[#1C1A17]"
                }`}
              >
                <span>{opt.label}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] ${
                    isActive
                      ? "bg-white/20 text-white"
                      : "bg-[#FAF8F5] text-[#1C1A17]/60"
                  }`}
                >
                  {counts[opt.key]}
                </span>
              </button>
            );
          }
        )}
      </div>

      {/* Privilege Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {visiblePrivileges.map((item) => (
          <div
            key={item.id}
            className="rounded-2xl bg-white border border-[#D4AF37]/20 p-6 flex flex-col justify-between hover:border-[#C59B27]/60 transition-colors"
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-4">
                <span className="rounded-full bg-[#FAF8F5] border border-[#D4AF37]/30 text-[#B8891E] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em]">
                  {item.tagline}
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] text-[#1C1A17]/55">
                  <Clock size={12} className="text-[#C59B27]" />
                  {item.hoursOfOperation}
                </span>
              </div>

              <h3 className="font-serif text-xl font-normal text-[#1C1A17] mb-2">
                {item.title}
              </h3>

              <p className="text-xs text-[#1C1A17]/65 leading-relaxed mb-5">
                {item.subtitle}
              </p>

              <ul className="space-y-2 mb-6">
                {item.highlights.slice(0, 3).map((highlight) => (
                  <li
                    key={highlight}
                    className="flex items-start gap-2 text-xs text-[#1C1A17]/80"
                  >
                    <Check
                      size={13}
                      className="text-[#C59B27] shrink-0 mt-0.5"
                    />
                    <span>{highlight}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="pt-4 border-t border-[#D4AF37]/15 flex items-center justify-between">
              <span className="text-[11px] text-[#1C1A17]/55 truncate pr-2">
                {item.locationDetails}
              </span>
              <Link
                href={`/hotel-landing-page/amenities?highlight=${item.id}`}
                className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-[0.14em] text-[#B8891E] hover:text-[#1C1A17] transition-colors shrink-0"
              >
                Privilege
                <ArrowRight size={12} />
              </Link>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
