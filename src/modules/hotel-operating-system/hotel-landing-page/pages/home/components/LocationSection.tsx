"use client";

import { useState } from "react";
import Link from "next/link";
import { MapPin, Plane, Car, Navigation, ArrowRight } from "lucide-react";

type LocationTab = "airports" | "nearby";

interface LocationPoint {
  id: string;
  name: string;
  distance: string;
  detail: string;
  lat: number;
  lng: number;
  zoomDelta?: number;
}

const HOTEL_ORIGIN: LocationPoint = {
  id: "hotel-origin",
  name: "Bayfront District, Pasay City, Metro Manila",
  distance: "Property Pin",
  detail: "15–35 min from NAIA Terminals 1–4 (via Skyway)",
  lat: 14.535,
  lng: 120.9802,
  zoomDelta: 0.012,
};

const AIRPORT_ITEMS: LocationPoint[] = [
  {
    id: "naia",
    name: "Ninoy Aquino International Airport (NAIA T1–T4)",
    distance: "6.2 km • 15–35 min (Skyway)",
    detail: "Direct Skyway & Airport Expressway access (traffic dependent)",
    lat: 14.5086,
    lng: 121.0198,
    zoomDelta: 0.015,
  },
  {
    id: "shuttle",
    name: "Private Hotel Airport Transfer",
    distance: "24/7 Concierge Dispatch",
    detail: "Sedan & executive van pickups from ₱1,500 (NAIA Terminal 3 staging)",
    lat: 14.5176,
    lng: 121.0195,
    zoomDelta: 0.012,
  },
  {
    id: "clark",
    name: "Clark International Airport (CRK)",
    distance: "105 km • ~2 hrs via NLEX/Skyway",
    detail: "Pre-arranged chauffeur charter available",
    lat: 15.186,
    lng: 120.56,
    zoomDelta: 0.03,
  },
];

const NEARBY_ITEMS: LocationPoint[] = [
  {
    id: "moa",
    name: "SM Mall of Asia & SMX Convention Center",
    distance: "0.6 km • 3 min",
    detail: "Shopping, waterfront dining & events",
    lat: 14.5351,
    lng: 120.9822,
    zoomDelta: 0.008,
  },
  {
    id: "makati",
    name: "Makati Central Business District",
    distance: "6.5 km • 15–25 min",
    detail: "Ayala Center, Greenbelt & corporate offices",
    lat: 14.5515,
    lng: 121.0244,
    zoomDelta: 0.012,
  },
  {
    id: "intramuros",
    name: "Intramuros Historic Walled City",
    distance: "7.8 km • 18–30 min",
    detail: "Heritage tours & Manila cultural landmarks",
    lat: 14.5896,
    lng: 120.9747,
    zoomDelta: 0.012,
  },
  {
    id: "bgc",
    name: "Bonifacio Global City (BGC)",
    distance: "9.2 km • 20–35 min",
    detail: "High Street, museums & lifestyle hub",
    lat: 14.5508,
    lng: 121.0507,
    zoomDelta: 0.012,
  },
];

function buildOsmEmbedUrl(point: LocationPoint): string {
  const d = point.zoomDelta ?? 0.012;
  const bbox = `${(point.lng - d).toFixed(4)},${(point.lat - d).toFixed(4)},${(
    point.lng + d
  ).toFixed(4)},${(point.lat + d).toFixed(4)}`;
  return `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(
    bbox
  )}&layer=mapnik&marker=${point.lat.toFixed(5)},${point.lng.toFixed(5)}`;
}

