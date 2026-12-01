import type {
  PosCategory,
  PosRole,
  ServiceOrderStatus,
} from "../types";

export const SERVICE_CHARGE_RATE = 0.1;

export const POS_CATEGORIES: ("All" | PosCategory)[] = [
  "All",
  "Room Service Meals",
  "Mini-Bar",
  "Amenities & Extra Bed",
  "Spa & Wellness",
  "Laundry & Valet",
  "Airport Transfers",
];

export const ORDER_FLOW: ServiceOrderStatus[] = [
  "Ordered",
  "Preparing",
  "Out for Delivery",
  "Delivered to Room",
];

export function formatPhp(amount: number): string {
  const sign = amount < 0 ? "-" : "";
  return `${sign}₱${Math.abs(amount).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function getManilaDateString(): string {
  const now = new Date();
  const manilaMs = now.getTime() + 8 * 60 * 60 * 1000;
  return new Date(manilaMs).toISOString().split("T")[0];
}

export function getManilaTimestampString(): string {
  const now = new Date();
  const manilaMs = now.getTime() + 8 * 60 * 60 * 1000;
  const iso = new Date(manilaMs).toISOString();
  return `${iso.slice(0, 10)} ${iso.slice(11, 16)}`;
}

export function canSubmitPos(role: PosRole): boolean {
  return role !== "Kitchen / Runner";
}

export function canCancelOrdered(role: PosRole): boolean {
  return (
    role === "Front Desk / F&B" ||
    role === "Manager / Supervisor" ||
    role === "QA Auditor"
  );
}

export function canVoidAfterPrep(role: PosRole): boolean {
  return role === "Manager / Supervisor";
}

export function canManageCatalog(role: PosRole): boolean {
  return role === "Manager / Supervisor" || role === "QA Auditor";
}

export function getNextOrderStep(
  status: ServiceOrderStatus
): ServiceOrderStatus | null {
  const idx = ORDER_FLOW.indexOf(status);
  if (idx === -1 || idx >= ORDER_FLOW.length - 1) return null;
  return ORDER_FLOW[idx + 1];
}

export function getOrderStatusBadgeClasses(status: ServiceOrderStatus): string {
  switch (status) {
    case "Ordered":
      return "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800";
    case "Preparing":
      return "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800";
    case "Out for Delivery":
      return "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800";
    case "Delivered to Room":
      return "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800";
    case "Cancelled":
      return "bg-muted text-muted-foreground border-border";
    case "Voided":
      return "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800";
    default:
      return "bg-muted text-foreground border-border";
  }
}
