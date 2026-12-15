export type LowParStatus = "uncovered" | "covered" | "replenished";

export interface LowParAlert {
  id: number;
  code: string;
  itemName: string;
  sku: string;
  sourceModule: string;
  department: string;
  currentUnits: number;
  parLevel: number;
  suggestedCases: number;
  conversionFactor: number;
  lastPaidCost: number;
  status: LowParStatus;
}

export type VendorStatus = "active" | "on_hold" | "blacklisted";
export type VendorCategory = "linens" | "fb" | "amenities" | "engineering";

export interface VendorRecord {
  id: number;
  code: string;
  name: string;
  tinTaxId: string;
  contactPerson: string;
  email: string;
  phone: string;
  category: VendorCategory;
  paymentTerms: string;
  onTimeRate: number;
  totalSpend: number;
  status: VendorStatus;
}

export type RequisitionStatus =
  | "draft"
  | "submitted"
  | "approved"
  | "converted"
  | "rejected";

export interface PurchaseRequisition {
  id: number;
  code: string;
  department: string;
  sourceModule: string;
  itemName: string;
  sku: string;
  qtyCases: number;
  conversionFactor: number;
  lastPaidCost: number;
  neededByDate: string;
  requestedBy: string;
  approvedBy: string | null;
  status: RequisitionStatus;
}

export type PurchaseOrderStatus =
  | "draft"
  | "pending_approval"
  | "approved"
  | "sent"
  | "partially_received"
  | "received"
  | "cancelled";

export interface PurchaseOrder {
  id: number;
  code: string;
  vendorId: number;
  prCode: string | null;
  department: string;
  targetModule: string;
  itemName: string;
  sku: string;
  qtyOrdered: number;
  qtyReceived: number;
  conversionFactor: number;
  unitCost: number;
  lastPaidCost: number;
  expectedDeliveryDate: string;
  createdBy: string;
  approvedBy: string | null;
  status: PurchaseOrderStatus;
}

export interface GoodsReceiptRecord {
  id: number;
  code: string;
  poCode: string;
  supplierInvoiceNo: string;
  itemName: string;
  sku: string;
  qtyAccepted: number;
  qtyRejected: number;
  conversionFactor: number;
  unitsAdded: number;
  targetModule: string;
  receivedBy: string;
  receivedAt: string;
}

export interface StoreroomStockItem {
  id: number;
  sku: string;
  itemName: string;
  targetModule: string;
  unitsOnHand: number;
  unitCost: number;
}

export interface StockTransferRecord {
  id: number;
  code: string;
  sku: string;
  itemName: string;
  destination: string;
  targetModule: string;
  qtyIssued: number;
  issuedBy: string;
  issuedAt: string;
}

export interface ProcurementSnapshot {
  todayIso: string;
  autoApproveThreshold: number;
  lowParAlerts: LowParAlert[];
  vendors: VendorRecord[];
  requisitions: PurchaseRequisition[];
  purchaseOrders: PurchaseOrder[];
  goodsReceipts: GoodsReceiptRecord[];
  storeroomStock: StoreroomStockItem[];
  stockTransfers: StockTransferRecord[];
}
