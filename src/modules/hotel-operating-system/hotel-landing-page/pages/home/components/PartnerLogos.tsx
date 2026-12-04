"use client";

import { CarFront, Compass, ShieldCheck, Sparkles, UtensilsCrossed, Waves } from "lucide-react";

export function PartnerLogos() {
  const highlights = [
    { name: "Manila Bay Sunset Deck", icon: <Waves size={20} strokeWidth={1.75} /> },
    { name: "NAIA Chauffeur Concierge", icon: <CarFront size={20} strokeWidth={1.75} /> },
    { name: "Soma Hilot Sanctuary", icon: <Sparkles size={20} strokeWidth={1.75} /> },
    { name: "The Reserve Wine Vault", icon: <UtensilsCrossed size={20} strokeWidth={1.75} /> },
    { name: "Roxas Blvd Heritage Wing", icon: <Compass size={20} strokeWidth={1.75} /> },
    { name: "24/7 Private Guest Desk", icon: <ShieldCheck size={20} strokeWidth={1.75} /> },
  ];

  return (
    <section className="w-full max-w-[1400px] mx-auto py-12 px-4 overflow-hidden relative select-none">
      <style
        dangerouslySetInnerHTML={{
          __html: `
        @keyframes marquee {
          0% { transform: translateX(0%); }
          100% { transform: translateX(-100%); }
        }
        .animate-marquee-loop {
          animation: marquee 28s linear infinite;
        }
      `,
        }}
      />

      <div className="absolute inset-y-0 left-0 w-24 bg-linear-to-r from-white to-transparent z-10 pointer-events-none" />
      <div className="absolute inset-y-0 right-0 w-24 bg-linear-to-l from-white to-transparent z-10 pointer-events-none" />

      <div className="flex w-full overflow-hidden">
        <div className="flex shrink-0 items-center justify-around gap-14 pr-14 animate-marquee-loop min-w-full">
          {highlights.map((item, idx) => (
            <span
              key={`track1-${item.name}-${idx}`}
              className="text-[#1C1A17]/65 text-sm uppercase tracking-[0.18em] flex items-center gap-2.5 font-semibold hover:text-[#1C1A17] transition-colors duration-200 whitespace-nowrap"
            >
              <span className="text-[#C59B27]">{item.icon}</span>
              <span>{item.name}</span>
            </span>
          ))}
        </div>

        <div
          className="flex shrink-0 items-center justify-around gap-14 pr-14 animate-marquee-loop min-w-full"
          aria-hidden="true"
        >
          {highlights.map((item, idx) => (
            <span
              key={`track2-${item.name}-${idx}`}
              className="text-[#1C1A17]/65 text-sm uppercase tracking-[0.18em] flex items-center gap-2.5 font-semibold hover:text-[#1C1A17] transition-colors duration-200 whitespace-nowrap"
            >
              <span className="text-[#C59B27]">{item.icon}</span>
              <span>{item.name}</span>
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