export function LocationSection() {
  const [activeTab, setActiveTab] = useState<LocationTab>("airports");
  const [selectedPoint, setSelectedPoint] = useState<LocationPoint>(HOTEL_ORIGIN);
  const rows = activeTab === "airports" ? AIRPORT_ITEMS : NEARBY_ITEMS;

  return (
    <section className="w-full max-w-[1400px] mx-auto py-16 md:py-24 px-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
        <div className="lg:col-span-6 space-y-6">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#B8891E] block mb-2">
              Location &amp; Airport Access
            </span>
            <h2 className="font-serif text-3xl md:text-4xl font-normal tracking-tight text-[#1C1A17] leading-[1.15]">
              Minutes from{" "}
              <span className="italic font-normal text-[#1C1A17]/75">
                NAIA &amp; Manila Bay
              </span>
            </h2>
            <p className="text-sm text-[#1C1A17]/65 leading-relaxed mt-3 max-w-xl">
              Positioned along the Manila Bayfront corridor in Pasay City with fast Skyway access to Makati, BGC, and all four NAIA terminals. Click any destination below to pin it on the map.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-xl border border-[#D4AF37]/25 bg-white p-1">
              <button
                type="button"
                onClick={() => setActiveTab("airports")}
                className={`px-4 py-2 text-xs font-semibold rounded-xs transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                  activeTab === "airports"
                    ? "bg-zinc-950 text-white"
                    : "text-zinc-700 hover:text-zinc-950"
                }`}
              >
                <Plane size={13} />
                Airports &amp; Transfers
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("nearby")}
                className={`px-4 py-2 text-xs font-semibold rounded-xs transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                  activeTab === "nearby"
                    ? "bg-zinc-950 text-white"
                    : "text-zinc-700 hover:text-zinc-950"
                }`}
              >
                <MapPin size={13} />
                What&apos;s Nearby
              </button>
            </div>

            {selectedPoint.id !== HOTEL_ORIGIN.id && (
              <button
                type="button"
                onClick={() => setSelectedPoint(HOTEL_ORIGIN)}
                className="text-xs font-semibold text-zinc-700 hover:text-zinc-950 underline cursor-pointer"
              >
                Reset to Hotel Pin
              </button>
            )}
          </div>

          <div className="divide-y divide-zinc-200 border-y border-zinc-200">
            {rows.map((item) => {
              const isSelected = selectedPoint.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedPoint(item)}
                  aria-pressed={isSelected}
                  className={`w-full text-left py-4 px-3 -mx-3 rounded-sm flex items-start justify-between gap-4 transition-colors cursor-pointer ${
                    isSelected
                      ? "bg-zinc-100/90 ring-1 ring-inset ring-zinc-300"
                      : "hover:bg-zinc-50"
                  }`}
                >
                  <div>
                    <p className="text-sm font-semibold text-zinc-900 inline-flex items-center gap-1.5">
                      <MapPin
                        size={13}
                        className={isSelected ? "text-zinc-950" : "text-zinc-500"}
                      />
                      {item.name}
                    </p>
                    <p className="text-xs text-zinc-600 mt-0.5 pl-5">{item.detail}</p>
                  </div>
                  <span
                    className={`text-xs font-bold px-2.5 py-1 rounded-sm shrink-0 ${
                      isSelected
                        ? "bg-zinc-950 text-white"
                        : "bg-zinc-100 text-zinc-800"
                    }`}
                  >
                    {item.distance}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              href="/hotel-landing-page/amenities"
              className="inline-flex items-center gap-2 bg-zinc-950 hover:bg-black text-white text-xs font-bold uppercase tracking-wider px-5 py-3 rounded-sm transition-colors"
            >
              <Car size={14} />
              Explore Transport &amp; Amenities
              <ArrowRight size={13} />
            </Link>
            <a
              href={`https://maps.google.com/?q=${selectedPoint.lat},${selectedPoint.lng}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-700 hover:text-zinc-950 px-3 py-2 border border-zinc-200 rounded-sm"
            >
              <Navigation size={13} />
              Open in Maps
            </a>
          </div>
        </div>

        <div className="lg:col-span-6">
          <div className="border border-zinc-200 rounded-xl overflow-hidden bg-zinc-100 shadow-xs">
            <iframe
              key={selectedPoint.id}
              title={`Map pin: ${selectedPoint.name}`}
              src={buildOsmEmbedUrl(selectedPoint)}
              className="w-full h-[360px] md:h-[420px] border-0"
              loading="lazy"
            />
            <div className="bg-white px-5 py-3.5 border-t border-zinc-200 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-700">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <MapPin size={13} className="text-zinc-900 shrink-0" />
                {selectedPoint.name}
              </span>
              <span className="text-[11px] font-semibold text-zinc-600">
                {selectedPoint.lat.toFixed(4)}, {selectedPoint.lng.toFixed(4)} •{" "}
                {selectedPoint.distance}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
