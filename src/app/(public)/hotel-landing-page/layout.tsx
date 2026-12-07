import type { ReactNode } from "react";
import { DM_Sans, Playfair_Display } from "next/font/google";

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

export default function HotelLandingLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div
      className={`${dmSans.className} ${playfair.variable} min-h-screen bg-white text-[#1C1A17]`}
    >
      {children}
    </div>
  );
}
