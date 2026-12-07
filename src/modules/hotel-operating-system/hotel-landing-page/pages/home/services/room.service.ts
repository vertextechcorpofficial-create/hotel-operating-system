import { readItems } from "@directus/sdk";
import { RoomData, RoomType } from "../types/room.types";
import { directus } from "../../booking/lib/directus";

interface DirectusRoomType {
  id: number;
  name: string;
  description?: string;
  type?: string;
  main_image_url?: string;
  bed?: string;
  sqm?: string;
  max_adults?: number;
  max_children?: number;
  rating?: string;
  review_count?: number;
  amenities?: string[];
  price: string;
  original_price: string;
  badge?: string;
  availability?: string;
}

interface RoomFallback {
  sqm: string;
  image?: string;
  description: string;
  amenities: string[];
}

const ROOM_FALLBACKS_BY_NAME: Record<string, RoomFallback> = {
  ordinary: {
    sqm: "28 sqm",
    image: "/images/hotel/manila-ordinary-room.jpg",
    description:
      "Thoughtfully appointed Manila Bayfront guest room featuring crisp percale linens, blackout drapery, a dedicated work desk, and serene city-facing comfort ideal for solo travelers and couples.",
    amenities: [
      "High-Speed Wi-Fi",
      "Azure Lagoon Pool Access",
      "Poolside Gym & Tennis Court",
      "24/7 Room Service",
      "Guest Valet Laundry",
    ],
  },
  deluxe: {
    sqm: "48 sqm",
    image: "/images/hotel/manila-suite-interior.jpg",
    description:
      "Spacious family-ready accommodation along Manila Bay with one king and two queen beds, warm timber accents, dual vanity bath, and curated lounge seating for up to four guests.",
    amenities: [
      "High-Speed Wi-Fi",
      "Azure Lagoon Pool Access",
      "Soma Wellness & Hilot Spa Access",
      "Poolside Gym & Tennis Court",
      "24/7 Room Service",
      "Guest Valet Laundry",
    ],
  },
  noble: {
    sqm: "54 sqm",
    image: "/images/hotel/manila-noble-suite.jpg",
    description:
      "Elevated corner suite designed for families and executive groups, pairing dual queen beds with generous living space, sunset-facing windows, and priority concierge access.",
    amenities: [
      "High-Speed Wi-Fi",
      "Azure Lagoon Pool Access",
      "Soma Wellness & Hilot Spa Access",
      "The Reserve Vault Priority",
      "NAIA Concierge & Transfers",
      "24/7 Room Service",
      "Guest Valet Laundry",
    ],
  },
  "private pool villa": {
    sqm: "110 sqm",
    image: "/images/hotel/manila-pool-villa.jpg",
    description:
      "Expansive Manila Bayfront Private Pool Villa featuring a California King bedroom, warm timber-and-travertine interiors, and direct access to your own sunset plunge pool deck.",
    amenities: [
      "Private Infinity Plunge Pool",
      "High-Speed Wi-Fi",
      "Azure Lagoon Pool & Cabana Access",
      "Soma Wellness & Hilot Spa Access",
      "NAIA Concierge & Transfers",
      "24/7 Room Service",
    ],
  },
  royal: {
    sqm: "96 sqm",
    image: "/images/hotel/manila-royal-suite.jpg",
    description:
      "Flagship multi-bedroom Manila Bayfront residence with two king and two queen beds, private dining and lounge salon, panoramic sunset terrace access, and dedicated NAIA chauffeur & wellness coordination.",
    amenities: [
      "High-Speed Wi-Fi",
      "Azure Lagoon Pool & Cabana Access",
      "Soma Wellness & Hilot Spa Access",
      "The Reserve Vault Priority",
      "VIP KTV Lounge Access",
      "NAIA Concierge & Transfers",
      "24/7 Room Service",
      "Guest Valet Laundry",
    ],
  },
};

const DEFAULT_ROOM_FALLBACK: RoomFallback = {
  sqm: "36 sqm",
  image: "/images/hotel/manila-noble-suite.jpg",
  description:
    "Refined Manila Bayfront accommodation featuring plush bedding, contemporary Filipino timber accents, high-speed Wi-Fi, and 24/7 concierge support.",
  amenities: [
    "High-Speed Wi-Fi",
    "Azure Lagoon Pool Access",
    "Poolside Gym & Tennis Court",
    "24/7 Room Service",
    "NAIA Concierge & Transfers",
  ],
};

export const getRoomsService = async (): Promise<RoomData[]> => {
  try {
    const data = await directus.request<DirectusRoomType[]>(readItems("room_types_hos"));

    return data.map((r: DirectusRoomType): RoomData => {
      const key = r.name.trim().toLowerCase();
      const fallback = ROOM_FALLBACKS_BY_NAME[key] ?? DEFAULT_ROOM_FALLBACK;
      const hasAmenities = Array.isArray(r.amenities) && r.amenities.length > 0;
      const directusImage = r.main_image_url
        ? `${process.env.NEXT_PUBLIC_API_BASE_URL}/assets/${r.main_image_url}`
        : "";

      return {
        id: r.id,
        name: r.name,
        description: r.description?.trim() || fallback.description,
        type: (r.type?.toLowerCase() ?? "deluxe") as RoomType,
        image: fallback.image || directusImage,
        bed: r.bed || "N/A",
        sqm: r.sqm?.trim() || fallback.sqm,
        maxAdults: r.max_adults || 2,
        maxChildren: r.max_children || 0,
        rating: parseFloat(r.rating ?? "0") || 5.0,
        reviews: r.review_count || 0,
        amenities: hasAmenities ? r.amenities! : fallback.amenities,
        price: parseFloat(r.price),
        originalPrice: parseFloat(r.original_price),
        badge: r.badge || "N/A",
        availability: r.availability || "N/A",
      };
    });
  } catch (error) {
    console.error("Service Fetch Error:", error);
    return [];
  }
};

export async function getRoomByIdService(id: number): Promise<RoomData | null> {
  const rooms = await getRoomsService();
  return rooms.find((r) => r.id === id) || null;
}