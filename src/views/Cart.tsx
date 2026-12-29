import { Link, useNavigate } from "react-router";
import { useCart, getCartItemKey } from "../store/cart";
import { useState } from "react";
import SEO from "../components/SEO";
import { resolveProductPricing } from "../lib/pricing";

const indianStates = [
  "Tamil Nadu", "Andhra Pradesh", "Telangana", "Kerala", "Karnataka",
  "Maharashtra", "Delhi", "Gujarat", "Rajasthan", "West Bengal",
  "Uttar Pradesh", "Bihar", "Madhya Pradesh", "Odisha", "Punjab",
  "Haryana", "Assam", "Other",
];

export default function Cart() {
  const { state, dispatch, cartTotal, cartCount, cartMrpTotal } = useCart();
  const navigate = useNavigate();
  const [selectedState, setSelectedState] = useState("Tamil Nadu");

  const totalProductSavings = Math.max(0, cartMrpTotal - cartTotal);
  const taxableAmount = cartTotal;
  const cgst = Math.round(taxableAmount * 0.025);
  const sgst = Math.round(taxableAmount * 0.025);
  const totalTax = cgst + sgst;
  const grandTotal = taxableAmount + totalTax;

  if (state.items.length === 0) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center font-body bg-[#FAF8F1]">
        <SEO title="Shopping Bag" description="Review your Nithi Collections shopping bag and proceed to checkout." canonical="/cart" />
        <div className="text-center max-w-md p-8">
          <div className="text-6xl mb-4">🛍️</div>
          <h1 className="font-display text-2xl font-bold text-[#064E3B] mb-2">
            Your Shopping Bag is Empty
          </h1>
          <p className="text-xs text-[#5C635E] mb-6 leading-relaxed">
            Discover our authentic pure cotton nighties, elegant salwar sets, and handcrafted ensembles.
          </p>
          <Link
            to="/shop"
            className="inline-block rounded-xl bg-[#064E3B] px-8 py-3.5 text-xs font-bold uppercase tracking-[0.2em] text-[#FAF8F1] hover:bg-[#0B3D2E] transition-colors shadow-md"
          >
            Explore Collections
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 lg:px-8 py-6 font-body bg-[#FDFBF7]">
      <div className="flex items-center justify-between mb-4 sm:mb-5">
        <h1 className="font-collection text-2xl lg:text-3xl font-medium text-[#064E3B] tracking-[-0.015em]">
          Shopping Bag ({cartCount} {cartCount === 1 ? "Item" : "Items"})
        </h1>
        {state.items.length > 0 && (
          <button
            type="button"
            onClick={() => {
              if (window.confirm("Are you sure you want to remove all items from your bag?")) {
                dispatch({ type: "CLEAR_CART" });
              }
            }}
            className="text-xs font-semibold text-rose-600 hover:text-rose-800 hover:underline transition-colors flex items-center gap-1.5 cursor-pointer"
            title="Empty all items from bag"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
            <span>Clear Bag</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8 items-start">
        {/* Cart Items List */}
        <div className="lg:col-span-2 space-y-3">
          {state.items.map((item, idx) => {
            const itemKey = item.key || getCartItemKey(item.product.id, item.selectedColor, item.selectedSize);
            const itemImage =
              item.colorImage ||
              (item.product.colorImages && item.selectedColor && item.product.colorImages[item.selectedColor]) ||
              (item.product.colorOptions && item.product.colorOptions.find(c => c.name.toLowerCase() === item.selectedColor?.toLowerCase())?.image) ||
              item.product.coverImage ||
              item.product.images[0] ||
              "https://images.unsplash.com/photo-1610030469983-98e550d6193c?w=400";

            const resolvedPricing = resolveProductPricing(item.product, {
              selectedSize: item.selectedSize,
              selectedType: item.selectedType,
            });
            const unitPrice = item.unitPrice !== undefined ? item.unitPrice : resolvedPricing.sellingPrice;
            const itemTotal = unitPrice * item.quantity;
            const itemMrp = item.mrp !== undefined ? item.mrp : resolvedPricing.mrp;
            const hasItemDiscount = itemMrp > unitPrice;
            const itemDiscountPct = hasItemDiscount && itemMrp > 0 ? Math.round(((itemMrp - unitPrice) / itemMrp) * 100) : 0;
            const maxStock = (item.stock !== undefined && item.stock > 0) ? item.stock : 99;

            return (
              <div
                key={`${itemKey}__${idx}`}
                className="bg-[#FFFFFF] border border-[#E8E2D5] rounded-2xl p-3 sm:p-4 flex gap-3 sm:gap-4 shadow-xs transition-all hover:border-[#C9A227]/60"
              >
                <Link to={`/product/${item.product.id}`} className="shrink-0">
                  <div className="w-20 h-28 sm:w-24 sm:h-32 bg-[#F3EFE3] rounded-xl overflow-hidden shadow-2xs">
                    <img
                      src={itemImage}
                      alt={item.product.name}
                      className="w-full h-full object-cover hover:scale-105 transition-transform duration-500"
                    />
                  </div>
                </Link>

                <div className="flex-1 min-w-0 flex flex-col justify-between">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#C9A227]">
                        {item.product.category}
                      </span>
                      <Link to={`/product/${item.product.id}`}>
                        <h3 className="font-sans text-sm sm:text-base font-medium text-[#171A18] hover:text-[#064E3B] transition-colors line-clamp-2 mt-0.5 tracking-tight">
                          {item.product.name}
                        </h3>
                      </Link>
                      <p className="text-[10px] font-mono text-[#5C635E] mt-0.5">
                        {item.product.sku || item.product.code}
                      </p>

                      {/* Selected Size Tag */}
                      <div className="flex flex-wrap items-center gap-2 mt-2">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FAF8F1] border border-[#E8E2D5] text-xs font-semibold text-[#171A18]">
                          <span className="text-[#5C635E] text-[10px] uppercase font-bold">Size:</span>
                          <strong>{item.selectedSize || "Free Size"}</strong>
                        </span>
                        <span className="text-xs font-bold text-[#064E3B]">
                          ₹{unitPrice.toLocaleString("en-IN")} / unit
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => dispatch({ type: "REMOVE_FROM_CART", payload: itemKey })}
                      className="text-[#5C635E] hover:text-rose-600 transition-colors p-1"
                      title="Remove variant from bag"
                    >
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  </div>

                  <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-[#E8E2D5]/60">
                    <div className="flex items-center border border-[#E8E2D5] rounded-xl bg-[#FAF8F1] overflow-hidden">
                      <button
                        type="button"
                        onClick={() =>
                          item.quantity > 1
                            ? dispatch({
                              type: "UPDATE_QUANTITY",
                              payload: { key: itemKey, quantity: item.quantity - 1 },
                            })
                            : dispatch({ type: "REMOVE_FROM_CART", payload: itemKey })
                        }
                        className="w-7 h-7 flex items-center justify-center text-xs font-bold text-[#171A18] hover:bg-[#F3EFE3]"
                      >
                        −
                      </button>
                      <span className="w-9 h-7 flex items-center justify-center text-xs font-semibold border-x border-[#E8E2D5] text-[#171A18]">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          dispatch({
                            type: "UPDATE_QUANTITY",
                            payload: { key: itemKey, quantity: Math.min(maxStock, item.quantity + 1) },
                          })
                        }
                        disabled={item.quantity >= maxStock}
                        className="w-7 h-7 flex items-center justify-center text-xs font-bold text-[#171A18] hover:bg-[#F3EFE3] disabled:opacity-30"
                      >
                        +
                      </button>
                    </div>

                    <div className="text-right">
                      <span className="font-sans text-base sm:text-lg font-semibold text-[#064E3B] tracking-tight">
                        ₹{itemTotal.toLocaleString("en-IN")}
                      </span>
                      {hasItemDiscount && (
                        <p className="font-sans text-[10px] text-[#5C635E]">
                          <span className="line-through">₹{(itemMrp * item.quantity).toLocaleString("en-IN")}</span>{" "}
                          {itemDiscountPct > 0 && (
                            <span className="font-bold text-rose-700">{itemDiscountPct}% OFF</span>
                          )}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Order Summary Box */}
        <div className="bg-[#FFFFFF] border border-[#E8E2D5] rounded-2xl p-6 shadow-xs space-y-5">
          <h2 className="font-display text-lg sm:text-xl font-normal text-[#064E3B] pb-3 border-b border-[#E8E2D5] tracking-tight">
            Order Summary
          </h2>

          {/* Destination State Selector */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#171A18] mb-1.5">
              Delivery State
            </label>
            <select
              value={selectedState}
              onChange={(e) => setSelectedState(e.target.value)}
              className="w-full bg-[#FAF8F1] border border-[#E8E2D5] rounded-xl px-3.5 py-2.5 text-xs font-medium text-[#171A18] focus:outline-none focus:border-[#064E3B]"
            >
              {indianStates.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          {/* Payment Mode Notice */}
          <div className="rounded-xl bg-[#FAF8F1] border border-[#E8E2D5] p-3 text-[11px] text-[#5C635E] leading-relaxed">
            <span className="font-bold text-[#064E3B] block mb-0.5">Cash on Delivery (COD) Only</span>
            Pay the full order amount directly upon parcel delivery via ST Courier.
          </div>

          {/* Cost Breakdown */}
          <div className="space-y-2.5 text-xs border-t border-[#E8E2D5] pt-4">
            <div className="flex justify-between text-[#5C635E]">
              <span>Subtotal</span>
              <span className="font-semibold text-[#171A18]">
                ₹{cartTotal.toLocaleString("en-IN")}
              </span>
            </div>

            {totalProductSavings > 0 && (
              <div className="flex justify-between text-emerald-700 font-semibold">
                <span>Product Discount Savings</span>
                <span>-₹{totalProductSavings.toLocaleString("en-IN")}</span>
              </div>
            )}

            <div className="flex justify-between text-[#5C635E]">
              <span>CGST (2.5%)</span>
              <span className="font-semibold text-[#171A18]">₹{cgst.toLocaleString("en-IN")}</span>
            </div>

            <div className="flex justify-between text-[#5C635E]">
              <span>SGST (2.5%)</span>
              <span className="font-semibold text-[#171A18]">₹{sgst.toLocaleString("en-IN")}</span>
            </div>

            <div className="flex justify-between text-[#5C635E]">
              <span>Delivery (ST Courier)</span>
              <span className="text-[#064E3B] font-semibold">
                Confirmed at checkout
              </span>
            </div>

            <div className="flex justify-between items-baseline border-t border-[#E8E2D5] pt-3 text-base font-bold text-[#064E3B]">
              <span>Grand Total</span>
              <span className="font-display text-xl">
                ₹{grandTotal.toLocaleString("en-IN")}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate("/checkout")}
            className="w-full rounded-xl bg-[#064E3B] hover:bg-[#0B3D2E] py-3.5 text-xs font-bold uppercase tracking-wider text-white shadow-md transition-all cursor-pointer"
          >
            Proceed to Checkout →
          </button>

          <p className="text-center text-[10px] text-slate-500">
            🔒 256-Bit Encrypted Secure Checkout • Cash on Delivery (COD) Only
          </p>
        </div>
      </div>
    </div>
  );
}
