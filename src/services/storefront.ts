import { useState, useEffect, useCallback } from "react";
import type { Product, Category } from "../types/store";
import { normalizeProductPricingFields } from "../lib/pricing";

// Centralized reactive client-side category store
let cachedCategories: Category[] = [];
const categoryListeners = new Set<(cats: Category[]) => void>();

// Centralized reactive client-side product store
let cachedProducts: Product[] = [];
const productListeners = new Set<(prods: Product[]) => void>();

export function isCorsetOrSareeCorsetItem(text: string | null | undefined): boolean {
  if (!text) return false;
  const norm = text.toLowerCase().trim();
  if (/print(ed)?\s*(corset|cord\s*set)/i.test(norm)) return true;
  if (/saree\s*(corset|cord\s*set)/i.test(norm)) return true;
  if (/^corset$/i.test(norm) || /^corsets$/i.test(norm)) return true;
  return false;
}

function isPriyaItem(item: any): boolean {
  if (!item) return false;
  const str = `${item.id || ""} ${item.name || ""} ${item.code || ""} ${item.sku || ""} ${item.category || ""} ${item.subcategory || ""} ${item.slug || ""}`.toLowerCase();
  return str.includes("priya") || isCorsetOrSareeCorsetItem(item.name) || isCorsetOrSareeCorsetItem(item.slug);
}

export function deleteCategoryFromClientCache(targetIdOrName: string) {
  if (!targetIdOrName) return;
  const cleanTarget = targetIdOrName.toLowerCase().trim();
  const cleanClean = cleanTarget.replace(/[^a-z0-9]/g, "");

  cachedCategories = cachedCategories.filter((c) => {
    if (!c || isPriyaItem(c)) return false;
    const cId = (c.id || "").toLowerCase().trim();
    const cSlug = (c.slug || "").toLowerCase().trim();
    const cName = (c.name || "").toLowerCase().trim();
    const cClean = cName.replace(/[^a-z0-9]/g, "");

    return (
      cId !== cleanTarget &&
      cSlug !== cleanTarget &&
      cName !== cleanTarget &&
      cClean !== cleanClean &&
      c.id !== targetIdOrName &&
      (c as any)._id !== targetIdOrName
    );
  });

  categoryListeners.forEach((listener) => listener([...cachedCategories]));
}

export function deleteProductFromClientCache(targetIdOrName: string) {
  if (!targetIdOrName) return;
  const cleanTarget = targetIdOrName.toLowerCase().trim();

  cachedProducts = cachedProducts.filter((p) => {
    if (!p || isPriyaItem(p)) return false;
    const pId = (p.id || "").toLowerCase().trim();
    const pCode = (p.code || "").toLowerCase().trim();
    const pSku = (p.sku || "").toLowerCase().trim();
    const pName = (p.name || "").toLowerCase().trim();

    return (
      pId !== cleanTarget &&
      pCode !== cleanTarget &&
      pSku !== cleanTarget &&
      pName !== cleanTarget &&
      (p as any)._id !== targetIdOrName
    );
  });

  productListeners.forEach((listener) => listener([...cachedProducts]));
}

export function updateClientCategories(newCategories: Category[]) {
  cachedCategories = (newCategories || []).filter((c) => !isPriyaItem(c));
  categoryListeners.forEach((listener) => listener([...cachedCategories]));
}

let _cleanFetch: typeof fetch | null = null;
function getCleanFetch(): typeof fetch {
  if (typeof window === "undefined") return fetch;
  if (_cleanFetch) return _cleanFetch;

  try {
    // Extract clean un-hijacked native fetch from a temporary iframe
    // to bypass browser extensions (such as Instant Data Scraper) that corrupt window.fetch
    const iframe = document.createElement("iframe");
    iframe.style.display = "none";
    document.documentElement.appendChild(iframe);
    const nativeFetch = iframe.contentWindow?.fetch;
    document.documentElement.removeChild(iframe);
    if (typeof nativeFetch === "function") {
      _cleanFetch = nativeFetch.bind(window);
      return _cleanFetch;
    }
  } catch {
    // Fallback if iframe access is restricted
  }

  _cleanFetch = window.fetch ? window.fetch.bind(window) : fetch;
  return _cleanFetch;
}

