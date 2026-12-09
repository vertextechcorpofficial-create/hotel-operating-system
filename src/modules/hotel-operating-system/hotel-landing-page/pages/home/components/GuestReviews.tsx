"use client";

import { useState } from "react";
import { Quote, ArrowRight, BadgeCheck, MapPin } from "lucide-react";
import { reviews } from "../../../data/data";

export function GuestReviews() {
  const [showAll, setShowAll] = useState(false);
  const displayReviews = showAll ? reviews : reviews.slice(0, 3);
  const featuredReview = displayReviews[0];
  const sideReviews = displayReviews.slice(1);

  return (
    <section className="w-full max-w-[1400px] mx-auto pt-4 md:pt-16 px-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">

        {/* Column 1 — Header & CTA */}
        <div className="lg:col-span-4 flex flex-col items-start text-left lg:pr-4 lg:sticky lg:top-32">
          <div className="flex items-center gap-2 mb-4">
            <span className="text-[11px] font-bold text-[#B8891E] tracking-[0.22em] uppercase">
              Guest Chronicles
            </span>
          </div>

          <h2 className="text-4xl md:text-5xl font-serif tracking-tight text-[#1C1A17] leading-[1.15] mb-5 font-normal">
            What our guests{" "}
            <span className="italic font-normal text-[#1C1A17]/70">
              say about us
            </span>
          </h2>

          <p className="text-[13px] text-[#1C1A17]/65 font-sans tracking-wide leading-relaxed max-w-[280px] mb-8">
            Real stories from verified Manila Bayfront stays.
          </p>

          {/* Aggregate rating summary */}
          <div className="flex flex-col gap-1.5 mb-8 border-l-2 border-[#C59B27] pl-4 py-1">
            <div className="flex items-center gap-1.5">
              <span className="text-base font-bold text-[#1C1A17] font-sans tracking-tight">4.9 / 5.0 Rating</span>
            </div>
            <p className="text-[11px] text-[#1C1A17]/60 tracking-wide font-sans">
              Based on 640+ verified premium stays
            </p>
          </div>

          {/* View All Button */}
          <button
            type="button"
            onClick={() => setShowAll((prev) => !prev)}
            aria-expanded={showAll}
            className="flex items-center gap-4 bg-[#1C1A17] text-white border border-[#D4AF37]/40 rounded-xl pl-5 pr-2 py-2 hover:bg-[#C59B27] transition-all duration-300 group cursor-pointer"
          >
            <span className="font-medium text-[15px]">
              {showAll ? "Show Less" : `View All (${reviews.length})`}
            </span>
            <div className="w-9 h-9 rounded-full bg-white text-black flex items-center justify-center transition-transform group-hover:translate-x-0.5">
              <ArrowRight
                size={18}
                strokeWidth={2.5}
                className={`transition-transform duration-300 ${showAll ? "-rotate-90" : ""}`}
              />
            </div>
          </button>
        </div>

        {/* Columns 2 & 3 — Review Cards */}
        <div className="lg:col-span-8 grid grid-cols-1 md:grid-cols-2 gap-6">

          {/* Featured Review — Spans full width on layout viewports */}
          {featuredReview && (
            <div className="md:col-span-2 rounded-2xl relative bg-zinc-950 p-8 md:p-10 overflow-hidden group border border-zinc-950">
              {/* Decorative premium large quote mark */}
              <Quote
                size={90}
                className="absolute -top-2 right-4 text-white/[0.03] fill-white/[0.03] group-hover:text-white/[0.05] transition-colors duration-500 pointer-events-none"
              />

              {/* Score + Verified Guest header */}
              <div className="flex flex-wrap items-center justify-between gap-3 mb-6 relative z-10">
                <div className="text-[10px] font-bold tracking-[0.15em] text-amber-400 uppercase font-sans bg-white/5 border border-white/10 px-2.5 py-1 rounded-sm">
                  ★ {featuredReview.rating.toFixed(1)} Score
                </div>
                {featuredReview.verified && (
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-300 font-sans">
                    <BadgeCheck size={14} className="text-emerald-400 shrink-0" />
                    Verified Manila Bayfront Guest
                  </span>
                )}
              </div>

              {/* Review text — large serif style layout */}
              <p className="text-white text-lg md:text-xl font-light leading-relaxed mb-8 max-w-2xl relative z-10 font-sans">
                &ldquo;{featuredReview.review.split(". ")[0]}.{" "}
                <span className="font-serif italic text-zinc-300">
                  {featuredReview.review.split(". ").slice(1).join(". ")}
                </span>&rdquo;
              </p>

              {/* Profile row */}
              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-6 relative z-10">
                <div className="flex items-center gap-3.5">
                  <div className="relative shrink-0">
                    <div className={`w-10 h-10 rounded-full border flex items-center justify-center ${featuredReview.avatarTone}`}>
                      <span className="text-xs font-bold tracking-wider font-sans">{featuredReview.initials}</span>
                    </div>
                    {featuredReview.verified && (
                      <span
                        title="Verified Guest"
                        className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-400 border-2 border-zinc-950"
                      />
                    )}
                  </div>
                  <div>
                    <p className="text-white text-sm font-serif font-medium">{featuredReview.name}</p>
                    <p className="text-zinc-400 text-[11px] font-sans tracking-wide mt-0.5 flex items-center gap-1.5">
                      <MapPin size={11} className="text-[#C59B27] shrink-0" />
                      <span>{featuredReview.location}</span>
                      <span className="text-zinc-600">•</span>
                      <span>{featuredReview.stayType}</span>
                    </p>
                  </div>
                </div>
                <p className="text-zinc-400 text-[11px] font-sans tracking-wide">
                  {featuredReview.room} <span className="text-zinc-600 px-1">|</span> {featuredReview.date}
                </p>
              </div>
            </div>
          )}

          {/* Side Review Cards */}
          {sideReviews.map((review) => (
            <div
              key={review.id}
              className="relative bg-white rounded-2xl border border-zinc-200 p-6 md:p-8 hover:border-zinc-400 transition-colors duration-200 group overflow-hidden flex flex-col justify-between"
            >
              <div className="relative z-10">
                {/* Micro-score + verified stay row */}
                <div className="flex items-center justify-between gap-2 mb-4">
                  <div className="text-[10px] font-bold tracking-[0.15em] text-zinc-800 uppercase font-sans bg-zinc-50 border border-zinc-200/60 px-2 py-0.5 w-fit rounded-sm">
                    ★ {review.rating.toFixed(1)} Score
                  </div>
                  {review.verified && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200/70 px-2 py-0.5 rounded-full font-sans">
                      <BadgeCheck size={12} className="text-emerald-600 shrink-0" />
                      Verified Stay
                    </span>
                  )}
                </div>

                {/* Review text */}
                <p className="text-[13px] text-zinc-600 leading-relaxed font-sans mb-8 font-normal">
                  &ldquo;{review.review}&rdquo;
                </p>
              </div>

              {/* Profile row adjusted structurally at the bottom border row */}
              <div className="flex items-center gap-3 border-t border-zinc-100 pt-5 relative z-10">
                <div className="relative shrink-0">
                  <div className={`w-9 h-9 rounded-full border flex items-center justify-center ${review.avatarTone}`}>
                    <span className="text-[11px] font-bold font-sans">{review.initials}</span>
                  </div>
                  {review.verified && (
                    <span
                      title="Verified Guest"
                      className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-white"
                    />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-zinc-900 text-[13px] font-serif font-medium truncate">{review.name}</p>
                  <p className="text-zinc-500 text-[11px] font-sans tracking-wide mt-0.5 truncate">
                    {review.location} <span className="text-zinc-300 px-0.5">•</span> {review.stayType}
                  </p>
                  <p className="text-zinc-500 text-[11px] font-sans tracking-wide mt-0.5 truncate">
                    {review.room} <span className="text-zinc-300 px-0.5">|</span> {review.date}
                  </p>
                </div>
              </div>
            </div>
          ))}

        </div>
      </div>
    </section>
  );
}