"use client";

import { Suspense, useState, useMemo } from "react";
import { 
  Calendar as CalendarIcon, 
  User, 
  ChevronDown, 
  ArrowRight, 
  Minus, 
  Plus, 
  Tag, 
  Check 
} from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { parseAdultsParam, parseChildrenParam, parseValidDateParam } from "../../../lib/url-params";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";

const VARIANT_PALETTE = ["zinc", "amber", "dark", "emerald", "blue"] as const;

interface BookingWidgetProps {
  dynamicBadges?: Array<string | { badge?: string }>;
}

function BookingWidgetInner({ dynamicBadges = [] }: BookingWidgetProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const roomBadges = useMemo(() => {
    const baseOption = { id: "all", label: "All Rooms", variant: "zinc" };
    
    if (!Array.isArray(dynamicBadges)) return [baseOption];

    const fetchedOptions = dynamicBadges
      .map((item) => {
        const badgeName = typeof item === "string" ? item : item?.badge;
        if (!badgeName || typeof badgeName !== "string") return null;
        return badgeName;
      })
      .filter((b): b is string => b !== null);

    // Deduplicate
    const uniqueBadges = [...new Set(fetchedOptions)];

    const options = uniqueBadges.map((badge, index) => ({
      id: badge,
      label: `${badge}`,
      variant: VARIANT_PALETTE[index % VARIANT_PALETTE.length],
    }));

    return [baseOption, ...options];
  }, [dynamicBadges]);

  // Initialize states from URL if they exist to keep the UI synchronized
  const [checkin, setCheckin] = useState<Date | undefined>(
    parseValidDateParam(searchParams.get("checkin"))
  );
  const [checkout, setCheckout] = useState<Date | undefined>(
    parseValidDateParam(searchParams.get("checkout"))
  );
  const [adults, setAdults] = useState(parseAdultsParam(searchParams.get("adults"), 2, 20));
  const [children, setChildren] = useState(parseChildrenParam(searchParams.get("children"), 0, 20));
  const [selectedBadge, setSelectedBadge] = useState(searchParams.get("badge") || "all");
  const [datePromptError, setDatePromptError] = useState<string | null>(null);

  const handleSearch = () => {
    if (!checkin || !checkout) {
      const msg = "Please select both check-in and check-out dates first.";
      setDatePromptError(msg);
      toast.error(msg);
      return;
    }

    const checkinDay = new Date(checkin.getFullYear(), checkin.getMonth(), checkin.getDate()).getTime();
    const checkoutDay = new Date(checkout.getFullYear(), checkout.getMonth(), checkout.getDate()).getTime();
    if (checkoutDay <= checkinDay) {
      const msg = "Check-out date must be after check-in date.";
      setDatePromptError(msg);
      toast.error(msg);
      return;
    }

    setDatePromptError(null);
    const params = new URLSearchParams();

    const formatDateForUrl = (d: Date) => {
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      return `${year}-${month}-${day}`;
    };

    if (checkin) params.set("checkin", formatDateForUrl(checkin));
    if (checkout) params.set("checkout", formatDateForUrl(checkout));
    params.set("adults", adults.toString());
    params.set("children", children.toString());
    
    if (selectedBadge !== "all") {
      params.set("badge", selectedBadge);
    }

    router.push(`/hotel-landing-page/rooms?${params.toString()}`);
  };

  const formatDisplayDate = (date: Date | undefined) => {
    if (!date) return "Add date";
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  };

  const currentBadgeLabel = roomBadges.find((b) => b.id === selectedBadge)?.label || "All Rooms";

  return (
    <div className="w-full mx-auto p-0 select-none">
      <div className="bg-white/95 backdrop-blur-md rounded-2xl p-5 md:p-6 shadow-xl shadow-zinc-950/10 relative border border-[#D4AF37]/25">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4 relative">
          
          {/* Check-in */}
          <div className="flex flex-col gap-1.5 col-span-1 relative">
            <label className="text-[9px] font-bold tracking-[0.18em] text-[#B8891E] uppercase font-sans">
              Check-in
            </label>
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label={`Check-in date: ${formatDisplayDate(checkin)}`}
                  className={`w-full text-left relative flex items-center justify-between transition-colors rounded-xl px-3 md:px-4 py-3 cursor-pointer group border ${
                  datePromptError && !checkin
                    ? "bg-rose-50/50 border-rose-400"
                    : "bg-[#FAF8F5] hover:bg-[#F3EFE6] border-[#D4AF37]/25"
                }`}>
                  <div className="flex items-center gap-2 min-w-0">
                    <CalendarIcon size={14} className="text-[#C59B27] shrink-0 transition-colors" />
                    <span className="text-xs font-bold uppercase tracking-wider text-[#1C1A17] font-sans truncate">
                      {formatDisplayDate(checkin)}
                    </span>
                  </div>
                  <ChevronDown size={13} className="text-[#1C1A17]/50 shrink-0 transition-transform group-hover:translate-y-px" />
                </button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  selected={checkin}
                  onSelect={(d) => {
                    setCheckin(d);
                    if (d && checkout && checkout <= d) {
                      setCheckout(undefined);
                    }
                    setDatePromptError(null);
                  }}
                  disabled={(date) => date < new Date(new Date().setHours(0, 0, 0, 0))}
                  initialFocus
                />
              </PopoverContent>
            </Popover>
          </div>

          {/* Check-out */}
          <div className="flex flex-col gap-1.5 col-span-1 relative">
            <label className="text-[9px] font-bold tracking-[0.18em] text-[#B8891E] uppercase font-sans">
              Check-out
            </label>
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label={`Check-out date: ${formatDisplayDate(checkout)}`}
                  className={`w-full text-left relative flex items-center justify-between transition-colors rounded-xl px-3 md:px-4 py-3 cursor-pointer group border ${
                  datePromptError && (!checkout || (checkin && checkout <= checkin))
                    ? "bg-rose-50/50 border-rose-400"
                    : "bg-[#FAF8F5] hover:bg-[#F3EFE6] border-[#D4AF37]/25"
                }`}>
                  <div className="flex items-center gap-2 min-w-0">
                    <CalendarIcon size={14} className="text-[#C59B27] shrink-0 transition-colors" />
                    <span className="text-xs font-bold uppercase tracking-wider text-[#1C1A17] font-sans truncate">
                      {formatDisplayDate(checkout)}
                    </span>
                  </div>
                  <ChevronDown size={13} className="text-[#1C1A17]/50 shrink-0 transition-transform group-hover:translate-y-px" />
                </button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  selected={checkout}
                  onSelect={(d) => {
                    setCheckout(d);
                    setDatePromptError(null);
                  }}
                  disabled={(date) => checkin ? date <= checkin : date < new Date()}
                  initialFocus
                />
              </PopoverContent>
            </Popover>
          </div>

          {/* Occupancy */}
          <div className="flex flex-col gap-1.5 col-span-2 md:col-span-1 relative">
            <label className="text-[9px] font-bold tracking-[0.18em] text-[#B8891E] uppercase font-sans">
              Occupancy
            </label>
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label={`Occupancy: ${adults} adults, ${children} children`}
                  className="w-full text-left flex items-center justify-between bg-[#FAF8F5] hover:bg-[#F3EFE6] border border-[#D4AF37]/25 transition-colors rounded-xl px-3 md:px-4 py-3 cursor-pointer group"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <User size={14} className="text-[#C59B27] shrink-0 transition-colors" />
                    <span className="text-xs font-bold tracking-tight text-[#1C1A17] font-sans truncate">
                      {adults} {adults === 1 ? "Adult" : "Adults"} <span className="text-zinc-400 font-light px-1">/</span> {children} {children === 1 ? "Child" : "Children"}
                    </span>
                  </div>
                  <ChevronDown size={13} className="text-[#1C1A17]/50 shrink-0 transition-transform group-hover:translate-y-px" />
                </button>
              </PopoverTrigger>

              <PopoverContent className="w-72 p-4 bg-white shadow-xl shadow-zinc-950/10 border-[#D4AF37]/25" align="start" sideOffset={8}>
                <div className="flex flex-col gap-4">
                  <div className="flex items-center justify-between">
                    <div className="flex flex-col">
                      <span className="text-xs font-bold text-[#1C1A17] tracking-tight">Adults</span>
                      <span className="text-[10px] text-zinc-600 font-medium">Ages 13 or above</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        aria-label="Decrease adults"
                        onClick={() => setAdults(Math.max(1, adults - 1))}
                        className="w-7 h-7 rounded-full border border-zinc-200 flex items-center justify-center text-zinc-600 hover:border-[#1C1A17] hover:text-[#1C1A17] transition-colors disabled:opacity-30"
                        disabled={adults <= 1}
                      >
                        <Minus size={11} strokeWidth={2.5} />
                      </button>
                      <span className="text-xs font-bold w-4 text-center text-[#1C1A17]">{adults}</span>
                      <button
                        type="button"
                        aria-label="Increase adults"
                        onClick={() => setAdults(Math.min(10, adults + 1))}
                        disabled={adults >= 10}
                        className="w-7 h-7 rounded-full border border-zinc-200 flex items-center justify-center text-zinc-600 hover:border-[#1C1A17] hover:text-[#1C1A17] transition-colors disabled:opacity-30"
                      >
                        <Plus size={11} strokeWidth={2.5} />
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-4 border-t border-zinc-100">
                    <div className="flex flex-col">
                      <span className="text-xs font-bold text-[#1C1A17] tracking-tight">Children</span>
                      <span className="text-[10px] text-zinc-600 font-medium">Ages 0-12</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        aria-label="Decrease children"
                        onClick={() => setChildren(Math.max(0, children - 1))}
                        className="w-7 h-7 rounded-full border border-zinc-200 flex items-center justify-center text-zinc-600 hover:border-[#1C1A17] hover:text-[#1C1A17] transition-colors disabled:opacity-30"
                        disabled={children <= 0}
                      >
                        <Minus size={11} strokeWidth={2.5} />
                      </button>
                      <span className="text-xs font-bold w-4 text-center text-[#1C1A17]">{children}</span>
                      <button
                        type="button"
                        aria-label="Increase children"
                        onClick={() => setChildren(Math.min(10, children + 1))}
                        disabled={children >= 10}
                        className="w-7 h-7 rounded-full border border-zinc-200 flex items-center justify-center text-zinc-600 hover:border-[#1C1A17] hover:text-[#1C1A17] transition-colors disabled:opacity-30"
                      >
                        <Plus size={11} strokeWidth={2.5} />
                      </button>
                    </div>
                  </div>
                </div>
              </PopoverContent>
            </Popover>
          </div>

          {/* Collection / Badge Filter Dropdown */}
          <div className="flex flex-col gap-1.5 col-span-2 md:col-span-1">
            <label className="text-[9px] font-bold tracking-[0.18em] text-[#B8891E] uppercase font-sans">
              Collection
            </label>
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label={`Collection: ${currentBadgeLabel}`}
                  className="w-full text-left flex items-center justify-between bg-[#FAF8F5] hover:bg-[#F3EFE6] border border-[#D4AF37]/25 transition-colors rounded-xl px-3 md:px-4 py-3 cursor-pointer group"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Tag size={14} className="text-[#C59B27] shrink-0 transition-colors" />
                    <span className="text-xs font-bold text-[#1C1A17] font-sans truncate">
                      {currentBadgeLabel}
                    </span>
                  </div>
                  <ChevronDown size={13} className="text-[#1C1A17]/50 shrink-0 transition-transform group-hover:translate-y-px" />
                </button>
              </PopoverTrigger>
              <PopoverContent className="w-[var(--radix-popover-trigger-width)] min-w-[220px] p-1.5 bg-white shadow-xl shadow-zinc-950/10 border-[#D4AF37]/25" align="start" sideOffset={8}>
                <div className="flex flex-col gap-0.5">
                  {roomBadges.map((item) => {
                    const isSelected = selectedBadge === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSelectedBadge(item.id)}
                        className={`flex items-center justify-between text-xs font-semibold text-left px-3 py-2.5 rounded-lg transition-colors cursor-pointer w-full group ${
                          isSelected 
                            ? "bg-[#1C1A17] text-[#E6C875]" 
                            : "text-[#1C1A17] hover:bg-[#FAF8F5]"
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {isSelected && <Check size={12} strokeWidth={3} className="shrink-0" />}
                          <span className={`truncate ${!isSelected && "group-hover:translate-x-0.5 transition-transform"}`}>
                            {item.label}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </PopoverContent>
            </Popover>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mt-5 md:mt-6">
          {datePromptError ? (
            <p className="text-xs font-medium text-rose-600" role="alert">
              {datePromptError}
            </p>
          ) : (
            <span />
          )}
          <button 
            type="button"
            onClick={handleSearch}
            className="w-full md:w-auto min-w-[190px] bg-[#1C1A17] text-white border border-[#D4AF37]/40 rounded-xl px-6 py-3.5 text-[10px] font-bold uppercase tracking-[0.2em] transition-all duration-150 hover:bg-[#C59B27] flex items-center justify-center gap-2 shadow-xs cursor-pointer group/btn"
          >
            <span>Check Availability</span>
            <ArrowRight size={12} className="transition-transform group-hover/btn:translate-x-0.5" strokeWidth={2.5} />
          </button>
        </div>
      </div>
    </div>
  );
}

export function BookingWidget(props: BookingWidgetProps) {
  return (
    <Suspense fallback={<div className="w-full mx-auto p-0 min-h-[120px] bg-white rounded-xl shadow-xl shadow-zinc-950/5 relative border border-zinc-100 flex items-center justify-center"><span className="text-sm text-zinc-400">Loading...</span></div>}>
      <BookingWidgetInner {...props} />
    </Suspense>
  );
}