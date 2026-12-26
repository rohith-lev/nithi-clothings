/**
 * Single source of truth for Nithi Collections pricing & discount calculations.
 *
 * Canonical field mapping:
 * - `mrp`        = Compare-at / original tag price (e.g. ₹400)
 * - `price`      = Selling / offer price paid by customers (e.g. ₹250)
 * - `finalPrice` = Always equal to `price` (selling price). Never apply `discount` on top of `price`.
 * - `discount`   = Derived percentage off MRP: Math.round(((mrp - price) / mrp) * 100) when mrp > price, else 0.
 *
 * Rules:
 * - Never swap/invert `price` and `mrp`.
 * - If `price > mrp` (when `mrp > 0`), or any input is NaN/negative, flag `isInvalid: true` with a warning.
 */

export interface SizeOptionLike {
  size?: string;
  price?: number | string | null;
  mrp?: number | string | null;
  stock?: number | string | null;
  sku?: string;
}

export interface ProductTypeLike {
  id?: string;
  name?: string;
  price?: number | string | null;
  mrp?: number | string | null;
  stock?: number | string | null;
  image?: string;
  active?: boolean;
}

export interface ProductPricingInput {
  price?: number | string | null;
  mrp?: number | string | null;
  discount?: number | string | null;
  discountType?: string | null;
  discountValue?: number | string | null;
  finalPrice?: number | string | null;
  sizeOptions?: SizeOptionLike[] | null;
  productTypes?: ProductTypeLike[] | null;
}

export interface NormalizedPricing {
  mrp: number;
  sellingPrice: number;
  price: number;
  finalPrice: number;
  discountPercent: number;
  discountAmount: number;
  hasDiscount: boolean;
  isInvalid: boolean;
  warnings: string[];
}

function parseFiniteNonNegative(raw: unknown): { value: number; valid: boolean } {
  if (raw === undefined || raw === null || raw === "") {
    return { value: 0, valid: true };
  }
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0) {
    return { value: 0, valid: false };
  }
  return { value: Math.round(num * 100) / 100, valid: true };
}

/**
 * Computes discount percentage solely from MRP and Selling Price.
 * Returns 0 if MRP <= 0 or Selling Price >= MRP or inputs are invalid.
 */
export function computeDiscountPercent(mrpVal: unknown, sellingPriceVal: unknown): number {
  const m = parseFiniteNonNegative(mrpVal);
  const s = parseFiniteNonNegative(sellingPriceVal);
  if (!m.valid || !s.valid || m.value <= 0 || s.value >= m.value) {
    return 0;
  }
  return Math.round(((m.value - s.value) / m.value) * 100);
}

/**
 * Computes a selling price from MRP and a desired percentage discount.
 * Intended ONLY for bulk "% off MRP" updates — never to be applied to an existing selling price.
 */
export function calculateSellingFromMrpDiscount(mrpVal: unknown, discountPercentVal: unknown): number {
  const m = parseFiniteNonNegative(mrpVal);
  const d = Number(discountPercentVal);
  if (!m.valid || m.value <= 0) return 0;
  if (!Number.isFinite(d) || d <= 0) return m.value;
  const clamped = Math.min(100, Math.max(0, d));
  return Math.max(0, Math.round(m.value * (1 - clamped / 100)));
}

/**
 * Validates and normalizes an (mrp, sellingPrice) pair without swapping or double-discounting.
 */
export function normalizePricing(
  mrpRaw: unknown,
  sellingPriceRaw: unknown
): NormalizedPricing {
  const warnings: string[] = [];
  const parsedPrice = parseFiniteNonNegative(sellingPriceRaw);
  const parsedMrp = parseFiniteNonNegative(mrpRaw);
  let isInvalid = false;

  if (!parsedPrice.valid) {
    isInvalid = true;
    warnings.push(`Invalid selling price (${String(sellingPriceRaw)}).`);
  }
  if (!parsedMrp.valid) {
    isInvalid = true;
    warnings.push(`Invalid MRP (${String(mrpRaw)}).`);
  }

  const sellingPrice = parsedPrice.value;
  // If MRP is omitted/0 and selling price is valid, default compare-at MRP to selling price (0% discount)
  const mrp = parsedMrp.value > 0 ? parsedMrp.value : sellingPrice;

  if (parsedMrp.value > 0 && sellingPrice > parsedMrp.value) {
    isInvalid = true;
    warnings.push(
      `Selling price (₹${sellingPrice}) exceeds MRP (₹${parsedMrp.value}). Values were kept as entered and not inverted.`
    );
  }

  const hasDiscount = parsedMrp.value > 0 && parsedMrp.value > sellingPrice;
  const discountAmount = hasDiscount ? Math.round((parsedMrp.value - sellingPrice) * 100) / 100 : 0;
  const discountPercent = hasDiscount ? computeDiscountPercent(parsedMrp.value, sellingPrice) : 0;

  return {
    mrp,
    sellingPrice,
    price: sellingPrice,
    finalPrice: sellingPrice,
    discountPercent,
    discountAmount,
    hasDiscount,
    isInvalid,
    warnings,
  };
}

/**
 * Resolves effective selling price & MRP for a product given optional selected type/size.
 * Precedence: matching active productType > matching sizeOption > product-level price/mrp.
 * NEVER applies `product.discount` on top of the selling price.
 */