async function safeJsonFetch<T = any>(url: string): Promise<T | null> {
  try {
    const fetchFn = getCleanFetch();
    const res = await fetchFn(url, {
      headers: { Accept: "application/json" },
      cache: "no-store",
    }).catch(() => null);

    if (!res || !res.ok) {
      return null;
    }
    const contentType = res.headers?.get("content-type") || "";
    if (!contentType.includes("application/json")) {
      return null;
    }
    const text = await res.text().catch(() => null);
    if (!text) return null;
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

export function useStoreCategories() {
  const [categories, setCategories] = useState<Category[]>(() => {
    return cachedCategories.filter((c) => !isPriyaItem(c));
  });

  const fetchCategories = useCallback(async () => {
    try {
      const data = await safeJsonFetch<{ success?: boolean; data?: Category[] }>("/api/categories?activeOnly=true");
      if (data && data.success && Array.isArray(data.data)) {
        // Deduplicate by slug or id and ensure only active categories
        const seen = new Set<string>();
        const uniqueCats: Category[] = [];
        for (const cat of data.data) {
          if (!cat || cat.isActive === false || isPriyaItem(cat)) continue;
          const key = (cat.slug || cat.id || cat.name || "").toLowerCase().trim();
          if (key && !seen.has(key)) {
            seen.add(key);
            const cleanSubs = Array.isArray(cat.subcategories)
              ? cat.subcategories.filter((s: any) => !isCorsetOrSareeCorsetItem(typeof s === "string" ? s : s?.name))
              : [];
            uniqueCats.push({
              ...cat,
              subcategories: cleanSubs,
            });
          }
        }
        // Admin-defined display order takes precedence: priority asc, then name
        uniqueCats.sort(
          (a, b) => {
            const pA = Number(a.priority ?? 0) || 0;
            const pB = Number(b.priority ?? 0) || 0;
            if (pA !== pB) return pA - pB;
            return String(a.name || "").localeCompare(String(b.name || ""));
          }
        );
        cachedCategories = uniqueCats;
        categoryListeners.forEach((listener) => listener([...uniqueCats]));
      }
    } catch {
      // Silently ignore transient network or extension glitches
    }
  }, []);

  useEffect(() => {
    const handleUpdate = (updated: Category[]) => {
      setCategories(updated.filter((c) => !isPriyaItem(c)));
    };
    categoryListeners.add(handleUpdate);

    fetchCategories();

    // Event listeners for cross-component and cross-tab synchronization
    const handleCategoryEvent = (e: any) => {
      if (e?.detail?.deletedId) {
        deleteCategoryFromClientCache(e.detail.deletedId);
      } else {
        fetchCategories();
      }
    };

    window.addEventListener("focus", fetchCategories);
    window.addEventListener("nithi_categories_updated", handleCategoryEvent);
    window.addEventListener("storage", fetchCategories);

    // Periodic sync interval (every 30 seconds when tab is active)
    const interval = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        fetchCategories();
      }
    }, 30000);

    return () => {
      categoryListeners.delete(handleUpdate);
      window.removeEventListener("focus", fetchCategories);
      window.removeEventListener("nithi_categories_updated", handleCategoryEvent);
      window.removeEventListener("storage", fetchCategories);
      clearInterval(interval);
    };
  }, [fetchCategories]);

  return categories;
}

export function useStoreProducts() {
  const [products, setProducts] = useState<Product[]>(() => {
    return cachedProducts.filter((p) => !isPriyaItem(p));
  });

  const fetchProducts = useCallback(async () => {
    try {
      const data = await safeJsonFetch<{ success?: boolean; data?: Product[] }>("/api/products?activeOnly=true");
      if (data && data.success && Array.isArray(data.data)) {
        const clean = data.data
          .filter((p: Product) => p && !isPriyaItem(p))
          .map((p: Product) => normalizeProductPricingFields(p));
        cachedProducts = clean;
        setProducts(clean);
        productListeners.forEach((listener) => listener([...clean]));
      }
    } catch {
      // Silently ignore transient network or extension glitches
    }
  }, []);

  useEffect(() => {
    const handleProductListener = (updated: Product[]) => {
      setProducts(updated.filter((p) => !isPriyaItem(p)));
    };
    productListeners.add(handleProductListener);

    fetchProducts();
    const handleProductUpdate = (e: any) => {
      if (e?.detail?.deletedId) {
        deleteProductFromClientCache(e.detail.deletedId);
      } else {
        fetchProducts();
      }
    };

    window.addEventListener("focus", fetchProducts);
    window.addEventListener("nithi_products_updated", handleProductUpdate);
    window.addEventListener("storage", fetchProducts);

    // Periodic sync interval (every 30 seconds when tab is active)
    const interval = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        fetchProducts();
      }
    }, 30000);

    return () => {
      productListeners.delete(handleProductListener);
      window.removeEventListener("focus", fetchProducts);
      window.removeEventListener("nithi_products_updated", handleProductUpdate);
      window.removeEventListener("storage", fetchProducts);
      clearInterval(interval);
    };
  }, [fetchProducts]);

  return products;
}

export function useStoreProduct(id?: string) {
  const findLocal = (searchId?: string): Product | undefined => {
    if (!searchId) return undefined;
    const clean = searchId.toLowerCase().trim();
    if (clean.includes("priya")) return undefined;
    return cachedProducts.find(
      (p) =>
        !isPriyaItem(p) &&
        ((p.id && p.id.toLowerCase() === clean) ||
          (p.code && p.code.toLowerCase() === clean) ||
          (p.sku && p.sku.toLowerCase() === clean) ||
          ((p as any)._id && String((p as any)._id).toLowerCase() === clean) ||
          (p.name && p.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") === clean))
    );
  };

  const [product, setProduct] = useState<Product | undefined>(() => findLocal(id));
  const [loading, setLoading] = useState<boolean>(!findLocal(id));

  const fetchProduct = useCallback(async () => {
    if (!id || id.toLowerCase().includes("priya")) {
      setProduct(undefined);
      setLoading(false);
      return;
    }
    const local = findLocal(id);
    if (local) {
      setProduct(local);
    }
    try {
      const data = await safeJsonFetch<{ success?: boolean; data?: Product }>(`/api/products/${encodeURIComponent(id)}`);
      if (data && data.success && data.data && !isPriyaItem(data.data)) {
        setProduct(normalizeProductPricingFields(data.data));
      } else if (!local) {
        const allData = await safeJsonFetch<{ success?: boolean; data?: any[] }>("/api/products?activeOnly=true");
        if (allData && allData.success && Array.isArray(allData.data)) {
          const clean = id.toLowerCase().trim();
          const matched = allData.data.find(
            (p: any) =>
              !isPriyaItem(p) &&
              ((p.id && p.id.toLowerCase() === clean) ||
                (p.code && p.code.toLowerCase() === clean) ||
                (p.sku && p.sku.toLowerCase() === clean) ||
                (p._id && String(p._id).toLowerCase() === clean) ||
                (p.name && p.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") === clean))
          );
          if (matched) setProduct(normalizeProductPricingFields(matched));
          else setProduct(undefined);
        }
      }
    } catch {
      // Ignore
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchProduct();
  }, [fetchProduct]);

  return { product, loading };
}
