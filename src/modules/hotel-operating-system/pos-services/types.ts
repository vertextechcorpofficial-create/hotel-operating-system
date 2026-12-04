export type PosRole =
  | "Front Desk / F&B"
  | "Kitchen / Runner"
  | "Manager / Supervisor"
  | "QA Auditor";

export type ServiceOrderStatus =
  | "Ordered"
  | "Preparing"
  | "Out for Delivery"
  | "Delivered to Room"
  | "Cancelled"
  | "Voided";

export type PosCategory =
  | "Room Service Meals"
  | "Mini-Bar"
  | "Amenities & Extra Bed"
  | "Spa & Wellness"
  | "Laundry & Valet"
  | "Airport Transfers";

export interface CatalogItem {
  sku: string;
  name: string;
  category: PosCategory;
  price: number;
  tracked: boolean;
  stock: number | null;
  active: boolean;
}

export interface RoomFolioOption {
  room: string;
  guest: string;
  status: "In-House" | "Checked Out" | "No Post / Cash Only";
  folioId: string | null;
  numericReservationId?: number | null;
  canPost: boolean;
  blockReason?: string;
  note: string;
}

export interface OrderLineItem {
  sku: string;
  name: string;
  qty: number;
  unitPrice: number;
}

export interface OrderAuditEntry {
  timestamp: string;
  actor: string;
  action: string;
  detail: string;
}

export interface ServiceOrder {
  id: string;
  createdAt: string;
  settlementType: "room" | "cash";
  paymentMode: string;
  folioId: string | null;
  room: string;
  guestName: string;
  items: OrderLineItem[];
  subtotal: number;
  serviceCharge: number;
  total: number;
  notes: string;
  status: ServiceOrderStatus;
  ledgerRef: string;
  reversalRef: string | null;
  auditLog: OrderAuditEntry[];
}

export interface FolioLedgerEntry {
  id: string;
  folioId: string;
  room: string;
  orderId: string;
  description: string;
  amount: number;
  timestamp: string;
  isReversal: boolean;
}

export interface ShiftLedgerEntry {
  id: string;
  orderId: string;
  guest: string;
  paymentMode: string;
  description: string;
  amount: number;
  timestamp: string;
  isReversal: boolean;
}

export interface ShiftState {
  id: string;
  cashier: string;
  isOpen: boolean;
  openedAt: string;
}

export interface PosServicesPayload {
  businessDate: string;
  shiftState: ShiftState;
  rooms: RoomFolioOption[];
  catalog: CatalogItem[];
  orders: ServiceOrder[];
  folioItems: FolioLedgerEntry[];
  shiftEntries: ShiftLedgerEntry[];
}
