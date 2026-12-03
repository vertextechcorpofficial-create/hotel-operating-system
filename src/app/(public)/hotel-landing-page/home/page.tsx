"use client";

import { DM_Sans } from "next/font/google";
import {
  NavBar,
  HeroBanner,
  HotelOverview,
  BrowseRooms,
  GuestReviews,
  PromoOffers,
  PartnerLogos,
  BottomFeatureGrid,
  CallToAction,
  Footer,
  WhyChooseUs,
  LocationSection,
} from "../../../../modules/hotel-operating-system/hotel-landing-page";

const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

export default function HotelLandingPage() {
  return (
    <div
      className={`${dmSans.className} min-h-screen scroll-smooth overflow-x-hidden`}
    >
      <NavBar />
      <HeroBanner />
      <div className="bg-white">
        <HotelOverview />
        <div className="bg-zinc-50/70 border-y border-zinc-100">
          <BrowseRooms />
        </div>
        <PromoOffers />
        <div className="bg-zinc-50/70 border-y border-zinc-100">
          <WhyChooseUs />
        </div>
        <div className="py-12 md:py-16">
          <BottomFeatureGrid />
        </div>
        <div className="bg-zinc-50/70 border-y border-zinc-100 pb-12">
          <GuestReviews />
        </div>
        <PartnerLogos />
        <div className="bg-zinc-50/70 border-y border-zinc-100">
          <LocationSection />
        </div>
        <div className="py-12">
          <CallToAction />
        </div>
      </div>
      <Footer />
    </div>
  );
}
