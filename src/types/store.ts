import {
  type Category,
  type SubCategory,
  type Product,
  type ProductVariant,
  type ProductTypeOption,
  type SizeOption,
  type ColorOption,
  CATEGORY_HIERARCHY,
} from "../data/products";

export type {
  Category, SubCategory, Product, ProductVariant, ProductTypeOption, SizeOption, ColorOption,
};
export { CATEGORY_HIERARCHY };

export interface InventoryRecord {
  productId: string;
  currentStock: number;
  reservedStock: number;
  availableStock: number;
  soldQuantity: number;
  lowStockThreshold: number;
}

export interface InventoryTransaction {
  id: string;
  productId: string;
  productName: string;
  date: string;
  action: "ADD" | "REMOVE" | "SET" | "ORDER_RESERVED" | "ORDER_FULFILLED";
  quantity: number;
  previousStock: number;
  newStock: number;
  reason: string;
  changedBy: string;
}

export interface ComboOffer {
  id: string;
  name: string;
  description?: string;
  productIds: string[];
  category?: string;
  requiredQuantity: number;
  discountType: "percentage" | "fixed" | "combo_price";
  discountValue: number;
  comboPrice: number;
  normalTotal: number;
  image?: string;
  freeShipping: boolean;
  startDate: string;
  endDate: string;
  status: "active" | "inactive";
}

export interface ShippingRule {
  id: string;
  state: string;
  category: string;
  minQty: number;
  maxQty: number;
  minOrderValue: number;
  shippingType: "FREE" | "FIXED" | "PER_ITEM";
  charge: number;
  status: "active" | "inactive";
}

export interface CODRule {
  id: string;
  availableStates: string[];
  minQuantity: number;
  shippingCharge: number;
  freeShippingThreshold: number;
  status: "active" | "inactive";
}

export interface CODAdvanceRule {
  id: string;
  category: string;
  quantityRange: string;
  minQty: number;
  maxQty: number;
  advanceAmount: number;
  status: "active" | "inactive";
}

export interface OrderRecord {
  id: string;
  orderId?: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  items: {
    productId: string;
    productName: string;
    size: string;
    color: string;
    quantity: number;
    price: number;
    image: string;
  }[];
  subtotal: number;
  shippingFee: number;
  discount: number;
  tax?: number;
  cgst?: number;
  sgst?: number;
  total: number;
  codAdvanceAmount?: number;
  balanceOnDelivery?: number;
  paymentStatus?: string;
  status: "Pending" | "Confirmed" | "Processing" | "Packed" | "Shipped" | "Delivered" | "Cancelled";
  paymentMethod: "COD" | "Online" | "UPI";
  shippingState: string;
  shippingAddress: string;
  courierName?: string;
  trackingId?: string;
  stCourierTrackingId?: string;
  trackingUrl?: string;
  dispatchDate?: string;
  createdAt: string;
}

export interface AssignedGift {
  id: string;
  title: string;
  description?: string;
  couponCode?: string;
  value?: number;
  status: "ACTIVE" | "REDEEMED" | "EXPIRED";
  assignedAt: string;
  assignedBy?: string;
  notes?: string;
}

export interface CustomerData {
  customerId?: string;
  name: string;
  phone: string;
  email: string;
  state: string;
  address?: string;
  addressLine?: string;
  areaLocality?: string;
  city?: string;
  pincode?: string;
  orders: number;
  spent: number;
  creditPoints?: number;
  spendMilestoneTarget?: number;
  assignedGifts?: AssignedGift[];
  tier: string;
  registrationDate?: string;
}

export type ReturnRecordType = "RETURN" | "REFUND" | "EXCHANGE" | "RESALE";

export type ReturnRecordStatus =
  | "PENDING_APPROVAL"
  | "PICKUP_SCHEDULED"
  | "APPROVED_PICKUP_SCHEDULED"
  | "REFUND_COMPLETED"
  | "EXCHANGE_COMPLETED"
  | "RESALE_LISTED"
  | "REJECTED"
  | "DELETED";

export interface ReturnRecord {
  id: string;
  type: ReturnRecordType;
  orderId: string;
  customer: string;
  product: string;
  reason?: string;
  amount?: number;
  status: ReturnRecordStatus;
  previousStatus?: string;
  date?: string;
  notes?: string;
  isDeleted?: boolean;
  deletedAt?: string | null;
  archivedAt?: string | null;
  deletedBy?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface ReturnCounts {
  active: number;
  archived: number;
  total: number;
  totalAmountActive: number;
  totalAmountArchived: number;
  totalLedgerAmount: number;
}

export type PaymentTransactionStatus =
  | "SUCCESS"
  | "PENDING_DELIVERY"
  | "PENDING"
  | "FAILED"
  | "REFUNDED"
  | "DELETED";

export interface PaymentTransaction {
  id: string;
  orderId: string;
  customer: string;
  method: string;
  amount: number;
  status: PaymentTransactionStatus;
  previousStatus?: string;
  reference?: string;
  date?: string;
  notes?: string;
  isDeleted?: boolean;
  deletedAt?: string | null;
  archivedAt?: string | null;
  deletedBy?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface PaymentCounts {
  active: number;
  archived: number;
  total: number;
  totalActiveAmount: number;
  totalArchivedAmount: number;
  totalLedgerAmount: number;
  totalSettled: number;
  codAdvancesCollected: number;
  pendingCodBalance: number;
}

export interface AuditLog {
  id: string;
  adminName: string;
  action: string;
  targetType:
    | "PRODUCT"
    | "STOCK"
    | "PRICING"
    | "COMBO"
    | "SHIPPING"
    | "COD"
    | "ORDER"
    | "PAYMENT"
    | "RETURN"
    | "REFUND"
    | "EXCHANGE"
    | "RESALE";
  targetId: string;
  targetName: string;
  oldValue: string;
  newValue: string;
  timestamp: string;
}

export interface SiteSettings {
  storeName?: string;
  tagline?: string;
  supportPhone?: string;
  supportEmail?: string;
  defaultLowThreshold?: number;
  marqueeEnabled?: boolean;
  marqueeTexts?: string[];
  circularBadgeEnabled?: boolean;
  circularBadgeText?: string;
  circularBadgeLink?: string;
  freeShippingThreshold?: number;
  storeAddress?: string;
  razorpayKeyId?: string;
  razorpayKeySecret?: string;
  razorpayEnabled?: boolean;
}
