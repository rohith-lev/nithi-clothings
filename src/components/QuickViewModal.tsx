import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router";
import type { Product } from "../types/store";
import { useCart } from "../store/cart";
import { resolveProductPricing } from "../lib/pricing";

interface QuickViewModalProps {
  product: Product;
  isOpen: boolean;
  onClose: () => void;
}

export default function QuickViewModal({ product, isOpen, onClose }: QuickViewModalProps) {
  const navigate = useNavigate();
  const { dispatch } = useCart();

  const [selectedSize, setSelectedSize] = useState("");
  const [selectedColor, setSelectedColor] = useState("");
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [addedAnimation, setAddedAnimation] = useState(false);
  const [isZoomed, setIsZoomed] = useState(false);
  const [zoomOrigin, setZoomOrigin] = useState({ x: 50, y: 50 });

  // Sync initial selections
  useEffect(() => {
    if (product) {
      setSelectedSize(
        (product.sizes && product.sizes[0]) ||
        (product.sizeOptions && product.sizeOptions[0]?.size) ||
        "Free Size"
      );
      setSelectedColor(
        (product.colorOptions && product.colorOptions[0]?.name) ||
        (product.colors && product.colors[0]) ||
        product.color ||
        "Standard"
      );
      setSelectedImageIndex(0);
      setQuantity(1);
      setAddedAnimation(false);
      setIsZoomed(false);
    }
  }, [product]);

  // Handle escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !product) return null;

  const FALLBACK_MODAL_IMG = "https://images.unsplash.com/photo-1610030469983-98e550d6193c?w=700&fit=crop";

  const galleryImages = [product.coverImage, ...(product.images || [])]
    .filter((img): img is string => typeof img === "string" && img.trim().length > 0)
    .filter((img) => !img.startsWith("blob:") && !img.includes("__LOCAL_") && img !== "null" && img !== "undefined" && img !== "[object Object]")
    .filter((img, idx, arr) => arr.indexOf(img) === idx);

  const cleanGallery = galleryImages.length > 0 ? galleryImages : [FALLBACK_MODAL_IMG];
  const safeIdx = selectedImageIndex >= 0 && selectedImageIndex < cleanGallery.length ? selectedImageIndex : 0;
  const activePhoto = cleanGallery[safeIdx] || cleanGallery[0] || FALLBACK_MODAL_IMG;

  const activeSizeOpt = product.sizeOptions?.find(
    (s) => s.size && s.size.toLowerCase() === selectedSize.toLowerCase()
  );

  const pricing = resolveProductPricing(product, { selectedSize });
  const effectivePrice = pricing.sellingPrice;
  const basePrice = pricing.mrp;
  const hasDiscount = pricing.hasDiscount;
  const dynamicDiscount = pricing.discountPercent;
  const sizeStock = activeSizeOpt ? Number(activeSizeOpt.stock) : Number(product.stock || 0);
  const isOutOfStock = (product && product.status === "OUT OF STOCK") || (sizeStock <= 0 && (product.stock || 0) <= 0);

  const availableColors = (() => {
    const seen = new Set<string>();
    const list: { name: string; hex?: string }[] = [];
    if (Array.isArray(product.colorOptions)) {
      for (const co of product.colorOptions) {
        if (co?.name && !seen.has(co.name.toLowerCase())) {
          seen.add(co.name.toLowerCase());
          list.push({ name: co.name, hex: co.hex });
        }
      }
    }
    if (Array.isArray(product.colors)) {
      for (const c of product.colors) {
        if (c && !seen.has(c.toLowerCase())) {
          seen.add(c.toLowerCase());
          list.push({ name: c });
        }
      }
    }
    return list;
  })();

  const handleAddToCart = () => {
    if (isOutOfStock) return;
    const finalSize = selectedSize || (product.sizes && product.sizes[0]) || (product.sizeOptions && product.sizeOptions[0]?.size) || "Free Size";
    const finalColor = selectedColor || (product.colors && product.colors[0]) || product.color || "Standard";

    dispatch({
      type: "ADD_TO_CART",
      payload: {
        product: {
          ...product,
          price: effectivePrice,
          mrp: basePrice,
        },
        quantity: Math.max(1, quantity),
        selectedColor: finalColor,
        selectedSize: finalSize,
        unitPrice: effectivePrice,
        mrp: basePrice,
        colorImage: activePhoto,
        stock: sizeStock > 0 ? sizeStock : (product.stock || 50),
      },
    });
    setAddedAnimation(true);
    setTimeout(() => {
      setAddedAnimation(false);
      onClose();
    }, 900);
  };

  const handleBuyNow = () => {
    if (isOutOfStock) return;
    const finalSize = selectedSize || (product.sizes && product.sizes[0]) || (product.sizeOptions && product.sizeOptions[0]?.size) || "Free Size";
    const finalColor = selectedColor || (product.colors && product.colors[0]) || product.color || "Standard";

    dispatch({
      type: "ADD_TO_CART",
      payload: {
        product: {
          ...product,
          price: effectivePrice,
          mrp: basePrice,
        },
        quantity: Math.max(1, quantity),
        selectedColor: finalColor,
        selectedSize: finalSize,
        unitPrice: effectivePrice,
        mrp: basePrice,
        colorImage: activePhoto,
        stock: sizeStock > 0 ? sizeStock : (product.stock || 50),
      },
    });
    onClose();
    navigate("/checkout");
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#171A18]/70 backdrop-blur-xs p-4 sm:p-6 font-body overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-3xl rounded-3xl border border-[#E8E2D5] bg-[#FAF8F1] p-6 sm:p-8 text-[#171A18] shadow-2xl animate-fade-in-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute right-5 top-5 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-[#FFFFFF] border border-[#E8E2D5] text-sm font-bold text-[#171A18] hover:bg-[#064E3B] hover:text-[#FAF8F1] transition-colors shadow-xs"
          aria-label="Close modal"
        >
          ✕
        </button>

        <div className="grid grid-cols-1 gap-5 sm:gap-6 sm:grid-cols-2 items-start">
          {/* Left: Image & Thumbnails (with interactive zoom) */}
          <div className="space-y-3">
            <div
              className="relative aspect-[4/5] sm:aspect-[3/4] overflow-hidden rounded-2xl border border-[#E8E2D5] bg-[#F3EFE3] shadow-xs cursor-zoom-in"
              onMouseEnter={() => setIsZoomed(true)}
              onMouseLeave={() => setIsZoomed(false)}
              onMouseMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const x = Math.min(100, Math.max(0, ((e.clientX - rect.left) / rect.width) * 100));
                const y = Math.min(100, Math.max(0, ((e.clientY - rect.top) / rect.height) * 100));
                setZoomOrigin({ x, y });
              }}
              onClick={() => setIsZoomed((z) => !z)}
            >
              <img
                src={activePhoto}
                alt={product.name}
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = FALLBACK_MODAL_IMG;
                }}
                style={{
                  transformOrigin: `${zoomOrigin.x}% ${zoomOrigin.y}%`,
                  transform: isZoomed ? "scale(1.85)" : "scale(1)",
                }}
                className="h-full w-full object-cover transition-transform duration-200 ease-out"
              />
              <span className="absolute right-3 bottom-3 rounded-full bg-black/55 px-2.5 py-0.5 text-[10px] font-semibold text-white pointer-events-none">
                {isZoomed ? "Tap to reset" : "Hover / tap to zoom"}
              </span>
              {/* Badges - Offer Badge Only */}
              {dynamicDiscount > 0 && (
                <div className="absolute left-3 top-3">
                  <span className="rounded-full bg-[#064E3B] px-3 py-1 text-[9px] font-bold uppercase tracking-wider text-[#FAF8F1] shadow-xs border border-[#C9A227]/40">
                    {dynamicDiscount}% OFF
                  </span>
                </div>
              )}
            </div>

            {/* Thumbnails */}
            {galleryImages.length > 1 && (
              <div className="flex gap-2.5 overflow-x-auto pb-1">
                {galleryImages.map((img, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setSelectedImageIndex(i)}
                    className={`aspect-[3/4] w-14 shrink-0 overflow-hidden rounded-xl border transition-all ${galleryImages[selectedImageIndex] === img
                      ? "border-[#064E3B] ring-2 ring-[#C9A227]"
                      : "border-[#E8E2D5] opacity-60 hover:opacity-100"
                      }`}
                  >
                    <img
                      src={img}
                      alt="thumb"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).src = FALLBACK_MODAL_IMG;
                      }}
                      className="h-full w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right: Info & Controls */}
          <div className="space-y-4">
            <div>
              <span className="font-nav text-[10px] font-medium uppercase tracking-[0.16em] text-[#C9A227]">
                {product.category || "Nithi Collection"}
              </span>
              <h2 className="font-product text-xl sm:text-2xl font-medium text-[#064E3B] leading-snug mt-1 tracking-[-0.01em]">
                {product.name}
              </h2>
              <p className="font-body text-[11px] text-[#5C635E] mt-0.5 tracking-wide">
                SKU: {product.sku || product.code}
              </p>
              {((product.shortDescription || "").trim() || (product.description || "").trim()) && (
                <p className="font-body text-xs text-[#5C635E] mt-2 leading-relaxed whitespace-pre-line line-clamp-3">
                  {(product.shortDescription || "").trim() || (product.description || "").trim()}
                </p>
              )}
            </div>

            {/* Pricing */}
            <div className="flex items-baseline gap-2.5 pb-2 border-b border-[#E8E2D5]">
              <span className="font-price text-2xl font-bold text-[#064E3B] tracking-[-0.02em]">
                ₹{(effectivePrice * quantity).toLocaleString("en-IN")}
              </span>
              {hasDiscount && (
                <span className="font-price text-xs text-[#5C635E] line-through font-normal">
                  ₹{(basePrice * quantity).toLocaleString("en-IN")}
                </span>
              )}
              {dynamicDiscount > 0 && (
                <span className="font-sans rounded-full bg-[#C9A227]/15 px-2.5 py-0.5 text-xs font-semibold text-[#A8811A]">
                  Save ₹{((basePrice - effectivePrice) * quantity).toLocaleString("en-IN")} ({dynamicDiscount}%)
                </span>
              )}
              {quantity > 1 && (
                <span className="font-sans text-[11px] font-medium text-stone-500 bg-stone-100 px-2 py-0.5 rounded">
                  ₹{effectivePrice} × {quantity}
                </span>
              )}
            </div>

            {/* Live Stock indicator */}
            <div>
              {isOutOfStock ? (
                <span className="inline-block rounded-full bg-rose-50 border border-rose-200 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-rose-700">
                  ⚠️ Out of Stock for {selectedSize} (0 left)
                </span>
              ) : sizeStock <= 5 ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-300 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-900">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                  ⚡ Only {sizeStock} Left in Stock for {selectedSize}!
                </span>
              ) : (
                <span className="inline-block text-[11px] font-medium text-emerald-700">
                  ✓ In Stock ({sizeStock} remaining for Size {selectedSize})
                </span>
              )}
            </div>

            {/* Colours (only when real colors exist) */}
            {availableColors.length > 1 && (
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#171A18] mb-1.5">
                  Colour: <span className="text-[#064E3B]">{selectedColor}</span>
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {availableColors.map((clr) => {
                    const isSel = selectedColor.toLowerCase() === clr.name.toLowerCase();
                    return (
                      <button
                        key={clr.name}
                        type="button"
                        onClick={() => setSelectedColor(clr.name)}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${isSel
                          ? "border-[#064E3B] bg-[#064E3B] text-white"
                          : "border-[#E8E2D5] bg-white text-[#171A18] hover:border-[#C9A227]"
                          }`}
                      >
                        {clr.hex && (
                          <span
                            className="w-3 h-3 rounded-full border border-black/20 shrink-0"
                            style={{ backgroundColor: clr.hex }}
                          />
                        )}
                        <span>{clr.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Sizes */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#171A18] mb-1.5">
                Size: <span className="text-[#064E3B] font-bold">{selectedSize}</span> {sizeStock > 0 ? `(${sizeStock} left)` : ""}
              </label>
              <div className="flex flex-wrap gap-1.5">
                {(product.sizeOptions && product.sizeOptions.length > 0
                  ? product.sizeOptions
                  : (product.sizes || ["Free Size"]).map((sz) => ({
                    size: sz,
                    price: product.price,
                    mrp: product.mrp,
                    stock: product.stock,
                  }))
                ).map((szOpt) => {
                  const szName = szOpt.size;
                  const isSelected = selectedSize.toLowerCase() === szName.toLowerCase();
                  const remaining = Number(szOpt.stock) ?? 0;
                  const isSoldOut = remaining <= 0;

                  return (
                    <button
                      key={szName}
                      type="button"
                      onClick={() => !isSoldOut && setSelectedSize(szName)}
                      disabled={isSoldOut}
                      className={`flex flex-col items-center justify-center rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all min-w-[55px] ${isSelected
                        ? "border-[#064E3B] bg-[#064E3B] text-[#FAF8F1] shadow-xs scale-105"
                        : isSoldOut
                          ? "border-stone-200 bg-stone-100 text-stone-400 opacity-60 cursor-not-allowed"
                          : "border-[#E8E2D5] bg-[#FFFFFF] text-[#171A18] hover:border-[#C9A227]"
                        }`}
                    >
                      <span className="flex items-center gap-1">
                        {szName} {isSelected && "✓"}
                      </span>
                      <span
                        className={`text-[9px] ${isSelected
                          ? "text-emerald-100"
                          : isSoldOut
                            ? "text-rose-500 line-through"
                            : remaining <= 5
                              ? "text-amber-700 font-bold"
                              : "text-stone-400"
                          }`}
                      >
                        {isSoldOut ? "Sold Out" : `${remaining} left`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quantity */}
            <div className="flex items-center gap-3">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#171A18]">
                Quantity:
              </span>
              <div className="flex items-center border border-[#E8E2D5] rounded-xl bg-[#FFFFFF] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setQuantity(Math.max(1, quantity - 1))}
                  className="px-3 py-1 text-xs font-bold text-[#171A18] hover:bg-[#F3EFE3]"
                >
                  −
                </button>
                <span className="px-3.5 py-1 text-xs font-semibold border-x border-[#E8E2D5]">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity(Math.min(product.stock || 10, quantity + 1))}
                  className="px-3 py-1 text-xs font-bold text-[#171A18] hover:bg-[#F3EFE3]"
                >
                  +
                </button>
              </div>
            </div>

            {/* Action Buttons (sticky on mobile inside modal) */}
            <div className="sticky bottom-0 bg-[#FAF8F1] sm:static space-y-2 pt-2 pb-1">
              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={handleAddToCart}
                  disabled={isOutOfStock}
                  className={`flex-1 rounded-xl py-3.5 text-xs font-bold uppercase tracking-wider transition-all shadow-md ${addedAnimation
                    ? "bg-[#C9A227] text-[#171A18]"
                    : "bg-[#064E3B] text-[#FAF8F1] hover:bg-[#0B3D2E] disabled:opacity-50 cursor-pointer"
                    }`}
                >
                  {addedAnimation ? "✓ Added to Bag!" : isOutOfStock ? "Out of Stock" : "Add to Bag"}
                </button>
                <button
                  type="button"
                  onClick={handleBuyNow}
                  disabled={isOutOfStock}
                  className="flex-1 rounded-xl bg-[#064E3B] py-3.5 text-xs font-bold uppercase tracking-wider text-white hover:bg-[#0B3D2E] transition-colors shadow-md disabled:opacity-50 cursor-pointer"
                >
                  Buy Now
                </button>
              </div>

              <div className="text-center pt-1">
                <Link
                  to={`/product/${product.id}`}
                  onClick={onClose}
                  className="text-xs font-semibold text-[#064E3B] underline underline-offset-4 hover:text-[#C9A227] transition-colors"
                >
                  View Full Product Details →
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
