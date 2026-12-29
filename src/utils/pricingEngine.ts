import type { Product } from "../data/products";
import { resolveProductPricing } from "../lib/pricing";

export interface CartItemLike {
  product: Product;
  quantity: number;
  selectedColor?: string;
  selectedSize?: string;
  selectedType?: string;
  unitPrice?: number;
  mrp?: number;
}

export interface PricingCalculationResult {
  cartSubtotal: number;
  comboDiscount: number;
  subtotalAfterDiscount: number;
  taxableSubtotal: number;
  cgstRate: number; // 2.5%
  sgstRate: number; // 2.5%
  totalTaxRate: number; // 5.0%
  cgstAmount: number;
  sgstAmount: number;
  totalTaxAmount: number;
  shippingCharge: number;
  grandTotal: number;
  isFreeShipping: boolean;
  freeShippingReason: string;
  comboDiscountBreakdown: string[];
  
  // Geographic flags
  isTN: boolean;
  isSouth4: boolean;
  isRestOfIndia: boolean;

  // COD specific
  codEligible: boolean;
  codIneligibleReason?: string;
  codAdvanceAmount: number;
  codAdvanceBreakdown: string[];
  balanceOnDelivery: number;

  // Unit breakdown
  salwarCount: number;
  nightyCount: number;
  cordCount: number;
  kurtiCount: number;
  maxiCount: number;
  totalUnits: number;
}

export function calculateOrderPricing(
  items: CartItemLike[],
  selectedState: string,
  paymentMethod: "online" | "cod"
): PricingCalculationResult {
  const normState = (selectedState || "Tamil Nadu").trim().toLowerCase();
  const isTN = normState === "tamil nadu" || normState === "tn" || normState === "tamilnadu";
  const isSouth4 = ["andhra pradesh", "telangana", "kerala", "karnataka"].includes(normState);
  const isRestOfIndia = !isTN && !isSouth4;

  let salwarCount = 0;
  let nightyCount = 0;
  let cordCount = 0;
  let kurtiCount = 0;
  let maxiCount = 0;
  let totalUnits = 0;
  let cartSubtotal = 0;

  for (const it of items) {
    const qty = it.quantity || 1;
    const cat = (it.product?.category || "").toLowerCase();
    const resolved = resolveProductPricing(it.product, {
      selectedSize: it.selectedSize,
      selectedType: it.selectedType,
    });
    const effPrice = it.unitPrice !== undefined && Number.isFinite(Number(it.unitPrice))
      ? Number(it.unitPrice)
      : resolved.sellingPrice;
    
    cartSubtotal += effPrice * qty;
    totalUnits += qty;

    if (cat.includes("salwar") || cat.includes("unstitched")) {
      salwarCount += qty;
    } else if (cat.includes("nighty") || cat.includes("night dress") || cat.includes("night-dress")) {
      nightyCount += qty;
    } else if (cat.includes("cord") || cat.includes("co-ord")) {
      cordCount += qty;
    } else if (cat.includes("kurti") || cat.includes("top")) {
      kurtiCount += qty;
    } else if (cat.includes("maxi")) {
      maxiCount += qty;
    }
  }

  // --- 1. COMBO DISCOUNTS ---
  // Online/prepaid payment is disabled; orders are Cash on Delivery (COD) only.
  const comboDiscount = 0;
  const comboDiscountBreakdown: string[] = [];

  const subtotalAfterDiscount = Math.max(0, cartSubtotal - comboDiscount);

  // --- 2. TAX CALCULATION (GST & SGST) ---
  // 5% Total Tax split into 2.5% GST/CGST and 2.5% SGST
  const cgstRate = 2.5;
  const sgstRate = 2.5;
  const totalTaxRate = 5.0;
  const taxableSubtotal = subtotalAfterDiscount;
  const cgstAmount = Math.round(taxableSubtotal * 0.025);
  const sgstAmount = Math.round(taxableSubtotal * 0.025);
  const totalTaxAmount = cgstAmount + sgstAmount;

  // --- 3. SHIPPING ---
  const isFreeShipping = false;
  const shippingCharge = 0;
  const freeShippingReason = "";

  // --- 4. COD ONLY (Full order total payable on delivery; no online advance) ---
  const codEligible = totalUnits > 0;
  const codIneligibleReason: string | undefined = undefined;

  const grandTotal = taxableSubtotal + totalTaxAmount + shippingCharge;
  const codAdvanceAmount = 0;
  const codAdvanceBreakdown: string[] = [];
  const balanceOnDelivery = grandTotal;

  return {
    cartSubtotal,
    comboDiscount,
    subtotalAfterDiscount,
    taxableSubtotal,
    cgstRate,
    sgstRate,
    totalTaxRate,
    cgstAmount,
    sgstAmount,
    totalTaxAmount,
    shippingCharge: 0,
    grandTotal,
    isFreeShipping,
    freeShippingReason,
    comboDiscountBreakdown,
    isTN,
    isSouth4,
    isRestOfIndia,
    codEligible,
    codIneligibleReason,
    codAdvanceAmount,
    codAdvanceBreakdown,
    balanceOnDelivery,
    salwarCount,
    nightyCount,
    cordCount,
    kurtiCount,
    maxiCount,
    totalUnits,
  };
}
