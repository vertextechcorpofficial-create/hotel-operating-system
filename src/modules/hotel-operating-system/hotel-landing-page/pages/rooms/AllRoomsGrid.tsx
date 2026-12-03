"use client";

import { Suspense, useState, useMemo, useEffect } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { parseAdultsParam, parseChildrenParam } from "../../lib/url-params";
import Link from "next/link";
import {
  BedDouble,
  Users,
  SlidersHorizontal,
  Check,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  X,
} from "lucide-react";
import {
  Drawer,
  DrawerContent,
  DrawerTrigger,
  DrawerTitle,
  DrawerDescription,
} from "@/components/ui/drawer";
import { RoomData } from "../home/types/room.types";
import { getRoomTypesAvailability } from "../booking/services/booking.service";
import { BookingStepper } from "../../components/BookingStepper";

function formatDisplayDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

interface AllRoomsGridProps {
  initialRooms: RoomData[];
}

type CapacityTier = "all" | "couple" | "family" | "group";
type FeatureFilter = "all" | "king" | "queen_twin" | "balcony_pool";

const CAPACITY_TIERS: Array<{ id: CapacityTier; label: string }> = [
  { id: "all", label: "All Party Sizes" },
  { id: "couple", label: "Solo / Couple (1–2)" },
  { id: "family", label: "Family (3–4)" },
  { id: "group", label: "Suites & Groups (5+)" },
];

const FEATURE_FILTERS: Array<{ id: FeatureFilter; label: string }> = [
  { id: "all", label: "All Beds & Perks" },
  { id: "king", label: "King Bed" },
  { id: "queen_twin", label: "Queen / Twin" },
  { id: "balcony_pool", label: "Balcony / Pool" },
];

