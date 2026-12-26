import type {
  Product,
  ProductVariant,
  ProductTypeOption,
  InventoryTransaction,
  ShippingRule,
  CODRule,
  CODAdvanceRule,
  OrderRecord,
  Category,
  AuditLog,
  SizeOption,
  ReturnRecord,
  ReturnRecordType,
  ReturnCounts,
  PaymentTransaction,
  PaymentCounts,
} from "../types/store";
import {
  calculateSellingFromMrpDiscount,
  normalizePricing,
  normalizeProductPricingFields,
} from "../lib/pricing";

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  fieldErrors?: Record<string, string>;
  message?: string;
}

export interface ProductFilters {
  search?: string;
  category?: string;
  subcategory?: string;
  stockStatus?: "all" | "in_stock" | "low_stock" | "out_of_stock";
  status?: "all" | "ACTIVE" | "DRAFT" | "OUT OF STOCK" | "DISCONTINUED";
  isDiscounted?: boolean;
  isBestSeller?: boolean;
}

export type ProductSort =
  | "newest"
  | "oldest"
  | "name-asc"
  | "name-desc"
  | "stock-desc"
  | "stock-asc"
  | "price-desc"
  | "price-asc"
  | "bestseller";

function getAuthHeader(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const authDataStr = localStorage.getItem("nithi_admin_session_auth_v1");
    if (authDataStr) {
      const authData = JSON.parse(authDataStr);
      if (authData && authData.token) {
        return { Authorization: `Bearer ${authData.token}` };
      }
    }
  } catch (e) {
    // ignore
  }
  return {};
}

let _cleanFetch: typeof fetch | null = null;
function getCleanFetch(): typeof fetch {
  if (typeof window === "undefined") return fetch;
  if (_cleanFetch) return _cleanFetch;
  try {
    const iframe = document.createElement("iframe");
    iframe.style.display = "none";
    document.documentElement.appendChild(iframe);
    const nativeFetch = iframe.contentWindow?.fetch;
    document.documentElement.removeChild(iframe);
    if (typeof nativeFetch === "function") {
      _cleanFetch = nativeFetch.bind(window);
      return _cleanFetch;
    }
  } catch {}
  _cleanFetch = window.fetch ? window.fetch.bind(window) : fetch;
  return _cleanFetch;
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<ApiResponse<T>> {
  try {
    const headers = {
      ...getAuthHeader(),
      ...options.headers,
    };
    const fetchFn = getCleanFetch();
    const res = await fetchFn(url, { ...options, credentials: "same-origin", headers }).catch((err) => {
      throw new Error(err instanceof Error ? err.message : "Network error");
    });

    // Handle token expiry on admin actions
    if (res.status === 401 && typeof window !== "undefined" && window.location.pathname.startsWith("/admin") && window.location.pathname !== "/admin/login") {
      try {
        localStorage.removeItem("nithi_admin_session_auth_v1");
      } catch {}
    }

    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("application/json")) {
      return {
        success: false,
        error: res.ok ? "Invalid server response format" : `Server returned status ${res.status}`,
      };
    }
    const text = await res.text();
    try {
      const data = JSON.parse(text);
      return data;
    } catch {
      return {
        success: false,
        error: "Failed to parse JSON response",
      };
    }
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Network error occurred",
    };
  }
}

