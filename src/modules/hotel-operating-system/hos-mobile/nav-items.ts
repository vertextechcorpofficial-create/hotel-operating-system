import {
    BedDouble,
    BookOpenCheck,
    CalendarDays,
    DoorOpen,
    LayoutDashboard,
    type LucideIcon,
    Users,
    Wallet,
    Wrench,
} from "lucide-react";

export type MobileModuleSlug =
    | "front-desk-dashboard"
    | "availability-calendar"
    | "master-guest-list"
    | "room-booking"
    | "room-registration"
    | "room-type"
    | "housekeeping-dispatch"
    | "shift-ledger";

export interface MobileNavItem {
    slug: MobileModuleSlug;
    label: string;
    icon: LucideIcon;
    /** One line shown under the name in the main menu. */
    description: string;
    /** Extra words the menu search matches, so "folio" or "cleaning" finds the right screen. */
    keywords: string[];
}

export const MOBILE_NAV_ITEMS: MobileNavItem[] = [
    {
        slug: "front-desk-dashboard",
        label: "Front Desk Dashboard",
        icon: LayoutDashboard,
        description: "Today's arrivals, departures and walk-ins",
        keywords: ["check-in", "check in", "checkout", "check-out", "arrival", "departure", "walk-in", "folio", "extend", "stay", "today"],
    },
    {
        slug: "availability-calendar",
        label: "Availability Calendar",
        icon: CalendarDays,
        description: "Room status for each day of the week",
        keywords: ["calendar", "availability", "free", "reserved", "blocked", "occupancy", "week", "floor"],
    },
    {
        slug: "room-booking",
        label: "Room Booking",
        icon: BookOpenCheck,
        description: "Create a reservation or walk-in booking",
        keywords: ["book", "booking", "reservation", "walk-in", "payment", "new guest", "qr"],
    },
    {
        slug: "housekeeping-dispatch",
        label: "Housekeeping Dispatch",
        icon: Wrench,
        description: "Cleaning and maintenance tasks",
        keywords: ["cleaning", "clean", "maintenance", "turnover", "task", "housekeeper", "dispatch"],
    },
    {
        slug: "master-guest-list",
        label: "Master Guest List",
        icon: Users,
        description: "Guest profiles and stay history",
        keywords: ["guest", "guests", "profile", "contact", "history", "email", "phone"],
    },
    {
        slug: "room-registration",
        label: "Room Registration",
        icon: DoorOpen,
        description: "Register and edit rooms",
        keywords: ["room", "rooms", "floor", "number", "add", "edit", "delete"],
    },
    {
        slug: "room-type",
        label: "Room Type",
        icon: BedDouble,
        description: "Categories, rates and capacity",
        keywords: ["type", "category", "price", "rate", "capacity", "bed", "suite"],
    },
    {
        slug: "shift-ledger",
        label: "Shift Ledger",
        icon: Wallet,
        description: "Cash drawer, payments and charges",
        keywords: ["cash", "drawer", "payment", "payments", "charges", "revenue", "cashier", "shift", "open shift", "close shift"],
    },
];

export const mobileHref = (slug: MobileModuleSlug) => `/hos/${slug}/mobile`;
export const desktopHref = (slug: MobileModuleSlug) => `/hos/${slug}`;

/** Menu search: every typed word must appear in the name, description or keywords. */
export function searchMobileItems(query: string): MobileNavItem[] {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length === 0) return MOBILE_NAV_ITEMS;
    return MOBILE_NAV_ITEMS.filter((item) => {
        const haystack = [item.label, item.description, ...item.keywords].join(" ").toLowerCase();
        return words.every((w) => haystack.includes(w));
    });
}