function AllRoomsGridInner({ initialRooms }: AllRoomsGridProps) {
  const searchParams = useSearchParams();
  const router = useRouter();

  const [rooms] = useState<RoomData[]>(initialRooms);
  const [activeCategory, setActiveCategory] = useState(searchParams.get("badge") || "All");
  const [capacityTier, setCapacityTier] = useState<CapacityTier>("all");
  const [featureFilter, setFeatureFilter] = useState<FeatureFilter>("all");
  const [quickViewRoomId, setQuickViewRoomId] = useState<number | null>(null);

  const existingRoomIdsRaw =
    searchParams.get("roomIds") || searchParams.get("roomId") || "";
  const searchQuery = (searchParams.get("search") || "").trim().toLowerCase();
  const checkinStr = searchParams.get("checkin") || "";
  const checkoutStr = searchParams.get("checkout") || "";
  const adultsCount = parseAdultsParam(searchParams.get("adults"), 2, 20);
  const childrenCount = parseChildrenParam(searchParams.get("children"), 0, 20);
  const guestCount = adultsCount + childrenCount;

  const calculatedNights = useMemo(() => {
    if (!checkinStr || !checkoutStr) return 0;
    return Math.round(
      (new Date(checkoutStr).getTime() - new Date(checkinStr).getTime()) /
        86400000,
    );
  }, [checkinStr, checkoutStr]);

  const activeSelectedIds = useMemo(() => {
    if (!existingRoomIdsRaw) return [];
    return existingRoomIdsRaw
      .split(",")
      .map((id) => Number(id.trim()))
      .filter(Boolean);
  }, [existingRoomIdsRaw]);

  const [availability, setAvailability] = useState<Record<number, { available: boolean; remaining: number }>>({});

  useEffect(() => {
    if (!checkinStr || !checkoutStr) {
      Promise.resolve().then(() => {
        setAvailability({});
      });
      return;
    }

    let active = true;
    getRoomTypesAvailability(checkinStr, checkoutStr)
      .then((data) => {
        if (active) {
          setAvailability(data);
        }
      })
      .catch((err) => {
        console.error("Failed to check room types availability:", err);
      });

    return () => {
      active = false;
    };
  }, [checkinStr, checkoutStr]);

  const categories = [
    "All",
    ...Array.from(new Set(rooms.map((r) => r.badge || "Standard"))),
  ];

  const filteredRooms = rooms.filter((room) => {
    const matchCategory = activeCategory === "All" || room.badge === activeCategory;
    const matchSearch =
      !searchQuery ||
      room.name.toLowerCase().includes(searchQuery) ||
      (room.badge || "").toLowerCase().includes(searchQuery);
    
    // Fallbacks if data doesn't explicitly have maxAdults, default to 2
    const roomAdults = room.maxAdults || 2;
    const roomChildren = room.maxChildren || 0;

    // Adult capacity must accommodate adultsCount; total capacity covers adults + children
    const totalRoomCap = roomAdults + roomChildren;
    const matchCapacity =
      roomAdults >= adultsCount && totalRoomCap >= guestCount;

    const matchTier =
      capacityTier === "all" ||
      (capacityTier === "couple" && totalRoomCap <= 2) ||
      (capacityTier === "family" && totalRoomCap >= 3 && totalRoomCap <= 4) ||
      (capacityTier === "group" && totalRoomCap >= 5);

    const bedLower = (room.bed || "").toLowerCase();
    const amenitiesLower = (room.amenities || []).join(" ").toLowerCase();
    const nameLower = room.name.toLowerCase();
    const matchFeature =
      featureFilter === "all" ||
      (featureFilter === "king" && bedLower.includes("king")) ||
      (featureFilter === "queen_twin" &&
        (bedLower.includes("queen") || bedLower.includes("twin"))) ||
      (featureFilter === "balcony_pool" &&
        (amenitiesLower.includes("balcony") ||
          amenitiesLower.includes("pool") ||
          nameLower.includes("pool")));

    return matchCategory && matchSearch && matchCapacity && matchTier && matchFeature;
  });

  const quickViewIndex =
    quickViewRoomId !== null
      ? filteredRooms.findIndex((r) => r.id === quickViewRoomId)
      : -1;
  const quickViewRoom =
    quickViewIndex >= 0 ? filteredRooms[quickViewIndex] : null;

  // Navigate straight to the detail page while keeping selection parameters intact
  const viewRoomDetails = (id: number) => {
    const params = new URLSearchParams(searchParams.toString());
    router.push(`/hotel-landing-page/rooms/${id}?${params.toString()}`);
  };

  return (
    <div className="max-w-[1300px] mx-auto px-6">
      <BookingStepper currentStep={1} />
      {/* Persistent Stay Dates Bar (Desktop - Balanced Editorial Layout) */}
      {checkinStr && checkoutStr && (
        <div className="hidden lg:flex relative mb-12 border-y border-neutral-200 py-5 items-center justify-between gap-8 transition-all">
          {/* Metadata Stream */}
          <div className="flex items-center gap-x-16">
            {/* Stay Period */}
            <div className="flex flex-col gap-1">
              <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-zinc-400">
                Dates
              </span>
              <div className="flex items-baseline gap-2 font-serif text-lg text-zinc-900 tracking-tight">
                {checkinStr && checkoutStr ? (
                  <>
                    <span>{formatDisplayDate(checkinStr)}</span>
                    <span className="text-zinc-300 font-light">—</span>
                    <span>{formatDisplayDate(checkoutStr)}</span>
                    <span className="text-zinc-400 text-xs font-sans tracking-normal ml-2">
                      ({calculatedNights} {calculatedNights === 1 ? "night" : "nights"})
                    </span>
                  </>
                ) : (
                  <span className="text-zinc-500 italic">No dates selected</span>
                )}
              </div>
            </div>

            {/* Occupants */}
            <div className="flex flex-col gap-1">
              <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-zinc-400">
                Guests
              </span>
              <span className="font-serif text-lg text-zinc-900">
                {guestCount} Guests
              </span>
            </div>

            {/* Selection Status */}
            <div className="flex flex-col gap-1">
              <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-zinc-400">
                Selection
              </span>
              <span className="font-serif text-lg text-zinc-900">
                {activeSelectedIds.length > 0
                  ? `${activeSelectedIds.length} Space(s)`
                  : "None selected"}
              </span>
            </div>
          </div>

          {/* Action Buttons - Always Visible & Structured */}
          <div className="flex items-center gap-3 shrink-0">
            <Link
              href={`/hotel-landing-page/availability?${searchParams.toString()}`}
              className="px-5 py-2.5 border border-zinc-200 text-zinc-800 text-[10px] font-bold uppercase tracking-[0.15em] transition-colors hover:bg-zinc-50 hover:border-zinc-400 rounded-sm text-center min-w-[110px]"
            >
              Edit Stay
            </Link>

            <Link
              href={
                activeSelectedIds.length > 0
                  ? `/hotel-landing-page/booking?${searchParams.toString()}`
                  : "#"
              }
              className={`px-6 py-2.5 text-[10px] font-bold uppercase tracking-[0.15em] transition-all duration-200 rounded-sm text-center flex items-center justify-center gap-2 min-w-[140px]
                ${
                  activeSelectedIds.length > 0
                    ? "bg-zinc-950 text-white hover:bg-black cursor-pointer"
                    : "bg-zinc-100 text-zinc-400 pointer-events-none opacity-60"
                }`}
            >
              <span>Review Booking</span>
              {activeSelectedIds.length > 0 && (
                <span className="flex items-center justify-center bg-white/20 text-white text-[9px] h-4 min-w-[16px] px-1 rounded-xs font-mono font-bold">
                  {activeSelectedIds.length}
                </span>
              )}
            </Link>
          </div>
        </div>
      )}

      {/* Persistent Stay Dates Drawer (Mobile) */}
      {checkinStr && checkoutStr && (
        <div className="lg:hidden fixed bottom-0 left-0 right-0 p-2 bg-white border-t border-neutral-100 z-20 ">
          <Drawer>
            <DrawerTrigger asChild>
              <button className="w-full bg-neutral-900 text-white py-3.5 rounded-md font-semibold text-sm shadow-sm flex items-center justify-center gap-2">
                <span>Booking Details</span>
              </button>
            </DrawerTrigger>
            <DrawerContent>
              <DrawerTitle className="sr-only">Booking Summary</DrawerTitle>
              <DrawerDescription className="sr-only">
                Review your selected stay dates and occupants.
              </DrawerDescription>
              <div className="p-6 pb-8 max-w-md mx-auto w-full">
                <div className="grid grid-cols-2 gap-y-6">
                  <div className="col-span-2">
                    <span className="text-sm font-semibold text-neutral-400 mb-1.5 block">
                      Stay Period
                    </span>
                    <div className="text-sm font-semibold text-neutral-900 flex items-center gap-2">
                      <span>{formatDisplayDate(checkinStr)}</span>
                      <ArrowRight size={12} className="text-neutral-300" />
                      <span>{formatDisplayDate(checkoutStr)}</span>
                      <span className="text-neutral-400 font-normal text-xs ml-1">
                        ({calculatedNights} nts)
                      </span>
                    </div>
                  </div>

                  <div>
                    <span className="text-sm font-semibold text-neutral-400 mb-1.5 block">
                      Occupants
                    </span>
                    <div className="text-sm font-semibold text-neutral-900">
                      {guestCount} Guests
                    </div>
                  </div>

                  <div>
                    <span className="text-sm font-semibold text-neutral-400 mb-1.5 block">
                      Selection
                    </span>
                    <div className="text-sm font-semibold text-neutral-900">
                      {activeSelectedIds.length} Selected
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 mt-8">
                  <Link
                    href={`/hotel-landing-page/availability?${searchParams.toString()}`}
                    className="flex-1 text-center px-4 py-3 bg-neutral-50 hover:bg-neutral-100 text-neutral-800 text-sm font-semibold rounded-xl transition-all duration-200"
                  >
                    Change Dates
                  </Link>
                  <Link
                    href={
                      activeSelectedIds.length > 0
                        ? `/hotel-landing-page/booking?${searchParams.toString()}`
                        : "#"
                    }
                    className={`flex-[1.2] group inline-flex items-center justify-center gap-2 px-4 py-3 bg-neutral-900 hover:bg-black text-white text-sm font-semibold rounded-xl transition-all duration-200 shadow-sm ${activeSelectedIds.length === 0 ? "opacity-50 pointer-events-none" : ""}`}
                  >
                    <span>Review Booking</span>
                    {activeSelectedIds.length > 0 && (
                      <span className="flex items-center justify-center bg-white/20 text-white text-[10px] h-5 w-5 rounded-full font-bold shrink-0">
                        {activeSelectedIds.length}
                      </span>
                    )}
                  </Link>
                </div>
              </div>
            </DrawerContent>
          </Drawer>
        </div>
      )}

      {/* Active Selection Session Notification Banner */}
   {activeSelectedIds.length > 0 && (
        <div className="mb-8 bg-zinc-950 text-white px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs tracking-wide animate-in fade-in duration-300 rounded-sm">
          
          {/* Subtle Status indicator & message */}
          <div className="flex items-center gap-3">
            <p className="font-sans text-zinc-300 font-light leading-relaxed">
              Active Selection Session — You have{" "}
              <span className="font-medium text-white">
                {activeSelectedIds.length} space(s)
              </span>{" "}
              staged. Select another option below to compare or add.
            </p>
          </div>

          {/* Minimalist Structural Link Action */}
          <Link
            href={`/hotel-landing-page/booking?roomIds=${existingRoomIdsRaw}&checkin=${checkinStr}&checkout=${checkoutStr}&adults=${adultsCount}&children=${childrenCount}`}
            className="text-[10px] font-bold uppercase tracking-[0.15em] text-white hover:text-zinc-300 transition-colors cursor-pointer shrink-0 border-b border-white pb-0.5 w-fit"
          >
            Return to Checkout Summary
          </Link>
        </div>
      )}

    {/* Header Container */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12 border-b border-zinc-200 pb-6">
        <div>
          <span className="text-[10px] uppercase tracking-[0.2em] font-bold text-zinc-400 block mb-2">
            Available Accommodations
          </span>
          <h1 className="text-3xl md:text-4xl font-serif tracking-tight text-zinc-900 font-normal">
            Select Your <span className="italic font-light text-zinc-500">Spaces</span>
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {searchQuery ? (
            <Link
              href="/hotel-landing-page/rooms"
              className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-zinc-900 bg-zinc-100 hover:bg-zinc-200 border border-zinc-300 px-3 py-1.5 rounded-sm transition-colors"
            >
              <span>Search: &ldquo;{searchParams.get("search")}&rdquo;</span>
              <span aria-hidden="true">×</span>
            </Link>
          ) : null}
          <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-zinc-500 bg-zinc-50 border border-zinc-200 px-3 py-1.5 rounded-sm w-fit">
            <SlidersHorizontal size={12} className="text-zinc-400" />
            <span>{filteredRooms.length} Options Found</span>
          </div>
        </div>
      </div>

      {/* Category & Capacity-Tier Pills */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-10 pb-2">
        <div className="flex flex-wrap items-center gap-2">
          {categories.map((category) => (
            <button
              key={category}
              type="button"
              onClick={() => setActiveCategory(category)}
              className={`px-4 py-2 rounded-sm text-[11px] font-bold uppercase tracking-wider transition-all cursor-pointer border ${
                activeCategory === category
                  ? "bg-zinc-950 text-white border-zinc-950"
                  : "bg-white hover:bg-zinc-50 text-zinc-700 border-zinc-200"
              }`}
            >
              {category}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {CAPACITY_TIERS.map((tier) => (
            <button
              key={tier.id}
              type="button"
              onClick={() => setCapacityTier(tier.id)}
              className={`px-3 py-1.5 rounded-sm text-[11px] font-semibold transition-all cursor-pointer border ${
                capacityTier === tier.id
                  ? "bg-zinc-800 text-white border-zinc-800"
                  : "bg-zinc-50 hover:bg-zinc-100 text-zinc-700 border-zinc-200"
              }`}
            >
              {tier.label}
            </button>
          ))}
        </div>
      </div>

      {/* Bed & Perk Filter Chips */}
      <div className="flex flex-wrap items-center gap-2 -mt-6 mb-8">
        {FEATURE_FILTERS.map((feat) => (
          <button
            key={feat.id}
            type="button"
            onClick={() => setFeatureFilter(feat.id)}
            className={`px-3 py-1 rounded-full text-[11px] font-medium transition-all cursor-pointer border ${
              featureFilter === feat.id
                ? "bg-zinc-950 text-white border-zinc-950"
                : "bg-white hover:bg-zinc-50 text-zinc-700 border-zinc-200"
            }`}
          >
            {feat.label}
          </button>
        ))}
      </div>

      {/* Architectural Card Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-6 gap-y-10">
        {filteredRooms.map((room) => {
          const isAlreadySelected = activeSelectedIds.includes(room.id);
          const isAvailable = checkinStr && checkoutStr && availability[room.id] !== undefined
            ? availability[room.id].available
            : true;

          return (
            <div
              key={room.id}
              onClick={() => {
                if (!isAvailable) return;
                viewRoomDetails(room.id);
              }}
              className={`group bg-white border overflow-hidden transition-all duration-300 flex flex-col h-full rounded-sm ${
                isAlreadySelected
                  ? "border-zinc-950 shadow-xs cursor-pointer"
                  : !isAvailable
                  ? "border-zinc-200 opacity-60 grayscale cursor-not-allowed bg-zinc-50/50"
                  : "border-zinc-200/80 hover:border-zinc-400 cursor-pointer"
              }`}
            >
              {/* Media Container Frame */}
              <div className="relative aspect-[4/3] bg-zinc-100 overflow-hidden shrink-0 border-b border-zinc-100">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={room.image}
                  alt={room.name}
                  className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-500 grayscale-[15%] group-hover:grayscale-0"
                />
                {isAlreadySelected && (
                  <span className="absolute top-3 right-3 text-[9px] uppercase font-bold tracking-[0.15em] bg-zinc-950 text-white px-2.5 py-1 rounded-sm shadow-xs flex items-center gap-1.5 animate-in fade-in duration-200">
                    <Check size={10} strokeWidth={3} /> Staged Selection
                  </span>
                )}
                {!isAvailable && (
                  <span className="absolute top-3 right-3 text-[9px] uppercase font-bold tracking-[0.15em] bg-red-600 text-white px-2.5 py-1 rounded-sm shadow-xs animate-in fade-in duration-200">
                    Fully Booked
                  </span>
                )}
              </div>

              {/* Detail Content Metadata Stack */}
              <div className="p-4 flex flex-col justify-between flex-grow">
                <div className="space-y-1.5">
                  <div className="flex justify-between items-start gap-4">
                    <h3 className="font-serif text-base text-zinc-900 tracking-tight leading-tight group-hover:text-zinc-600 transition-colors">
                      {room.name}
                    </h3>
                    <div className="flex items-center gap-1 shrink-0 text-[11px] font-sans font-medium text-zinc-500 bg-zinc-50 border border-zinc-100 px-1.5 py-0.5 rounded-sm">
                      <span>★</span>
                      <span className="font-bold text-zinc-800">{room.rating}</span>
                    </div>
                  </div>

                  {/* Spec Row Details */}
                  <div className="flex items-center gap-3 text-[11px] text-zinc-600 font-sans tracking-wide pt-0.5">
                    <div className="flex items-center gap-1">
                      <BedDouble size={12} className="text-zinc-500" />
                      <span>{room.bed}</span>
                    </div>
                    <span className="text-zinc-300">|</span>
                    <div className="flex items-center gap-1">
                      <Users size={11} className="text-zinc-500" />
                      <span>{room.maxAdults} Adults, {room.maxChildren} Children</span>
                    </div>
                  </div>
                </div>

                {/* Card Ledger Action Footer */}
                <div className="pt-4 mt-5 border-t border-zinc-100 flex items-center justify-between gap-2">
                  <div>
                    <span className="text-[9px] font-bold uppercase tracking-wider text-zinc-600 block mb-0.5">
                      Base Rate / Night
                    </span>
                    <span className="text-sm font-bold text-zinc-950">
                      ₱{room.price.toLocaleString()}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setQuickViewRoomId(room.id);
                      }}
                      className="px-2.5 py-2 text-[10px] font-bold uppercase tracking-wider rounded-sm border border-zinc-200 text-zinc-700 hover:bg-zinc-50 hover:border-zinc-400 transition-colors cursor-pointer"
                    >
                      Quick View
                    </button>
                    <span className={`px-3.5 py-2 text-[10px] font-bold uppercase tracking-[0.15em] transition-all duration-200 rounded-sm flex items-center gap-1.5
                      ${isAlreadySelected 
                        ? "bg-zinc-100 text-zinc-700 border border-zinc-300" 
                        : !isAvailable
                        ? "bg-zinc-200 text-zinc-600 border border-zinc-200 cursor-not-allowed"
                        : "bg-zinc-950 text-white hover:bg-black"
                      }`}
                    >
                      {isAlreadySelected ? "Selected" : !isAvailable ? "Fully Booked" : "Reserve"}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Quick-View Room Modal */}
      {quickViewRoom && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Quick view: ${quickViewRoom.name}`}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setQuickViewRoomId(null)}
        >
          <div
            className="bg-white rounded-sm border border-zinc-200 max-w-3xl w-full max-h-[90vh] overflow-y-auto shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-100">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Previous room"
                  disabled={filteredRooms.length <= 1}
                  onClick={() => {
                    const prevIdx =
                      (quickViewIndex - 1 + filteredRooms.length) %
                      filteredRooms.length;
                    setQuickViewRoomId(filteredRooms[prevIdx].id);
                  }}
                  className="p-1.5 rounded-sm border border-zinc-200 text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft size={14} />
                </button>
                <button
                  type="button"
                  aria-label="Next room"
                  disabled={filteredRooms.length <= 1}
                  onClick={() => {
                    const nextIdx = (quickViewIndex + 1) % filteredRooms.length;
                    setQuickViewRoomId(filteredRooms[nextIdx].id);
                  }}
                  className="p-1.5 rounded-sm border border-zinc-200 text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronRight size={14} />
                </button>
                <span className="text-[11px] font-semibold text-zinc-600 ml-1">
                  {quickViewIndex + 1} of {filteredRooms.length}
                </span>
              </div>
              <button
                type="button"
                aria-label="Close quick view"
                onClick={() => setQuickViewRoomId(null)}
                className="p-1.5 rounded-sm border border-zinc-200 text-zinc-700 hover:bg-zinc-50 cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-6">
              <div className="relative aspect-[4/3] bg-zinc-100 rounded-sm overflow-hidden border border-zinc-200">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={quickViewRoom.image}
                  alt={quickViewRoom.name}
                  className="w-full h-full object-cover"
                />
                {quickViewRoom.badge && (
                  <span className="absolute top-3 left-3 text-[10px] font-bold uppercase tracking-wider bg-zinc-950 text-white px-2.5 py-1 rounded-sm">
                    {quickViewRoom.badge}
                  </span>
                )}
              </div>

              <div className="flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="font-serif text-2xl text-zinc-900 leading-tight">
                      {quickViewRoom.name}
                    </h2>
                    <span className="text-xs font-bold text-zinc-800 bg-zinc-100 px-2 py-1 rounded-sm shrink-0">
                      ★ {quickViewRoom.rating}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-600 mt-3">
                    <span className="inline-flex items-center gap-1">
                      <BedDouble size={13} /> {quickViewRoom.bed}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Users size={13} /> {quickViewRoom.maxAdults ?? 2} Adults,{" "}
                      {quickViewRoom.maxChildren ?? 0} Children
                    </span>
                    {quickViewRoom.sqm && (
                      <span className="inline-flex items-center gap-1">
                        <Maximize2 size={12} /> {quickViewRoom.sqm}
                      </span>
                    )}
                  </div>

                  {quickViewRoom.description && (
                    <p className="text-xs text-zinc-600 leading-relaxed mt-3">
                      {quickViewRoom.description}
                    </p>
                  )}

                  {quickViewRoom.amenities?.length > 0 && (
                    <div className="mt-4">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-600 block mb-2">
                        Included Amenities
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {quickViewRoom.amenities.slice(0, 8).map((item) => (
                          <span
                            key={item}
                            className="text-[11px] bg-zinc-50 border border-zinc-200 text-zinc-700 px-2 py-0.5 rounded-sm"
                          >
                            {item}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="pt-4 border-t border-zinc-100 flex items-center justify-between gap-3">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-600 block">
                      Rate / Night
                    </span>
                    <span className="text-lg font-bold text-zinc-950">
                      ₱{quickViewRoom.price.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const targetId = quickViewRoom.id;
                        setQuickViewRoomId(null);
                        viewRoomDetails(targetId);
                      }}
                      className="px-4 py-2.5 bg-zinc-950 hover:bg-black text-white text-[11px] font-bold uppercase tracking-wider rounded-sm cursor-pointer transition-colors"
                    >
                      View Full Details & Reserve
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Dynamic Native Mobile Spacer Area */}
      <div className="h-28 lg:hidden" />
    </div>
  );
}

export function AllRoomsGrid({ initialRooms }: AllRoomsGridProps) {
  return (
    <Suspense fallback={<div className="max-w-[1300px] mx-auto px-6 py-12"><div className="animate-pulse bg-zinc-100 rounded-sm h-64 w-full"></div></div>}>
      <AllRoomsGridInner initialRooms={initialRooms} />
    </Suspense>
  );
}