export const adminApi = {
  // 1. DASHBOARD METRICS
  async getDashboardMetrics() {
    const res = await apiFetch<any>("/api/admin/dashboard");
    if (res.success && res.data) {
      return res.data;
    }
    // Fallback default structure
    return {
      totalProducts: 0,
      totalStock: 0,
      lowStockCount: 0,
      outOfStockCount: 0,
      todayOrdersCount: 0,
      pendingOrdersCount: 0,
      todaySales: 0,
      codOrdersCount: 0,
      onlineOrdersCount: 0,
      lowStockItems: [],
      recentOrders: [],
      topSelling: [],
    };
  },

  // 2. GET PRODUCTS with Filter, Search & Sort
  async getProducts(filters?: ProductFilters, sort: ProductSort = "newest"): Promise<Product[]> {
    const params = new URLSearchParams();
    if (filters?.search) params.set("search", filters.search);
    if (filters?.category && filters.category !== "all") params.set("category", filters.category);
    if (filters?.subcategory && filters.subcategory !== "all") params.set("subcategory", filters.subcategory);
    if (filters?.status && filters.status !== "all") params.set("status", filters.status);

    const query = params.toString() ? `?${params.toString()}` : "";
    const res = await apiFetch<Product[]>(`/api/products${query}`);
    let list: Product[] = res.success && Array.isArray(res.data) ? res.data : [];

    // Client-side filtering for sub-filters (stockStatus, isDiscounted, isBestSeller)
    if (filters?.stockStatus && filters.stockStatus !== "all") {
      if (filters.stockStatus === "in_stock") {
        list = list.filter((p) => p.stock > 10);
      } else if (filters.stockStatus === "low_stock") {
        list = list.filter((p) => p.stock <= 10 && p.stock > 0);
      } else if (filters.stockStatus === "out_of_stock") {
        list = list.filter((p) => p.stock <= 0);
      }
    }
    if (filters?.isDiscounted) {
      list = list.filter((p) => p.discount > 0);
    }
    if (filters?.isBestSeller) {
      list = list.filter((p) => p.isBestSeller);
    }

    // Client-side sorting
    switch (sort) {
      case "newest":
        list.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
        break;
      case "oldest":
        list.sort((a, b) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime());
        break;
      case "name-asc":
        list.sort((a, b) => (a.name || "").localeCompare(b.name || "", undefined, { sensitivity: "base" }));
        break;
      case "name-desc":
        list.sort((a, b) => (b.name || "").localeCompare(a.name || "", undefined, { sensitivity: "base" }));
        break;
      case "stock-desc":
        list.sort((a, b) => (b.stock || 0) - (a.stock || 0));
        break;
      case "stock-asc":
        list.sort((a, b) => (a.stock || 0) - (b.stock || 0));
        break;
      case "price-desc":
        list.sort((a, b) => (b.price || 0) - (a.price || 0));
        break;
      case "price-asc":
        list.sort((a, b) => (a.price || 0) - (b.price || 0));
        break;
      case "bestseller":
        list.sort((a, b) => (b.isBestSeller ? 1 : 0) - (a.isBestSeller ? 1 : 0));
        break;
    }

    return list;
  },

  // 3. GET SINGLE PRODUCT
  async getProduct(id: string): Promise<ApiResponse<Product>> {
    const res = await apiFetch<Product>(`/api/products/${id}`);
    return res;
  },

  // 4. SAVE / UPDATE PRODUCT with Backend Validation
  async saveProduct(
    productData: Partial<Product> & { id: string },
    adminName: string = "Super Admin",
    rawFiles: File[] = []
  ): Promise<ApiResponse<Product>> {
    const fieldErrors: Record<string, string> = {};

    if (!productData.name?.trim()) {
      fieldErrors.name = "Product name is required.";
    }
    if (!productData.category) {
      fieldErrors.category = "Category must be selected.";
    }
    if (productData.price === undefined || !Number.isFinite(Number(productData.price)) || Number(productData.price) < 0) {
      fieldErrors.price = "Selling price must be a non-negative number.";
    }
    if (productData.mrp !== undefined && (!Number.isFinite(Number(productData.mrp)) || Number(productData.mrp) < 0)) {
      fieldErrors.mrp = "MRP must be a non-negative number.";
    }
    const rawMrpCheck = Number(productData.mrp);
    const rawPriceCheck = Number(productData.price);
    if (Number.isFinite(rawMrpCheck) && rawMrpCheck > 0 && Number.isFinite(rawPriceCheck) && rawPriceCheck > rawMrpCheck) {
      fieldErrors.price = `Selling price (₹${rawPriceCheck}) cannot exceed MRP (₹${rawMrpCheck}).`;
    }
    if (productData.stock === undefined || Number(productData.stock) < 0) {
      fieldErrors.stock = "Stock quantity cannot be negative.";
    }

    if (Object.keys(fieldErrors).length > 0) {
      return {
        success: false,
        error: "Validation failed. Please review the highlighted fields.",
        fieldErrors,
      };
    }

    // Single source of truth: never double-discount `price`; `finalPrice` === `price`.
    const normalizedPricing = normalizeProductPricingFields(productData);
    const basePrice = normalizedPricing.price;
    const mrp = normalizedPricing.mrp;
    const discount = normalizedPricing.discount;
    const finalPrice = normalizedPricing.finalPrice;

    const stock = Number(productData.stock) || 0;
    const status = stock === 0 && productData.status === "ACTIVE" ? "OUT OF STOCK" : productData.status || "ACTIVE";
    const code = productData.code?.trim() || `NC-${Date.now().toString().slice(-4)}`;
    const sku = productData.sku?.trim() || `SKU-${Date.now().toString().slice(-4)}`;

    const existingImages = productData.images && productData.images.length > 0 ? productData.images : [];
    const coverImage = productData.coverImage || (existingImages.length > 0 ? existingImages[0] : "");

    const fullProduct: Partial<Product> & { id: string } = {
      ...normalizedPricing,
      id: productData.id,
      name: productData.name!.trim(),
      code,
      sku,
      category: productData.category!,
      subcategory: productData.subcategory || "",
      brand: productData.brand || "Nithi Collection",
      price: basePrice,
      mrp,
      discount,
      finalPrice,
      discountType: "percentage",
      discountValue: discount,
      images: existingImages.length > 0 ? existingImages : [
        "https://images.unsplash.com/photo-1610030469983-98e550d6193c?w=800&h=1000&fit=crop&auto=format"
      ],
      coverImage: coverImage || "https://images.unsplash.com/photo-1610030469983-98e550d6193c?w=800&h=1000&fit=crop&auto=format",
      color: productData.color || (productData.colors && productData.colors[0]) || "Green",
      colors: productData.colors && productData.colors.length > 0 ? productData.colors : [productData.color || "Green"],
      sizes: Array.isArray(productData.sizes) ? productData.sizes : [],
      fabric: productData.fabric || "100% Pure Cotton",
      material: productData.material || "Pure Cotton",
      length: productData.length || "55 Inches",
      pattern: productData.pattern || "Printed",
      sleeveType: productData.sleeveType || "Half Sleeve",
      neckType: productData.neckType || "Round Neck",
      description: typeof productData.description === "string" ? productData.description : "",
      shortDescription: typeof productData.shortDescription === "string" ? productData.shortDescription : "",
      care: typeof productData.care === "string" ? productData.care : "Gentle machine wash with mild detergent.",
      sizeChart: productData.sizeChart || "Standard Free Size / Regular Indian Sizing",
      specialFeatures: productData.specialFeatures || "",
      inStock: stock > 0 && status !== "OUT OF STOCK" && status !== "DISCONTINUED",
      stock,
      status,
      updatedAt: new Date().toISOString(),
    };

    if (rawFiles && rawFiles.length > 0) {
      const formData = new FormData();
      formData.append("productData", JSON.stringify(fullProduct));
      rawFiles.forEach((file) => formData.append("images", file));

      const res = await apiFetch<Product>("/api/products", {
        method: "POST",
        body: formData,
      });
      if (res.success && typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("nithi_products_updated"));
        try { localStorage.setItem("nithi_prod_version", Date.now().toString()); } catch (e) {}
      }
      return res;
    }

    const res = await apiFetch<Product>("/api/products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(fullProduct),
    });
    if (res.success && typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("nithi_products_updated"));
      try { localStorage.setItem("nithi_prod_version", Date.now().toString()); } catch (e) {}
    }
    return res;
  },

  // 4b. UPLOAD PRODUCT IMAGES
  async uploadImages(files: File[]): Promise<{ success: boolean; urls?: string[]; error?: string }> {
    try {
      const formData = new FormData();
      files.forEach((file) => formData.append("images", file));

      const res = await fetch("/api/upload", {
        method: "POST",
        headers: {
          ...getAuthHeader(),
        },
        body: formData,
      });
      const contentType = res.headers.get("content-type") || "";
      if (!contentType.includes("application/json")) {
        return { success: false, error: "Upload failed: Invalid server response" };
      }
      const text = await res.text();
      try {
        const data = JSON.parse(text);
        return data;
      } catch {
        return { success: false, error: "Upload failed: Malformed response" };
      }
    } catch (err: any) {
      return { success: false, error: err.message || "Failed to upload image files" };
    }
  },

  // 4c. UPLOAD SINGLE CATEGORY / BANNER IMAGE
  async uploadSingleImage(file: File): Promise<{ success: boolean; url?: string; error?: string }> {
    try {
      const res = await this.uploadImages([file]);
      const url =
        (res.urls && res.urls[0]) ||
        (Array.isArray((res as any).data) && (res as any).data[0]) ||
        (typeof (res as any).data === "string" ? (res as any).data : "");
      if (res.success && url) {
        return { success: true, url };
      }
      return { success: false, error: res.error || "Failed to upload image." };
    } catch (err: any) {
      return { success: false, error: err.message || "Failed to upload image file." };
    }
  },

  // 5. ATOMIC STOCK ADJUSTMENT
  async adjustStock(
    productId: string,
    action: "ADD" | "REMOVE" | "SET",
    quantity: number,
    reason: string = "Manual Correction",
    adminName: string = "Super Admin",
    size?: string
  ): Promise<ApiResponse<{ currentStock: number; availableStock: number }>> {
    const pRes = await this.getProduct(productId);
    if (!pRes.success || !pRes.data) {
      return { success: false, error: "Product not found." };
    }
    const product = pRes.data;
    const prevStock = product.stock || 0;
    let newStock = prevStock;

    if (action === "ADD") {
      if (quantity <= 0) return { success: false, error: "Quantity to add must be greater than 0." };
      newStock = prevStock + quantity;
    } else if (action === "REMOVE") {
      if (quantity <= 0) return { success: false, error: "Quantity to remove must be greater than 0." };
      if (prevStock - quantity < 0) {
        return {
          success: false,
          error: `Cannot remove ${quantity} items. Available stock is only ${prevStock}. Negative stock is prohibited.`,
        };
      }
      newStock = prevStock - quantity;
    } else if (action === "SET") {
      if (quantity < 0) return { success: false, error: "Stock cannot be negative." };
      newStock = quantity;
    }

    let updatedSizeOptions = product.sizeOptions;
    if (size && Array.isArray(product.sizeOptions) && product.sizeOptions.length > 0) {
      const targetSize = product.sizeOptions.find(
        (so) => so.size && so.size.toLowerCase() === size.toLowerCase()
      );
      if (targetSize) {
        if (action === "ADD") {
          targetSize.stock = (targetSize.stock || 0) + quantity;
        } else if (action === "REMOVE") {
          targetSize.stock = Math.max(0, (targetSize.stock || 0) - quantity);
        } else if (action === "SET") {
          targetSize.stock = Math.max(0, quantity);
        }
        newStock = product.sizeOptions.reduce((acc, curr) => acc + (curr.stock || 0), 0);
      }
      updatedSizeOptions = [...product.sizeOptions];
    } else if (Array.isArray(product.sizeOptions) && product.sizeOptions.length > 0) {
      const diff = newStock - prevStock;
      if (product.sizeOptions[0]) {
        product.sizeOptions[0].stock = Math.max(0, (product.sizeOptions[0].stock || 0) + diff);
      }
      newStock = product.sizeOptions.reduce((acc, curr) => acc + (curr.stock || 0), 0);
      updatedSizeOptions = [...product.sizeOptions];
    }

    const updated = await this.quickEdit(
      productId,
      { stock: newStock, sizeOptions: updatedSizeOptions },
      adminName
    );
    if (!updated.success) {
      return { success: false, error: updated.error || "Failed to adjust stock." };
    }

    return {
      success: true,
      data: { currentStock: newStock, availableStock: newStock },
      message: `Stock successfully updated from ${prevStock} to ${newStock}.`,
    };
  },

  // 6. QUICK EDIT
  async quickEdit(
    productId: string,
    updates: {
      price?: number;
      mrp?: number;
      discount?: number;
      stock?: number;
      sizes?: string[];
      sizeOptions?: SizeOption[];
      color?: string;
      status?: Product["status"];
      newArrival?: boolean;
    },
    adminName: string = "Super Admin"
  ): Promise<ApiResponse<Product>> {
    const pRes = await this.getProduct(productId);
    if (!pRes.success || !pRes.data) {
      return { success: false, error: "Product not found" };
    }
    const product = pRes.data;

    if (updates.stock !== undefined && updates.stock < 0) {
      return { success: false, error: "Stock cannot be negative" };
    }
    if (updates.price !== undefined && updates.price <= 0) {
      return { success: false, error: "Selling price must be positive" };
    }
    if (updates.mrp !== undefined && updates.mrp <= 0) {
      return { success: false, error: "MRP must be positive" };
    }
    if (updates.discount !== undefined && (updates.discount < 0 || updates.discount > 100)) {
      return { success: false, error: "Discount must be between 0 and 100%" };
    }

    const nextMrp = updates.mrp !== undefined ? Number(updates.mrp) : Number(product.mrp || product.price || 0);
    let nextPrice = updates.price !== undefined ? Number(updates.price) : Number(product.price || 0);

    // If caller only supplied a bulk discount % off MRP (no explicit selling price), derive selling price from MRP
    if (updates.price === undefined && updates.discount !== undefined) {
      nextPrice = calculateSellingFromMrpDiscount(nextMrp, updates.discount);
    }

    const check = normalizePricing(nextMrp, nextPrice);
    if (check.isInvalid) {
      return { success: false, error: check.warnings.join(" ") };
    }

    product.price = check.price;
    product.mrp = check.mrp;
    product.discount = check.discountPercent;
    product.discountValue = check.discountPercent;
    product.discountType = "percentage";
    product.finalPrice = check.finalPrice;

    // Keep sizeOptions / productTypes in sync when quick-editing base price/MRP
    if (updates.sizeOptions !== undefined && Array.isArray(updates.sizeOptions)) {
      product.sizeOptions = updates.sizeOptions;
      product.sizes = updates.sizeOptions.map((s) => s.size);
    } else if (
      (updates.price !== undefined || updates.mrp !== undefined || updates.discount !== undefined) &&
      Array.isArray(product.sizeOptions) &&
      product.sizeOptions.length > 0
    ) {
      product.sizeOptions = product.sizeOptions.map((so) => ({
        ...so,
        price: check.price,
        mrp: check.mrp,
      }));
    }

    if (updates.stock !== undefined) {
      product.stock = Number(updates.stock);
      product.inStock = product.stock > 0;
      if (product.stock === 0 && product.status === "ACTIVE") product.status = "OUT OF STOCK";
      if (product.stock > 0 && product.status === "OUT OF STOCK") product.status = "ACTIVE";
    }
    if (updates.sizes !== undefined && Array.isArray(updates.sizes)) {
      product.sizes = updates.sizes;
    }
    if (updates.color !== undefined) {
      product.color = updates.color;
      product.colors = [updates.color];
    }
    if (updates.status !== undefined) {
      product.status = updates.status;
    }
    if (updates.newArrival !== undefined) {
      product.newArrival = updates.newArrival;
      product.isNew = updates.newArrival;
    }
    product.updatedAt = new Date().toISOString();

    const res = await apiFetch<Product>("/api/products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(product),
    });
    if (res.success && typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("nithi_products_updated"));
      try { localStorage.setItem("nithi_prod_version", Date.now().toString()); } catch (e) {}
    }
    return res;
  },

  // 7. DUPLICATE PRODUCT
  async duplicateProduct(productId: string, adminName: string = "Super Admin"): Promise<ApiResponse<Product>> {
    const pRes = await this.getProduct(productId);
    if (!pRes.success || !pRes.data) {
      return { success: false, error: "Source product not found" };
    }
    const original = pRes.data;

    const newId = `p${Date.now().toString().slice(-4)}`;
    const randomSuffix = Math.floor(100 + Math.random() * 900);
    const newCode = `${original.code}-COPY-${randomSuffix}`;
    const newSku = `${original.sku}-COPY-${randomSuffix}`;

    const duplicated: Product = {
      ...original,
      id: newId,
      name: `${original.name} (Copy)`,
      code: newCode,
      sku: newSku,
      stock: 0,
      inStock: false,
      status: "DRAFT",
      reviews: 0,
      rating: 5.0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      seo: {
        ...original.seo,
        title: `${original.name} (Copy) | Nithi Collection`,
        urlSlug: `${original.seo?.urlSlug || original.id}-copy-${randomSuffix}`,
      },
    };

    const res = await apiFetch<Product>("/api/products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(duplicated),
    });
    if (res.success && typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("nithi_products_updated"));
      try { localStorage.setItem("nithi_prod_version", Date.now().toString()); } catch (e) {}
    }
    return res;
  },

  // 8. DELETE / ARCHIVE PRODUCT
  async deleteProduct(
    productId: string,
    adminName: string = "Super Admin",
    extra?: { _id?: string; sku?: string; code?: string }
  ): Promise<ApiResponse<{ archived: boolean }>> {
    const trimmedId = String(productId || "").trim();
    if (!trimmedId && !extra?._id) {
      return { success: false, error: "Product identifier is required for deletion." };
    }

    const cleanId = encodeURIComponent(trimmedId || extra?._id || "");
    const deletePayload = {
      ids: [trimmedId, ...(extra?._id ? [extra._id] : []), ...(extra?.sku ? [extra.sku] : [])].filter(Boolean),
      id: trimmedId,
      _id: extra?._id,
      sku: extra?.sku,
      code: extra?.code,
    };

    let res: ApiResponse<any>;
    try {
      res = await apiFetch<any>(`/api/products/${cleanId}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(deletePayload),
      });
    } catch {
      res = { success: false, error: "Network error when requesting product deletion." };
    }

    // Fallback: If single product endpoint returns 404 or fails, call root DELETE /api/products
    if (!res.success) {
      try {
        const fallbackRes = await apiFetch<any>("/api/products", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(deletePayload),
        });
        if (fallbackRes.success) {
          res = fallbackRes;
        }
      } catch (err) {
        console.warn("Fallback delete failed:", err);
      }
    }

    if (res.success && typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("nithi_products_updated", { detail: { deletedId: trimmedId } }));
      try { localStorage.setItem("nithi_prod_version", Date.now().toString()); } catch (e) {}
    }
    return {
      success: res.success,
      data: { archived: false },
      message: res.message || (res.success ? "Product permanently removed from database." : res.error),
      error: res.error,
    };
  },

  // 8b. DELETE ALL PRODUCTS
  async deleteAllProducts(adminName: string = "Super Admin"): Promise<ApiResponse<{ count: number }>> {
    const res = await apiFetch<any>("/api/products?all=true", {
      method: "DELETE",
      body: JSON.stringify({ all: true }),
      headers: { "Content-Type": "application/json" },
    });
    if (res.success && typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("nithi_products_updated"));
      try { localStorage.setItem("nithi_prod_version", Date.now().toString()); } catch (e) {}
    }
    return {
      success: res.success,
      data: { count: res.data?.deletedCount || 0 },
      message: res.success
        ? res.message || `All products permanently deleted (${res.data?.deletedCount || 0} removed).`
        : undefined,
      error: res.error,
    };
  },

  // 8c. PURGE TRASH PERMANENTLY
  async purgeTrash(mode: "trash" | "all" = "trash"): Promise<ApiResponse<{ count: number }>> {
    const res = await apiFetch<any>("/api/admin/trash/purge", {
      method: "POST",
      body: JSON.stringify({ mode }),
      headers: { "Content-Type": "application/json" },
    });
    if (res.success && typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("nithi_products_updated"));
      try { localStorage.setItem("nithi_prod_version", Date.now().toString()); } catch (e) {}
    }
    return {
      success: res.success,
      data: { count: res.data?.deletedCount ?? res.data?.count ?? 0 },
      message: res.message || `${res.data?.deletedCount ?? 0} item(s) permanently deleted.`,
      error: res.error,
    };
  },

  // 8d. PURGE DATABASE & MEDIA (SETTINGS ACTION)
  async purgeDatabaseAndMedia(
    target: "both" | "products" | "images" | "orphaned_images"
  ): Promise<ApiResponse<{ deletedProducts: number; deletedMedia: number }>> {
    const res = await apiFetch<any>("/api/admin/purge", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ target }),
    });
    if (res.success && typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("nithi_products_updated"));
      try { localStorage.setItem("nithi_prod_version", Date.now().toString()); } catch (e) {}
    }
    return {
      success: res.success,
      data: res.data || { deletedProducts: 0, deletedMedia: 0 },
      message: res.message || (res.success ? "Purge executed successfully." : res.error),
      error: res.error,
    };
  },

  // 9. BULK ACTIONS
  async bulkUpdate(
    productIds: string[],
    action: "activate" | "deactivate" | "delete" | "discount" | "category",
    payload?: any,
    adminName: string = "Super Admin"
  ): Promise<ApiResponse<{ affected: number }>> {
    let affected = 0;
    if (action === "delete") {
      // Direct bulk delete in MongoDB
      const res = await apiFetch<any>("/api/products", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: productIds }),
      });
      if (res.success) {
        affected = res.data?.deletedCount ?? productIds.length;
      } else {
        // Fallback to sequential individual deletion
        for (const id of productIds) {
          const delRes = await this.deleteProduct(id, adminName);
          if (delRes.success) affected++;
        }
      }
    } else {
      for (const id of productIds) {
        const updates: any = {};
        if (action === "activate") updates.status = "ACTIVE";
        else if (action === "deactivate") updates.status = "DRAFT";
        else if (action === "discount" && typeof payload?.discount === "number") updates.discount = payload.discount;
        else if (action === "category" && typeof payload?.category === "string") updates.category = payload.category;

        const editRes = await this.quickEdit(id, updates, adminName);
        if (editRes.success) affected++;
      }
    }

    if (affected > 0 && typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("nithi_products_updated"));
      try { localStorage.setItem("nithi_prod_version", Date.now().toString()); } catch (e) {}
    }

    return {
      success: true,
      data: { affected },
      message: `Bulk operation applied to ${affected} products.`,
    };
  },

  // 10. SHIPPING & COD RULES
  async getShippingRules(): Promise<ShippingRule[]> {
    const res = await apiFetch<ShippingRule[]>("/api/shipping-rules");
    return res.success && Array.isArray(res.data) ? res.data : [];
  },
  async saveShippingRule(rule: ShippingRule, adminName: string = "Super Admin"): Promise<ApiResponse<ShippingRule>> {
    return apiFetch<ShippingRule>("/api/shipping-rules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(rule),
    });
  },
  async deleteShippingRule(id: string): Promise<ApiResponse<void>> {
    return apiFetch<void>(`/api/shipping-rules?id=${id}`, {
      method: "DELETE",
    });
  },

  async getCODRules(): Promise<CODRule[]> {
    const res = await apiFetch<{ codRules: CODRule[]; advanceRules: CODAdvanceRule[] }>("/api/cod-rules");
    return res.success && res.data?.codRules ? res.data.codRules : [];
  },
  async saveCODRule(rule: CODRule, adminName: string = "Super Admin"): Promise<ApiResponse<CODRule>> {
    return apiFetch<CODRule>("/api/cod-rules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...rule, type: "general" }),
    });
  },

  async getCODAdvanceRules(): Promise<CODAdvanceRule[]> {
    const res = await apiFetch<{ codRules: CODRule[]; advanceRules: CODAdvanceRule[] }>("/api/cod-rules");
    return res.success && res.data?.advanceRules ? res.data.advanceRules : [];
  },
  async saveCODAdvanceRule(rule: CODAdvanceRule, adminName: string = "Super Admin"): Promise<ApiResponse<CODAdvanceRule>> {
    return apiFetch<CODAdvanceRule>("/api/cod-rules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...rule, type: "advance" }),
    });
  },
  async deleteCODAdvanceRule(id: string): Promise<ApiResponse<void>> {
    return apiFetch<void>(`/api/cod-rules?id=${id}&type=advance`, {
      method: "DELETE",
    });
  },

  // 11. AUDIT LOGS
  async getAuditLogs(): Promise<AuditLog[]> {
    const res = await apiFetch<AuditLog[]>("/api/audit-logs");
    return res.success && Array.isArray(res.data) ? res.data : [];
  },
  async getAuditLogsWithMeta(targetType?: string): Promise<{
    success: boolean;
    data: AuditLog[];
    totalCount: number;
    filteredCount: number;
    error?: string;
  }> {
    const params = new URLSearchParams();
    if (targetType && targetType !== "all") params.set("targetType", targetType);
    const qs = params.toString() ? `?${params.toString()}` : "";
    const res = await apiFetch<AuditLog[]>(`/api/audit-logs${qs}`);
    const list = res.success && Array.isArray(res.data) ? res.data : [];
    const totalCount =
      typeof (res as any).totalCount === "number" ? (res as any).totalCount : list.length;
    const filteredCount =
      typeof (res as any).filteredCount === "number" ? (res as any).filteredCount : list.length;
    return {
      success: res.success,
      data: list,
      totalCount,
      filteredCount,
      error: res.error,
    };
  },
  async clearAuditLogs(
    confirmToken: string = "CONFIRM_CLEAR_AUDIT_LOGS"
  ): Promise<ApiResponse<{ count: number; totalCount: number }>> {
    const encoded = encodeURIComponent(confirmToken);
    const res = await apiFetch<{ deletedCount?: number; totalCount?: number }>(
      `/api/audit-logs?all=true&confirm=${encoded}`,
      {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ all: true, confirm: confirmToken }),
      }
    );
    return {
      success: res.success,
      data: {
        count: res.data?.deletedCount ?? 0,
        totalCount: res.data?.totalCount ?? 0,
      },
      message: res.success ? res.message || "Audit logs cleared successfully." : undefined,
      error: res.error || (!res.success ? "Failed to clear audit logs." : undefined),
    };
  },

  // 11b. RETURNS, EXCHANGES, REFUNDS & RESALES (Soft-Delete / Archive)
  async getReturns(options?: {
    view?: "active" | "archived" | "all";
    type?: ReturnRecordType | "ALL";
    search?: string;
  }): Promise<{
    success: boolean;
    data: ReturnRecord[];
    counts: ReturnCounts;
    error?: string;
  }> {
    const params = new URLSearchParams();
    params.set("view", options?.view || "active");
    if (options?.type && options.type !== "ALL") params.set("type", options.type);
    if (options?.search?.trim()) params.set("search", options.search.trim());
    const res = await apiFetch<ReturnRecord[]>(`/api/returns?${params.toString()}`);
    const counts: ReturnCounts = (res as any).counts || {
      active: 0,
      archived: 0,
      total: 0,
      totalAmountActive: 0,
      totalAmountArchived: 0,
      totalLedgerAmount: 0,
    };
    return {
      success: res.success,
      data: res.success && Array.isArray(res.data) ? res.data : [],
      counts,
      error: res.error,
    };
  },
  async createReturn(payload: {
    id?: string;
    type: ReturnRecordType;
    orderId: string;
    customer: string;
    product: string;
    reason?: string;
    amount?: number;
    status?: ReturnRecord["status"];
    notes?: string;
  }): Promise<ApiResponse<ReturnRecord> & { counts?: ReturnCounts }> {
    return apiFetch<ReturnRecord>("/api/returns", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }) as Promise<ApiResponse<ReturnRecord> & { counts?: ReturnCounts }>;
  },
  async updateReturn(
    id: string,
    updates: Partial<Pick<ReturnRecord, "status" | "type" | "reason" | "amount" | "notes">>
  ): Promise<ApiResponse<ReturnRecord> & { counts?: ReturnCounts }> {
    return apiFetch<ReturnRecord>("/api/returns", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...updates }),
    }) as Promise<ApiResponse<ReturnRecord> & { counts?: ReturnCounts }>;
  },
  async restoreReturn(id: string): Promise<ApiResponse<{ restoredCount: number; ids: string[] }> & { counts?: ReturnCounts }> {
    return apiFetch<{ restoredCount: number; ids: string[] }>("/api/returns", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action: "restore" }),
    }) as Promise<ApiResponse<{ restoredCount: number; ids: string[] }> & { counts?: ReturnCounts }>;
  },
  async softDeleteReturn(id: string): Promise<ApiResponse<{ archivedCount: number; ids: string[]; deletedAt: string | null }> & { softDeleted?: boolean; counts?: ReturnCounts }> {
    return apiFetch<{ archivedCount: number; ids: string[]; deletedAt: string | null }>(
      `/api/returns?id=${encodeURIComponent(id)}`,
      { method: "DELETE" }
    ) as Promise<ApiResponse<{ archivedCount: number; ids: string[]; deletedAt: string | null }> & { softDeleted?: boolean; counts?: ReturnCounts }>;
  },
  async softDeleteAllReturns(): Promise<ApiResponse<{ archivedCount: number; ids: string[]; deletedAt: string | null }> & { softDeleted?: boolean; counts?: ReturnCounts }> {
    return apiFetch<{ archivedCount: number; ids: string[]; deletedAt: string | null }>(
      "/api/returns?all=true",
      {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ all: true }),
      }
    ) as Promise<ApiResponse<{ archivedCount: number; ids: string[]; deletedAt: string | null }> & { softDeleted?: boolean; counts?: ReturnCounts }>;
  },

  // 11c. PAYMENTS & FINANCIAL SETTLEMENT (Soft-Delete / Archive)
  async getPayments(options?: {
    view?: "active" | "archived" | "all";
    method?: "all" | "upi" | "cod";
  }): Promise<{
    success: boolean;
    data: PaymentTransaction[];
    counts: PaymentCounts;
    error?: string;
  }> {
    const params = new URLSearchParams();
    params.set("view", options?.view || "active");
    if (options?.method && options.method !== "all") params.set("method", options.method);
    const res = await apiFetch<PaymentTransaction[]>(`/api/payments?${params.toString()}`);
    const counts: PaymentCounts = (res as any).counts || {
      active: 0,
      archived: 0,
      total: 0,
      totalActiveAmount: 0,
      totalArchivedAmount: 0,
      totalLedgerAmount: 0,
      totalSettled: 0,
      codAdvancesCollected: 0,
      pendingCodBalance: 0,
    };
    return {
      success: res.success,
      data: res.success && Array.isArray(res.data) ? res.data : [],
      counts,
      error: res.error,
    };
  },
  async createPayment(payload: {
    id?: string;
    orderId: string;
    customer: string;
    method: string;
    amount: number;
    status?: PaymentTransaction["status"];
    reference?: string;
    notes?: string;
  }): Promise<ApiResponse<PaymentTransaction> & { counts?: PaymentCounts }> {
    return apiFetch<PaymentTransaction>("/api/payments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }) as Promise<ApiResponse<PaymentTransaction> & { counts?: PaymentCounts }>;
  },
  async restorePayment(id: string): Promise<ApiResponse<PaymentTransaction> & { counts?: PaymentCounts }> {
    return apiFetch<PaymentTransaction>("/api/payments", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action: "restore" }),
    }) as Promise<ApiResponse<PaymentTransaction> & { counts?: PaymentCounts }>;
  },
  async softDeletePayment(id: string): Promise<ApiResponse<{ archivedCount: number; ids: string[]; deletedAt: string | null }> & { softDeleted?: boolean; counts?: PaymentCounts }> {
    return apiFetch<{ archivedCount: number; ids: string[]; deletedAt: string | null }>(
      `/api/payments?id=${encodeURIComponent(id)}`,
      { method: "DELETE" }
    ) as Promise<ApiResponse<{ archivedCount: number; ids: string[]; deletedAt: string | null }> & { softDeleted?: boolean; counts?: PaymentCounts }>;
  },
  async softDeleteAllPayments(): Promise<ApiResponse<{ archivedCount: number; ids: string[]; deletedAt: string | null }> & { softDeleted?: boolean; counts?: PaymentCounts }> {
    return apiFetch<{ archivedCount: number; ids: string[]; deletedAt: string | null }>(
      "/api/payments?all=true",
      {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ all: true }),
      }
    ) as Promise<ApiResponse<{ archivedCount: number; ids: string[]; deletedAt: string | null }> & { softDeleted?: boolean; counts?: PaymentCounts }>;
  },

  // 12. VARIANTS
  async getVariants(productId: string): Promise<ProductVariant[]> {
    const p = await this.getProduct(productId);
    return (p.success && p.data?.variants) || [];
  },
  async saveVariants(productId: string, variants: ProductVariant[]): Promise<ApiResponse<ProductVariant[]>> {
    const pRes = await this.getProduct(productId);
    if (!pRes.success || !pRes.data) return { success: false, error: "Product not found" };
    const product = pRes.data;
    product.variants = variants;
    const saveRes = await this.saveProduct(product);
    return {
      success: saveRes.success,
      data: variants,
      message: "Variants updated",
      error: saveRes.error,
    };
  },

  // 13. COMBOS
  async getComboOffers(): Promise<any[]> {
    const res = await apiFetch<any[]>("/api/combo-offers");
    return res.success && Array.isArray(res.data) ? res.data : [];
  },
  async saveComboOffer(combo: any, adminName: string = "Super Admin"): Promise<ApiResponse<any>> {
    return apiFetch<any>("/api/combo-offers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(combo),
    });
  },
  async deleteComboOffer(id: string): Promise<ApiResponse<void>> {
    return apiFetch<void>(`/api/combo-offers?id=${id}`, {
      method: "DELETE",
    });
  },
  async deleteAllComboOffers(): Promise<ApiResponse<{ count: number }>> {
    const res = await apiFetch<any>("/api/combo-offers?all=true", {
      method: "DELETE",
    });
    return {
      success: res.success,
      data: { count: res.data?.deletedCount || 0 },
      message: res.message || "All combo offers deleted successfully.",
      error: res.error,
    };
  },

  // 14. ORDERS
  async getOrders(status?: string, search?: string): Promise<OrderRecord[]> {
    const params = new URLSearchParams();
    if (status && status !== "All") params.set("status", status);
    if (search) params.set("search", search);
    const query = params.toString() ? `?${params.toString()}` : "";
    const res = await apiFetch<OrderRecord[]>(`/api/orders${query}`);
    return res.success && Array.isArray(res.data) ? res.data : [];
  },
  async updateOrderTracking(
    orderId: string,
    data: {
      orderStatus?: string;
      status?: string;
      courierName?: string;
      trackingId?: string;
      dispatchDate?: string;
      paymentStatus?: string;
      notes?: string;
    }
  ): Promise<ApiResponse<any>> {
    const payload = {
      ...data,
      orderStatus: data.orderStatus || data.status,
    };
    return apiFetch(`/api/orders/${orderId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  },
  async updateOrderStatus(orderId: string, orderStatus: string, notes?: string): Promise<ApiResponse<any>> {
    return this.updateOrderTracking(orderId, { orderStatus, notes });
  },
  async deleteOrder(orderId: string): Promise<ApiResponse<void>> {
    return apiFetch<void>(`/api/orders?orderId=${encodeURIComponent(orderId)}`, {
      method: "DELETE",
    });
  },
  async deleteAllOrders(): Promise<ApiResponse<{ count: number }>> {
    const res = await apiFetch<any>("/api/orders?all=true", {
      method: "DELETE",
    });
    return {
      success: res.success,
      data: { count: res.data?.deletedCount || 0 },
      message: res.message || "All orders deleted successfully.",
      error: res.error,
    };
  },

  // 15. CATEGORIES
  async getCategories(all: boolean = true): Promise<Category[]> {
    const res = await apiFetch<Category[]>(`/api/categories${all ? "?all=true" : ""}`);
    return res.success && Array.isArray(res.data) ? res.data : [];
  },
  async saveCategory(category: Partial<Category>): Promise<ApiResponse<Category>> {
    const res = await apiFetch<Category>("/api/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(category),
    });
    if (res.success && typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("nithi_categories_updated"));
      try {
        localStorage.setItem("nithi_cat_version", Date.now().toString());
      } catch (e) {}
    }
    return res;
  },
  async reorderCategories(orders: { id: string; priority: number }[]): Promise<ApiResponse<{ modifiedCount: number }>> {
    const res = await apiFetch<any>("/api/categories/reorder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orders }),
    });
    if (res.success && typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("nithi_categories_updated"));
      try {
        localStorage.setItem("nithi_cat_version", Date.now().toString());
      } catch (e) {}
    }
    return res;
  },
  async deleteCategory(id: string): Promise<ApiResponse<void>> {
    try {
      const { deleteCategoryFromClientCache } = await import("./storefront");
      deleteCategoryFromClientCache(id);
    } catch (e) {}

    const res = await apiFetch<void>(`/api/categories/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("nithi_categories_updated", { detail: { deletedId: id } }));
      try {
        localStorage.setItem("nithi_cat_version", Date.now().toString());
      } catch (e) {}
    }
    return res;
  },
  async deleteAllCategories(): Promise<ApiResponse<{ count: number }>> {
    const res = await apiFetch<any>("/api/categories?all=true", {
      method: "DELETE",
    });
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("nithi_categories_updated"));
      try {
        localStorage.setItem("nithi_cat_version", Date.now().toString());
      } catch (e) {}
    }
    return {
      success: res.success,
      data: { count: res.data?.deletedCount || 0 },
      message: res.message || "All categories deleted successfully.",
      error: res.error,
    };
  },

  // 16. CUSTOMERS
  async getCustomers(search?: string): Promise<any[]> {
    const query = search ? `?search=${encodeURIComponent(search)}` : "";
    const res = await apiFetch<any[]>(`/api/customers${query}`);
    return res.success && Array.isArray(res.data) ? res.data : [];
  },
  async deleteCustomer(customerId: string): Promise<ApiResponse<void>> {
    return apiFetch<void>(`/api/customers?customerId=${encodeURIComponent(customerId)}`, {
      method: "DELETE",
    });
  },
  async deleteAllCustomers(): Promise<ApiResponse<{ count: number }>> {
    const res = await apiFetch<any>("/api/customers?all=true", {
      method: "DELETE",
    });
    return {
      success: res.success,
      data: { count: res.data?.deletedCount || 0 },
      message: res.message || "All customers deleted successfully.",
      error: res.error,
    };
  },
  async assignCustomerGift(payload: {
    customerId: string;
    title: string;
    description?: string;
    couponCode?: string;
    value?: number;
    notes?: string;
    creditPointsToAdd?: number;
  }): Promise<ApiResponse<any>> {
    return apiFetch<any>("/api/customers/gift", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  },
  async removeCustomerGift(customerId: string, giftId: string): Promise<ApiResponse<any>> {
    return apiFetch<any>(`/api/customers/gift?customerId=${encodeURIComponent(customerId)}&giftId=${encodeURIComponent(giftId)}`, {
      method: "DELETE",
    });
  },

  // 17. INVENTORY TRANSACTIONS
  async getInventoryTransactions(): Promise<InventoryTransaction[]> {
    const res = await apiFetch<InventoryTransaction[]>("/api/inventory");
    return res.success && Array.isArray(res.data) ? res.data : [];
  },

  // 18. BOOKINGS
  async getBookings(): Promise<any[]> {
    const res = await apiFetch<any[]>("/api/bookings");
    return res.success && Array.isArray(res.data) ? res.data : [];
  },
  async deleteBooking(bookingId: string): Promise<ApiResponse<void>> {
    return apiFetch<void>(`/api/bookings?bookingId=${encodeURIComponent(bookingId)}`, {
      method: "DELETE",
    });
  },
  async deleteAllBookings(): Promise<ApiResponse<{ count: number }>> {
    const res = await apiFetch<any>("/api/bookings?all=true", {
      method: "DELETE",
    });
    return {
      success: res.success,
      data: { count: res.data?.deletedCount || 0 },
      message: res.message || "All bookings deleted successfully.",
      error: res.error,
    };
  },
};
