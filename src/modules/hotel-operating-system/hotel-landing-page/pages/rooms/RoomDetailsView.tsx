"use client";

import { Suspense, useMemo, useState, useEffect } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { parseAdultsParam, parseChildrenParam } from "../../lib/url-params";
import {
  Star,
  BedDouble,
  Calendar,
  Users,
  ArrowLeft,
  CheckCircle2,
  ShieldCheck,
  Plus,
  AlertTriangle,
} from "lucide-react";
import Link from "next/link";
import { RoomData } from "../home/types/room.types";
import { getRoomTypesAvailability } from "../booking/services/booking.service";

interface RoomDetailsViewProps {
  room: RoomData;
  otherRooms?: RoomData[];
}

function RoomDetailsViewInner({ room, otherRooms = [] }: RoomDetailsViewProps) {
  const searchParams = useSearchParams();
  const router = useRouter();

  const existingRoomIdsRaw =
    searchParams.get("roomIds") || searchParams.get("roomId") || "";
  const checkinStr = searchParams.get("checkin") || "";
  const checkoutStr = searchParams.get("checkout") || "";
  const adultsCount = parseAdultsParam(searchParams.get("adults"), 2, 20);
  const childrenCount = parseChildrenParam(searchParams.get("children"), 0, 20);
  const guestCount = adultsCount + childrenCount;

  const activeSelectedIds = useMemo(() => {
    if (!existingRoomIdsRaw) return [];
    return existingRoomIdsRaw
      .split(",")
      .map((id) => Number(id.trim()))
      .filter(Boolean);
  }, [existingRoomIdsRaw]);

  const isAlreadySelected = activeSelectedIds.includes(room.id);

  const [isAvailable, setIsAvailable] = useState(true);

  useEffect(() => {
    if (!checkinStr || !checkoutStr) {
      Promise.resolve().then(() => {
        setIsAvailable((prev) => !prev ? true : prev);
      });
      return;
    }

    let active = true;
    getRoomTypesAvailability(checkinStr, checkoutStr)
      .then((data) => {
        if (active) {
          const typeAvail = data[room.id];
          if (typeAvail) {
            setIsAvailable(typeAvail.available);
          } else {
            setIsAvailable(false);
          }
        }
      })
      .catch((err) => {
        console.error("Failed to check details room type availability:", err);
      });

    return () => {
      active = false;
    };
  }, [checkinStr, checkoutStr, room.id]);

  const handleSelectionAction = () => {
    const updatedIds = new Set([...activeSelectedIds, room.id]);
    const finalQueryString = Array.from(updatedIds).join(",");
    
    if (!checkinStr || !checkoutStr) {
      router.push(
        `/hotel-landing-page/availability?roomIds=${finalQueryString}&adults=${adultsCount}&children=${childrenCount}`
      );
      return;
    }

    router.push(
      `/hotel-landing-page/booking?roomIds=${finalQueryString}&checkin=${checkinStr}&checkout=${checkoutStr}&adults=${adultsCount}&children=${childrenCount}`,
    );
  };

  return (
    <div className="max-w-[1300px] mx-auto px-6 font-sans">
      <Link
        href={`/hotel-landing-page/rooms?roomIds=${existingRoomIdsRaw}&checkin=${checkinStr}&checkout=${checkoutStr}&adults=${adultsCount}&children=${childrenCount}`}
        className="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-zinc-400 hover:text-zinc-900 transition-colors mb-8 group"
      >
        <ArrowLeft
          size={12}
          strokeWidth={2.5}
          className="group-hover:-translate-x-0.5 transition-transform"
        />
        Back to All Spaces
      </Link>

      {/* Multi-Photo Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-12 rounded-2xl overflow-hidden border border-[#D4AF37]/20">
        <div className="md:col-span-2 aspect-[16/10] bg-zinc-100">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={room.image}
            alt={room.name}
            className="w-full h-full object-cover"
          />
        </div>
        <div className="hidden md:flex flex-col gap-4">
          <div className="h-1/2 bg-zinc-100">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/hotel/manila-marble-bath.jpg"
              alt={`${room.name} travertine marble bathroom`}
              className="w-full h-full object-cover"
            />
          </div>
          <div className="h-1/2 bg-zinc-100">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/hotel/manila-bay-balcony.jpg"
              alt={`${room.name} Manila Bay balcony view`}
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </div>

      {/* Grid Content Blocks */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-10 items-start">
        {/* Left Info Column */}
        <div className="lg:col-span-2 space-y-8">
          <div>
            <div className="flex items-center gap-2 mb-4">
              <span className="text-[9px] uppercase tracking-widest font-bold px-2.5 py-1 bg-zinc-950 text-white rounded-none">
                {room.badge}
              </span>
              {checkinStr && checkoutStr ? (
                <span className={`text-[9px] uppercase tracking-widest font-bold px-2 py-1 border rounded-none ${
                  !isAvailable 
                    ? "bg-red-50 text-red-600 border-red-200" 
                    : "bg-emerald-50 text-emerald-700 border-emerald-200"
                }`}>
                  {!isAvailable ? "Fully Booked for Dates" : "Available for Dates"}
                </span>
              ) : (
                <span className="text-[9px] uppercase tracking-widest font-bold px-2 py-1 bg-zinc-50 text-zinc-500 border border-zinc-200">
                  {room.availability}
                </span>
              )}
            </div>
            <h1 className="text-3xl md:text-5xl font-serif font-normal tracking-tight text-zinc-900">
              {room.name}
            </h1>
          </div>

          {/* Stats Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-[#FAF8F5] p-5 border border-[#D4AF37]/25 rounded-2xl">
            <div className="flex flex-col gap-1">
              <span className="text-[9px] uppercase tracking-widest font-bold text-zinc-600">
                Configuration
              </span>
              <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-800 uppercase tracking-wide">
                <BedDouble size={14} className="text-zinc-500" />
                <span>{room.bed}</span>
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-[9px] uppercase tracking-widest font-bold text-zinc-600">
                Max Capacity
              </span>
              <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-800 uppercase tracking-wide">
                <Users size={14} className="text-zinc-500" />
                <span>{room.maxAdults} Adults, {room.maxChildren} Children</span>
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-[9px] uppercase tracking-widest font-bold text-zinc-600">
                Rating Index
              </span>
              <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-800 uppercase tracking-wide">
                <Star size={13} className="text-amber-500 fill-amber-500" />
                <span>
                  {room.rating} ({room.reviews})
                </span>
              </div>
            </div>
          </div>

          {/* Text Summary Block */}
          <div className="space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-[0.15em] text-zinc-900">
              About the Stay
            </h2>
            <p className="text-zinc-600 font-light leading-relaxed text-[13px] tracking-wide">
              {room.description}
            </p>
          </div>

          {/* Amenities Grid */}
          <div className="space-y-4">
            <h2 className="text-xs font-bold uppercase tracking-[0.15em] text-zinc-900">
              Included Premium Amenities
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {room.amenities.map((item) => (
                <div
                  key={item}
                  className="flex items-center gap-2.5 bg-[#FAF8F5] p-3 border border-[#D4AF37]/20 rounded-xl text-xs text-[#1C1A17]"
                >
                  <CheckCircle2
                    size={13}
                    strokeWidth={2.5}
                    className="text-[#C59B27] shrink-0"
                  />
                  <span className="font-medium tracking-wide">{item}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Sticky Reservation Column */}
        <div className="lg:sticky lg:top-28 bg-white border border-[#D4AF37]/25 rounded-2xl p-6 space-y-6 shadow-xs">
          <div className="flex justify-between items-baseline">
            <span className="text-[10px] font-bold text-[#B8891E] uppercase tracking-[0.2em]">
              Rate per Night
            </span>
            <div className="flex items-baseline gap-1">
              <span className="font-serif text-3xl font-normal text-[#1C1A17]">
                ₱{room.price.toLocaleString()}
              </span>
              <span className="text-[10px] text-zinc-600 uppercase tracking-wider font-bold">
                / night
              </span>
            </div>
          </div>
          <p className="text-[11px] text-zinc-600 -mt-3">
            Includes Wi-Fi, pool access, taxes &amp; 24/7 concierge
          </p>

          <div className="space-y-3.5">
            <div className="relative group/date overflow-hidden rounded-none border border-zinc-200 transition-colors">
              <div className="divide-y divide-zinc-200">
                <div className="grid grid-cols-2 divide-x divide-zinc-200">
                  <div className="p-3 bg-zinc-50/50">
                    <label className="block text-[9px] uppercase font-bold text-zinc-400 mb-1 flex items-center gap-1 tracking-widest">
                      <Calendar size={10} /> Arrival
                    </label>
                    <input
                      type="text"
                      readOnly
                      value={checkinStr}
                      className="bg-transparent text-zinc-800 text-xs font-bold tracking-wide focus:outline-none w-full select-none"
                    />
                  </div>
                  <div className="p-3 bg-zinc-50/50">
                    <label className="block text-[9px] uppercase font-bold text-zinc-400 mb-1 flex items-center gap-1 tracking-widest">
                      <Calendar size={10} /> Departure
                    </label>
                    <input
                      type="text"
                      readOnly
                      value={checkoutStr}
                      className="bg-transparent text-zinc-800 text-xs font-bold tracking-wide focus:outline-none w-full select-none"
                    />
                  </div>
                </div>
                <div className="p-3 bg-zinc-50/50">
                  <label className="block text-[9px] uppercase font-bold text-zinc-400 mb-1 flex items-center gap-1 tracking-widest">
                    <Users size={10} /> Occupants
                  </label>
                  <select
                    disabled
                    className="bg-transparent text-zinc-700 text-xs font-medium tracking-wide focus:outline-none w-full cursor-not-allowed"
                  >
                    <option>{guestCount} Guests Registered</option>
                  </select>
                </div>
              </div>

              {/* Edit Dates Overlay */}
              <Link
                href={`/hotel-landing-page/availability?${searchParams.toString()}`}
                className="absolute inset-0 flex items-center justify-center bg-zinc-950/5 opacity-0 group-hover/date:opacity-100 transition-opacity duration-200 backdrop-blur-[1px] cursor-pointer w-full text-center"
              >
                <span className="bg-white text-zinc-900 font-bold uppercase tracking-wider px-4 py-2 rounded-none shadow-sm text-[9px] flex items-center gap-1.5 border border-zinc-200">
                  <Calendar size={12} className="text-zinc-500" />
                  Change Dates
                </span>
              </Link>
            </div>

            {/* Smart Submission Dispatcher Actions */}
            {isAlreadySelected ? (
              <div className="space-y-3">
                <div className="p-3 bg-zinc-50 border border-zinc-200 text-zinc-600 rounded-none flex items-start gap-2 text-xs font-light leading-tight tracking-wide">
                  <AlertTriangle
                    size={14}
                    className="text-zinc-500 shrink-0 mt-0.5"
                  />
                  <span>
                    This suite is an active selection in your bundle. Duplicate
                    entries are disabled.
                  </span>
                </div>
                <Link
                  href={`/hotel-landing-page/booking?roomIds=${existingRoomIdsRaw}&checkin=${checkinStr}&checkout=${checkoutStr}&adults=${adultsCount}&children=${childrenCount}`}
                  className="w-full py-3.5 bg-[#1C1A17] hover:bg-[#C59B27] text-white rounded-xl text-[11px] font-bold text-center block uppercase tracking-[0.16em] border border-[#D4AF37]/40 transition-colors"
                >
                  Return to Booking Form
                </Link>
              </div>
            ) : (
              <button
                onClick={handleSelectionAction}
                disabled={!isAvailable}
                className={`w-full py-3.5 rounded-xl text-[11px] font-bold uppercase tracking-[0.16em] border transition-colors text-center flex items-center justify-center gap-2
                  ${!isAvailable
                    ? "bg-zinc-200 text-zinc-400 border-zinc-200 cursor-not-allowed"
                    : "bg-[#1C1A17] hover:bg-[#C59B27] text-white border-[#D4AF37]/40 cursor-pointer"
                  }`}
              >
                {!isAvailable ? (
                  "Fully Booked"
                ) : activeSelectedIds.length > 0 ? (
                  <>
                    <Plus size={12} strokeWidth={2.5} /> Add to Booking
                  </>
                ) : (
                  <>Reserve</>
                )}
              </button>
            )}
          </div>

          <div className="pt-4 border-t border-zinc-100 flex items-center justify-center gap-2 text-[10px] font-bold uppercase tracking-wider text-zinc-600">
            <ShieldCheck size={13} className="text-zinc-600" />
            <span>Best Rate Guaranteed</span>
          </div>
        </div>

        {otherRooms.length > 0 && (
          <div className="mt-4 bg-white border border-zinc-200 rounded-sm p-5">
            <h2 className="text-[11px] font-bold uppercase tracking-[0.15em] text-zinc-700 mb-3">
              Compare Other Rooms
            </h2>
            <div className="divide-y divide-zinc-100">
              {otherRooms.slice(0, 5).map((alt) => {
                const qs = searchParams.toString();
                const href = qs
                  ? `/hotel-landing-page/rooms/${alt.id}?${qs}`
                  : `/hotel-landing-page/rooms/${alt.id}`;
                return (
                  <Link
                    key={alt.id}
                    href={href}
                    className="py-2.5 flex items-center justify-between gap-3 group hover:bg-zinc-50 px-1.5 -mx-1.5 rounded-xs transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-zinc-900 truncate group-hover:underline">
                        {alt.name}
                      </p>
                      <p className="text-[11px] text-zinc-600 truncate">
                        {alt.maxAdults ?? 2} Adults, {alt.maxChildren ?? 0} Children
                      </p>
                    </div>
                    <span className="text-xs font-bold text-zinc-900 shrink-0">
                      ₱{alt.price.toLocaleString()}
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function RoomDetailsView({ room, otherRooms = [] }: RoomDetailsViewProps) {
  return (
    <Suspense fallback={<div className="max-w-[1300px] mx-auto px-6 py-12"><div className="animate-pulse bg-zinc-100 rounded-sm h-[400px] w-full"></div></div>}>
      <RoomDetailsViewInner room={room} otherRooms={otherRooms} />
    </Suspense>
  );
}
