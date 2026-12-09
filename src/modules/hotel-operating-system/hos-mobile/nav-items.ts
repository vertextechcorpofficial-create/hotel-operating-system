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
    shortLabel: string;
    icon: LucideIcon;
    /** Shown in the bottom bar. The rest live behind "More". */
    primary: boolean;
}

export const MOBILE_NAV_ITEMS: MobileNavItem[] = [
    { slug: "front-desk-dashboard", label: "Front Desk Dashboard", shortLabel: "Front Desk", icon: LayoutDashboard, primary: true },
    { slug: "availability-calendar", label: "Availability Calendar", shortLabel: "Calendar", icon: CalendarDays, primary: true },
    { slug: "room-booking", label: "Room Booking", shortLabel: "Book", icon: BookOpenCheck, primary: true },
    { slug: "housekeeping-dispatch", label: "Housekeeping Dispatch", shortLabel: "Housekeeping", icon: Wrench, primary: true },
    { slug: "master-guest-list", label: "Master Guest List", shortLabel: "Guests", icon: Users, primary: false },
    { slug: "room-registration", label: "Room Registration", shortLabel: "Rooms", icon: DoorOpen, primary: false },
    { slug: "room-type", label: "Room Type", shortLabel: "Room Types", icon: BedDouble, primary: false },
    { slug: "shift-ledger", label: "Shift Ledger", shortLabel: "Shift", icon: Wallet, primary: false },
];

export const mobileHref = (slug: MobileModuleSlug) => `/hos/${slug}/mobile`;
export const desktopHref = (slug: MobileModuleSlug) => `/hos/${slug}`;
