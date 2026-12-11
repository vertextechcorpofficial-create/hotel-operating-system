import type {
  InventoryItem,
  InventoryStatus,
  LinenRole,
  LostFoundStatus,
} from "../types";

export const RETENTION_DAYS = 90;

export const STANDARD_STORAGE_BINS = [
  "Bin B-12 (HK Storage)",
  "Bin B-14 (Lobby Lost & Found)",
  "Bin L-02 (Linen Closet 2F)",
  "Bin L-03 (Linen Closet 3F)",
  "Bin F-01 (Front Desk Drawer)",
] as const;

export const DESIGNATED_SECURE_VAULTS = [
  "Secure Vault V-01 (Front Desk Safe)",
  "Secure Vault V-02 (Security Office)",
  "Secure Vault V-03 (Executive Vault)",
] as const;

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

export function daysBetween(startDate: string, endDate: string): number {
  const d1 = new Date(`${startDate}T00:00:00Z`).getTime();
  const d2 = new Date(`${endDate}T00:00:00Z`).getTime();
  if (Number.isNaN(d1) || Number.isNaN(d2)) return 0;
  return Math.max(0, Math.floor((d2 - d1) / (1000 * 60 * 60 * 24)));
}

export function addDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return dateStr;
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().split("T")[0];
}

export function getRetention(
  foundDate: string,
  referenceDate: string = getManilaDateString()
) {
  const daysHeld = daysBetween(foundDate, referenceDate);
  const eligibleDate = addDays(foundDate, RETENTION_DAYS);
  return {
    daysHeld,
    eligibleDate,
    isOverdue: daysHeld >= RETENTION_DAYS,
  };
}

export function canVerifyVault(role: LinenRole): boolean {
  return role === "Housekeeping Supervisor" || role === "Manager / QA";
}

export function canClaimItem(role: LinenRole): boolean {
  return (
    role === "Front Desk / Security" ||
    role === "Housekeeping Supervisor" ||
    role === "Manager / QA"
  );
}

export function canAuditStock(role: LinenRole): boolean {
  return role === "Housekeeping Supervisor" || role === "Manager / QA";
}

export function canDispose(role: LinenRole): boolean {
  return role === "Housekeeping Supervisor" || role === "Manager / QA";
}

export function isManagerQA(role: LinenRole): boolean {
  return role === "Manager / QA";
}

export function recomputeInvStatus(item: InventoryItem): InventoryStatus {
  if (item.status === "Reorder Requested" && item.cleanStock < item.parLevel) {
    return "Reorder Requested";
  }
  if (item.cleanStock < item.parLevel) {
    return "Low Par Alert";
  }
  if (item.status === "Replenished") {
    return "Replenished";
  }
  return "In Stock";
}

export function getStatusBadgeClasses(
  status: LostFoundStatus | InventoryStatus
): string {
  switch (status) {
    case "Logged / Stored":
      return "bg-muted text-foreground border-border";
    case "Guest Notified":
    case "Reorder Requested":
      return "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800";
    case "Claimed":
    case "Shipped":
    case "In Stock":
    case "Replenished":
      return "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800";
    case "Disposed":
      return "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800";
    case "Low Par Alert":
      return "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800";
    default:
      return "bg-muted text-foreground border-border";
  }
}

export const ALLOWED_PHOTO_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
