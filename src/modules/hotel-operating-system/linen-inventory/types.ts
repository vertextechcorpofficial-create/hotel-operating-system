export type LinenRole =
  | "Housekeeping Supervisor"
  | "Housekeeper"
  | "Front Desk / Security"
  | "Manager / QA";

export type LostFoundStatus =
  | "Logged / Stored"
  | "Guest Notified"
  | "Claimed"
  | "Shipped"
  | "Disposed";

export type InventoryStatus =
  | "In Stock"
  | "Low Par Alert"
  | "Reorder Requested"
  | "Replenished";

export type InventoryCategory = "Consumables" | "Linens";

export interface LostFoundAuditEntry {
  timestamp: string;
  actor: string;
  role: string;
  action: string;
  detail: string;
}

export interface LostFoundClaimant {
  name: string;
  govId: string;
  officer: string;
  timestamp: string;
}

export interface LostFoundItem {
  id: string;
  description: string;
  foundDate: string;
  locationType: "Room" | "Public Area";
  location: string;
  finderId: string;
  storageBin: string;
  highValue: boolean;
  vaultVerified: boolean;
  photoUrl: string;
  guestId: string | null;
  guestName: string | null;
  status: LostFoundStatus;
  claimant: LostFoundClaimant | null;
  auditLog: LostFoundAuditEntry[];
}

export interface InventoryAuditEntry {
  timestamp: string;
  actor: string;
  change: string;
  note: string;
}

export interface InventoryItem {
  sku: string;
  name: string;
  category: InventoryCategory;
  cleanStock: number;
  soiledStock: number;
  parLevel: number;
  turnoverQty: number;
  status: InventoryStatus;
  auditLog: InventoryAuditEntry[];
}

export interface TurnoverTask {
  id: string;
  room: string;
  guest: string;
  status: "Pending" | "Completed" | "Reopened (QA)";
  deducted: boolean;
}

export interface GuestMatchOption {
  id: string;
  name: string;
  room: string;
  checkoutDate: string;
}

export interface StaffFinderOption {
  id: string;
  name: string;
  dept: string;
  roleTitle: string;
}

export interface LinenInventoryPayload {
  systemDate: string;
  retentionDays: number;
  lostAndFound: LostFoundItem[];
  inventory: InventoryItem[];
  turnoverTasks: TurnoverTask[];
  guests: GuestMatchOption[];
  staffList?: StaffFinderOption[];
}
