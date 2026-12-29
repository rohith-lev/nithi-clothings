import { useState, useMemo } from "react";
import { Link } from "react-router";
import { useCart } from "../store/cart";
import type { Product } from "../types/store";
import { resolveProductPricing } from "../lib/pricing";
import QuickViewModal from "./QuickViewModal";

interface Props {
  product: Product;
}

export default function ProductCard({ product }: Props) {
  const { state, dispatch } = useCart();
  const [quickViewOpen, setQuickViewOpen] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [wishlistAnimate, setWishlistAnimate] = useState(false);
  const [addedToast, setAddedToast] = useState(false);

  const isWishlisted = state.wishlist.includes(product.id);

  const FALLBACK_PRODUCT_IMG = "https://images.unsplash.com/photo-1610030469983-98e550d6193c?w=600&fit=crop";

  // Filter and sanitize gallery images to eliminate blank/broken images
  const cleanImages = useMemo(() => {
    const rawList = [
      product.coverImage,
      ...(product.images || []),
    ];
    const valid = rawList
      .filter((img): img is string => typeof img === "string" && img.trim().length > 0)
      .filter((img) => !img.startsWith("blob:") && !img.includes("__LOCAL_") && img !== "null" && img !== "undefined" && img !== "[object Object]");
    const unique = Array.from(new Set(valid));
    return unique.length > 0 ? unique : [FALLBACK_PRODUCT_IMG];
  }, [product]);

  // Primary and secondary images
  const primaryImage = cleanImages[0] || FALLBACK_PRODUCT_IMG;
  const secondaryImage = cleanImages.length > 1 ? cleanImages[1] : null;

  // Active Size Option & authoritative pricing (never invert MRP/sellingPrice or double-discount)
  const activeSizeOpt = product.sizeOptions && product.sizeOptions.length > 0 ? product.sizeOptions[0] : undefined;
  const pricing = resolveProductPricing(product, {
    selectedSize: activeSizeOpt?.size,
  });
  const effectiveFinalPrice = pricing.sellingPrice;
  const basePrice = pricing.mrp;
  const hasDiscount = pricing.hasDiscount;
  const discountPercent = pricing.discountPercent;
  const sizeStock = activeSizeOpt ? Number(activeSizeOpt.stock) : Number(product.stock || 0);
  const isOutOfStock = (product && product.status === "OUT OF STOCK") || (sizeStock <= 0 && (product.stock || 0) <= 0);

  const soldCount = Math.max(0, Number(product.soldQuantity || 0));
  const boughtLabel =
    soldCount >= 1000
      ? `${(soldCount / 1000).toFixed(1).replace(/\.0$/, "")}k+ bought`
      : soldCount > 0
        ? `${soldCount}+ bought`
        : "";

  const handleAddToCart = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (isOutOfStock) return;

    const finalSize =
      (product.sizes && product.sizes[0]) ||
      (product.sizeOptions && product.sizeOptions[0]?.size) ||
      "Free Size";
    const finalColor =
      (product.colors && product.colors[0]) || product.color || "Standard";

    dispatch({
      type: "ADD_TO_CART",
      payload: {
        product: {
          ...product,
          price: effectiveFinalPrice,
          mrp: basePrice,
        },
        quantity: 1,
        selectedColor: finalColor,
        selectedSize: finalSize,
        unitPrice: effectiveFinalPrice,
        mrp: basePrice,
        colorImage: primaryImage,
        stock: sizeStock > 0 ? sizeStock : (product.stock || 50),
      },
    });

    setAddedToast(true);
    setTimeout(() => setAddedToast(false), 2000);
  };

  const handleToggleWishlist = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setWishlistAnimate(true);
    setTimeout(() => setWishlistAnimate(false), 500);
    dispatch({ type: "TOGGLE_WISHLIST", payload: product.id });
  };

  const handleOpenQuickView = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setQuickViewOpen(true);
  };

  return (
    <>
      <div
        className="group relative flex flex-col overflow-hidden rounded-2xl bg-[#FFFFFF] font-body transition-all duration-300 hover:shadow-[0_0_22px_rgba(201,162,39,0.22)]"
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
      >
        {/* Added Toast Pill */}
        {addedToast && (
          <div className="animate-fade-in absolute inset-x-3 top-3 z-30 rounded-xl bg-[#064E3B] px-3 py-2 text-center text-[11px] font-bold uppercase tracking-wider text-[#FAF8F1] shadow-lg border border-[#C9A227]">
            ✓ Added to Bag
          </div>
        )}

        {/* Larger Image Container Filling Frame Cleanly */}
        <div className="relative block aspect-[3/4] sm:aspect-[3/4] overflow-hidden rounded-t-2xl bg-[#FAF8F5] select-none">
          {/* Direct Product Link for entire image area */}
          <Link
            to={`/product/${product.id}`}
            className="absolute inset-0 z-0 block cursor-pointer"
            aria-label={product.name}
          >
            {/* Primary Image */}
            <img
              src={primaryImage}
              alt={`${product.name} - Pure Cotton Nighty Nithi Collections`}
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src = FALLBACK_PRODUCT_IMG;
              }}
              className={`absolute inset-0 h-full w-full object-cover object-top transition-opacity duration-300 ease-out ${secondaryImage && isHovered ? "opacity-0" : "opacity-100"
                }`}
              loading="lazy"
            />

            {/* Secondary Image on Hover (desktop only) */}
            {secondaryImage && (
              <img
                src={secondaryImage}
                alt={`${product.name} Fabric Detail - Nithi Collections`}
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).style.display = "none";
                }}
                className={`absolute inset-0 h-full w-full object-cover object-top transition-opacity duration-300 ease-out ${isHovered ? "opacity-100" : "opacity-0"
                  }`}
                loading="lazy"
              />
            )}
          </Link>

          {/* High-Contrast Discount Badge on Product Image Top-Left */}
          {hasDiscount && discountPercent > 0 && !isOutOfStock && (
            <span className="absolute left-2.5 top-2.5 sm:left-3 sm:top-3 z-10 inline-flex items-center rounded-md bg-[#8B1E24] border border-white/25 px-2 py-0.5 font-sans text-[11px] sm:text-xs font-bold tracking-tight text-white shadow-[0_2px_8px_rgba(0,0,0,0.28)] tabular-nums">
              -{discountPercent}%
            </span>
          )}

          {/* Plain Heart-Shaped Like Button (no circular wrapper) */}
          <button
            type="button"
            onClick={handleToggleWishlist}
            className={`absolute right-2.5 top-2.5 sm:right-3.5 sm:top-3.5 z-10 transition-transform duration-200 hover:scale-125 cursor-pointer ${wishlistAnimate ? "animate-heart-pop" : ""
              } ${isWishlisted
                ? "text-rose-600 drop-shadow-[0_2px_4px_rgba(0,0,0,0.35)]"
                : "text-white/95 hover:text-rose-500 drop-shadow-[0_2px_4px_rgba(0,0,0,0.55)]"
              }`}
            aria-label="Wishlist"
            title={isWishlisted ? "Remove from wishlist" : "Add to wishlist"}
          >
            <svg
              className="h-5 w-5 sm:h-6 sm:w-6 transition-transform duration-200"
              fill={isWishlisted ? "currentColor" : "rgba(0,0,0,0.2)"}
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"
              />
            </svg>
          </button>

          {/* Quick View Button on Hover */}
          <div className="absolute inset-x-3 bottom-3 z-10 hidden opacity-0 transition-all duration-300 group-hover:opacity-100 sm:block">
            <button
              type="button"
              onClick={handleOpenQuickView}
              className="w-full rounded-xl border border-[#E8E2D5] bg-[#FFFFFF]/95 py-2 font-button text-[11px] font-semibold tracking-[0.04em] text-[#171A18] shadow-md transition-all hover:bg-[#064E3B] hover:text-[#FAF8F1] hover:border-[#064E3B] cursor-pointer"
            >
              Quick View
            </button>
          </div>

          {/* Out of Stock Overlay */}
          {isOutOfStock && (
            <Link
              to={`/product/${product.id}`}
              className="absolute inset-0 z-[5] flex items-center justify-center bg-white/80 backdrop-blur-[1px] cursor-pointer"
            >
              <span className="rounded-full bg-slate-900 px-3.5 py-1 font-sans text-[10px] font-medium uppercase tracking-[0.12em] text-white shadow-md">
                Out of Stock
              </span>
            </Link>
          )}
        </div>

        {/* Product Details & Bottom Bar */}
        <div className="flex flex-col justify-between flex-1 bg-[#FFFFFF] p-2.5 sm:p-3 rounded-b-2xl font-body border-t border-slate-100">
          <div className="mb-1.5">
            {/* Stock Status + Quick View Trigger */}
            <div className="flex items-center justify-between gap-1.5 mb-1.5">
              {isOutOfStock ? (
                <span className="inline-flex items-center text-[10px] font-bold text-rose-800 bg-rose-100 border border-rose-300 px-1.5 py-0.5 rounded-md whitespace-nowrap">
                  Sold Out
                </span>
              ) : sizeStock > 0 && sizeStock <= 5 ? (
                <span className="inline-flex items-center text-[10px] font-bold text-amber-900 bg-amber-100 border border-amber-300 px-1.5 py-0.5 rounded-md whitespace-nowrap tabular-nums">
                  Only {sizeStock} left
                </span>
              ) : (
                <span className="inline-flex items-center text-[10px] font-semibold text-[#1B4332] bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-md whitespace-nowrap">
                  In Stock
                </span>
              )}

              <button
                type="button"
                onClick={handleOpenQuickView}
                className="sm:hidden shrink-0 text-[10px] font-semibold text-[#1B4332] underline underline-offset-2 cursor-pointer"
              >
                Quick View
              </button>
            </div>

            <Link to={`/product/${product.id}`} className="block group/title cursor-pointer">
              <h3 className="font-product line-clamp-2 text-[13px] sm:text-[15px] font-semibold leading-snug text-[#171A18] transition-colors group-hover/title:text-[#1B4332] tracking-[-0.01em]">
                {product.name}
              </h3>
            </Link>

            {boughtLabel && (
              <p className="mt-1 text-[10px] sm:text-[11px] font-medium text-[#5C635E]">
                {boughtLabel}
              </p>
            )}
          </div>

          {/* Bottom Row: Price & MRP + Add to Cart */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-1.5 pt-2 border-t border-slate-100 mt-auto">
            {/* Price Hierarchy */}
            <Link to={`/product/${product.id}`} className="flex items-baseline gap-1.5 cursor-pointer min-w-0 flex-wrap">
              <span className="font-price text-[15px] sm:text-base font-extrabold text-[#1B4332] tracking-[-0.02em] whitespace-nowrap tabular-nums">
                ₹{effectiveFinalPrice.toLocaleString("en-IN")}
              </span>
              {hasDiscount && (
                <span className="font-price text-[11px] font-medium text-slate-500 line-through whitespace-nowrap tabular-nums">
                  ₹{basePrice.toLocaleString("en-IN")}
                </span>
              )}
            </Link>

            {/* Add to Cart Button (Full-width on mobile, Right-aligned on desktop) */}
            <div className="w-full sm:w-auto shrink-0">
              <button
                type="button"
                onClick={handleAddToCart}
                disabled={isOutOfStock}
                className="w-full sm:w-auto py-1.5 sm:py-1 px-2.5 sm:px-3 rounded-lg bg-[#064E3B] hover:bg-[#0B3D2E] text-white font-button text-[10px] sm:text-[11px] font-semibold tracking-[0.02em] transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed shadow-2xs hover:shadow-xs cursor-pointer flex items-center justify-center gap-1"
              >
                <span>🛒</span>
                <span>{isOutOfStock ? "Out of Stock" : "Add to Cart"}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Quick View Modal */}
      <QuickViewModal
        product={product}
        isOpen={quickViewOpen}
        onClose={() => setQuickViewOpen(false)}
      />
    </>
  );
}