export function resolveProductPricing(
  product: ProductPricingInput | null | undefined,
  options?: { selectedSize?: string | null; selectedType?: string | null }
): NormalizedPricing {
  if (!product) {
    return normalizePricing(0, 0);
  }

  const productPriceParsed = parseFiniteNonNegative(product.price);
  const productMrpParsed = parseFiniteNonNegative(product.mrp);
  const productPrice = productPriceParsed.value;
  const productMrp = productMrpParsed.value > 0 ? productMrpParsed.value : productPrice;

  let chosenPrice: unknown = product.price;
  let chosenMrp: unknown = productMrpParsed.value > 0 ? product.mrp : productPrice;

  // 1. Check matching sizeOption
  const selSize = (options?.selectedSize || "").trim().toLowerCase();
  if (Array.isArray(product.sizeOptions) && product.sizeOptions.length > 0) {
    const matchedSize = selSize
      ? product.sizeOptions.find((s) => s && (s.size || "").trim().toLowerCase() === selSize)
      : product.sizeOptions[0];
    if (matchedSize) {
      const szPrice = parseFiniteNonNegative(matchedSize.price);
      const szMrp = parseFiniteNonNegative(matchedSize.mrp);
      if (szPrice.valid && szPrice.value > 0) {
        chosenPrice = szPrice.value;
      }
      if (szMrp.valid && szMrp.value > 0) {
        chosenMrp = szMrp.value;
      } else if (productMrpParsed.value > 0) {
        chosenMrp = productMrpParsed.value;
      } else {
        chosenMrp = chosenPrice;
      }
    }
  }

  // 2. Check matching active productType (takes precedence over sizeOption)
  const selType = (options?.selectedType || "").trim().toLowerCase();
  if (selType && Array.isArray(product.productTypes) && product.productTypes.length > 0) {
    const matchedType = product.productTypes.find(
      (t) => t && t.active !== false && (t.name || "").trim().toLowerCase() === selType
    );
    if (matchedType) {
      const tPrice = parseFiniteNonNegative(matchedType.price);
      const tMrp = parseFiniteNonNegative(matchedType.mrp);
      if (tPrice.valid && tPrice.value > 0) {
        chosenPrice = tPrice.value;
      }
      if (tMrp.valid && tMrp.value > 0) {
        chosenMrp = tMrp.value;
      } else if (productMrp > 0) {
        chosenMrp = productMrp;
      } else {
        chosenMrp = chosenPrice;
      }
    }
  }

  return normalizePricing(chosenMrp, chosenPrice);
}

/**
 * Normalizes all pricing fields on a product payload/document so that:
 * - `price` is the authoritative selling price (or min active type/size selling price if present)
 * - `mrp` matches that source option's MRP (never silently overwritten if selling > mrp)
 * - `finalPrice` ALWAYS equals `price`
 * - `discount` and `discountValue` ALWAYS equal `computeDiscountPercent(mrp, price)`
 * - `discountType` is `"percentage"`
 */
export function normalizeProductPricingFields<T extends ProductPricingInput>(product: T): T & {
  price: number;
  mrp: number;
  discount: number;
  discountValue: number;
  discountType: "percentage";
  finalPrice: number;
} {
  const basePrice = parseFiniteNonNegative(product.price).value;
  const baseMrp = parseFiniteNonNegative(product.mrp).value;

  const sizeOptions = Array.isArray(product.sizeOptions)
    ? product.sizeOptions.map((so) => {
        if (!so || typeof so !== "object") return so;
        const soPriceRaw = parseFiniteNonNegative(so.price);
        const soMrpRaw = parseFiniteNonNegative(so.mrp);
        const p = soPriceRaw.valid && soPriceRaw.value > 0 ? soPriceRaw.value : basePrice;
        const m = soMrpRaw.valid && soMrpRaw.value > 0 ? soMrpRaw.value : (baseMrp > 0 ? baseMrp : p);
        return { ...so, price: p, mrp: m };
      })
    : product.sizeOptions;

  const productTypes = Array.isArray(product.productTypes)
    ? product.productTypes.map((pt) => {
        if (!pt || typeof pt !== "object") return pt;
        const ptPriceRaw = parseFiniteNonNegative(pt.price);
        const ptMrpRaw = parseFiniteNonNegative(pt.mrp);
        const p = ptPriceRaw.valid && ptPriceRaw.value > 0 ? ptPriceRaw.value : basePrice;
        const m = ptMrpRaw.valid && ptMrpRaw.value > 0 ? ptMrpRaw.value : (baseMrp > 0 ? baseMrp : p);
        return { ...pt, price: p, mrp: m };
      })
    : product.productTypes;

  // Determine authoritative base (sellingPrice, mrp)
  let effectivePrice = basePrice;
  let effectiveMrp = baseMrp;

  const validSizes = Array.isArray(sizeOptions)
    ? sizeOptions.filter((s) => s && Number(s.price) > 0)
    : [];
  if (validSizes.length > 0) {
    const minSize = validSizes.reduce((best, curr) =>
      Number(curr.price) < Number(best.price) ? curr : best
    );
    effectivePrice = Number(minSize.price);
    effectiveMrp = Number(minSize.mrp) > 0 ? Number(minSize.mrp) : baseMrp;
  }

  const activeTypes = Array.isArray(productTypes)
    ? productTypes.filter((t) => t && t.active !== false && Number(t.price) > 0)
    : [];
  if (activeTypes.length > 0) {
    const minType = activeTypes.reduce((best, curr) =>
      Number(curr.price) < Number(best.price) ? curr : best
    );
    effectivePrice = Number(minType.price);
    effectiveMrp = Number(minType.mrp) > 0 ? Number(minType.mrp) : effectiveMrp;
  }

  const norm = normalizePricing(effectiveMrp, effectivePrice);

  return {
    ...product,
    ...(Array.isArray(sizeOptions) ? { sizeOptions } : {}),
    ...(Array.isArray(productTypes) ? { productTypes } : {}),
    price: norm.price,
    mrp: norm.mrp,
    discount: norm.discountPercent,
    discountValue: norm.discountPercent,
    discountType: "percentage",
    finalPrice: norm.finalPrice,
  };
}
