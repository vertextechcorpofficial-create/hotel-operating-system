import type { Metadata } from "next";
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

export const metadata: Metadata = {
  title: {
    default: "Manila Bayfront Hotel & Resort | Coastal Luxury Stays",
    template: "%s | Manila Bayfront Hotel & Resort",
  },
  description:
    "Coastal luxury suites, private pool villas, Hilot wellness, and seamless NAIA airport transfers overlooking Manila Bay.",
  icons: {
    icon: "/images/hotel/manila-bayfront-emblem.png",
    apple: "/images/hotel/manila-bayfront-emblem.png",
  },
  openGraph: {
    title: "Manila Bayfront Hotel & Resort",
    description:
      "Reserve coastal luxury suites, private pool villas, and curated bayfront experiences in Manila.",
    type: "website",
    images: ["/images/hotel/manila-bayfront-logo.jpg"],
  },
};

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
