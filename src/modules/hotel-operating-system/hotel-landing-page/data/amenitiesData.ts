import { AmenityData } from "../types/types";

export const amenities: AmenityData[] = [
  {
    id: "infinity-pool",
    title: "The Azure Lagoon Pool & Cabanas",
    subtitle: "Sunset-facing panoramic infinity pool overlooking Manila Bay.",
    category: "leisure",
    tagline: "Bayfront Serenity",
    description:
      "Designed to frame the Manila Bay horizon, our heated saltwater infinity pool offers unhurried relaxation with shaded private cabanas, poolside towel service, and evening sunset lighting.",
    hoursOfOperation: "06:00 AM – 10:00 PM",
    locationDetails: "West Wing Bayfront Deck, Level 4",
    thumbnailImage: "/images/hotel/manila-bay-pool.jpg",
    heroImage: "/images/hotel/manila-bay-pool.jpg",
    highlights: [
      "Heated saltwater infinity edge facing Manila Bay",
      "Private poolside cabanas & sunbed service",
      "Chilled towels & poolside refreshment menu",
    ],
    guidelines: [
      "Proper resort swimwear is required in all pool areas.",
      "Cabana reservations are recommended on weekends and sunset hours.",
    ],
  },
  {
    id: "soma-spa",
    title: "Soma Wellness & Hilot Sanctuary",
    subtitle: "Therapeutic couples suites, traditional Hilot, and restorative recovery.",
    category: "wellness",
    tagline: "Restorative Renewal",
    description:
      "Step away from city traffic into quiet stone-and-timber treatment suites. Certified therapists offer traditional Filipino Hilot, deep tissue recovery, and couples spa sessions.",
    hoursOfOperation: "09:00 AM – 09:00 PM",
    locationDetails: "The Sanctuary Pavilion, Ground Level",
    thumbnailImage: "https://images.unsplash.com/photo-1544161515-4ab6ce6db874?w=800",
    heroImage: "https://images.unsplash.com/photo-1544161515-4ab6ce6db874?w=1600",
    highlights: [
      "Private Hilot couples suite & Serenity massage rooms",
      "Thermal stone therapy & aromatherapy recovery",
      "Certified wellness & physical recovery specialists",
    ],
    guidelines: [
      "Please arrive 15 minutes before your scheduled treatment slot.",
      "4-hour advance notice is required for schedule modifications.",
    ],
  },
  {
    id: "vintages-cellar",
    title: "The Reserve Vault",
    subtitle: "Intimate cellar lounge featuring curated vintages and sommelier pairings.",
    category: "culinary",
    tagline: "Curated Cellar",
    description:
      "An intimate subterranean tasting room housing curated old-world and new-world vintages paired with chef-prepared small plates, hosted by our resident sommelier team.",
    hoursOfOperation: "05:00 PM – 12:00 AM",
    locationDetails: "Sub-level 1, beneath the Grand Lounge",
    thumbnailImage: "https://images.unsplash.com/photo-1510812431401-41d2bd2722f3?w=800",
    heroImage: "https://images.unsplash.com/photo-1510812431401-41d2bd2722f3?w=1600",
    highlights: [
      "Temperature-controlled cellar tasting room",
      "Sommelier-curated flights & private table bookings",
      "Artisanal cheese & small-plate pairings",
    ],
    guidelines: [
      "Smart casual attire is requested inside the lounge.",
      "Private tastings should be reserved at least 24 hours ahead.",
    ],
  },
  {
    id: "gym-tennis",
    title: "Poolside Gym & Tennis Court",
    subtitle: "Open-air championship court and air-conditioned fitness studio.",
    category: "leisure",
    tagline: "Active Stay",
    description:
      "Maintain your training routine with cardio and strength equipment steps from the pool deck, plus a floodlit championship tennis court available for morning and evening sessions.",
    hoursOfOperation: "06:00 AM – 09:00 PM",
    locationDetails: "Recreation Terrace, Level 4",
    thumbnailImage: "/images/hotel/manila-gym-tennis.jpg",
    heroImage: "/images/hotel/manila-gym-tennis.jpg",
    highlights: [
      "Poolside fitness studio with cardio & free weights",
      "Floodlit Championship Tennis Court (rackets on request)",
      "Complimentary chilled water & fresh gym towels",
    ],
    guidelines: [
      "Non-marking athletic footwear is required on the tennis court.",
      "Court slots can be scheduled in 1-hour blocks via Concierge.",
    ],
  },
  {
    id: "vip-ktv",
    title: "VIP KTV Lounge Sapphire",
    subtitle: "Private acoustic entertainment suite for groups and celebrations.",
    category: "leisure",
    tagline: "Private Entertainment",
    description:
      "Host intimate celebrations or unwind with friends in our sound-isolated Sapphire KTV lounge, complete with lounge seating, room-service dining, and curated beverage service.",
    hoursOfOperation: "02:00 PM – 01:00 AM",
    locationDetails: "Mezzanine Entertainment Wing, Level 2",
    thumbnailImage: "/images/hotel/manila-vip-ktv.jpg",
    heroImage: "/images/hotel/manila-vip-ktv.jpg",
    highlights: [
      "Soundproof private lounge for up to 12 guests",
      "Direct 24/7 F&B and bottle service ordering",
      "Hourly & evening group packages available",
    ],
    guidelines: [
      "Advance booking is recommended for Friday–Sunday evenings.",
      "Charges may be billed directly to your active room folio.",
    ],
  },
  {
    id: "naia-concierge",
    title: "NAIA Chauffeur & Valet Services",
    subtitle: "24/7 airport transfers, express valet laundry, and Bayfront concierge.",
    category: "services",
    tagline: "Seamless Arrivals",
    description:
      "From NAIA Terminals 1–4 Skyway pickups in executive sedans and MPVs to same-day express valet laundry and 24/7 room service, our concierge team handles every logistical detail.",
    hoursOfOperation: "24 Hours Daily",
    locationDetails: "Main Lobby Concierge & Porte-Cochère",
    thumbnailImage: "/images/hotel/manila-naia-concierge.jpg",
    heroImage: "/images/hotel/manila-naia-concierge.jpg",
    highlights: [
      "NAIA Terminals 1–4 flight-tracked private transfers",
      "Same-day & express guest valet laundry service",
      "24/7 in-room dining & Front Desk support",
    ],
    guidelines: [
      "Share your flight number at least 12 hours prior for NAIA pickup.",
      "Express laundry pickups before 10:00 AM return the same evening.",
    ],
  },
];