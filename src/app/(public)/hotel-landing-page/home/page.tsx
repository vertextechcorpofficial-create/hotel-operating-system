"use client";

import { DM_Sans, Playfair_Display } from "next/font/google";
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
  variable: "--font-sans",
});

const playfair = Playfair_Display({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-serif",
});

export default function HotelLandingPage() {
  return (
    <div
      className={`${dmSans.className} ${playfair.variable} min-h-screen scroll-smooth overflow-x-hidden bg-white text-[#1C1A17]`}
    >
      <NavBar />
      <HeroBanner />
      <div className="bg-white">
        <HotelOverview />
        <div className="bg-[#FAF8F5] border-y border-[#D4AF37]/20">
          <BrowseRooms />
        </div>
        <PromoOffers />
        <div className="bg-[#FAF8F5] border-y border-[#D4AF37]/20">
          <WhyChooseUs />
        </div>
        <div className="py-12 md:py-16">
          <BottomFeatureGrid />
        </div>
        <div className="bg-[#FAF8F5] border-y border-[#D4AF37]/20 pb-12">
          <GuestReviews />
        </div>
        <PartnerLogos />
        <div className="bg-[#FAF8F5] border-y border-[#D4AF37]/20">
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
