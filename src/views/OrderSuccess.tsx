import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";

interface StoredOrderSummary {
  orderId: string;
  total: number;
  shipping: number;
  method: string;
  advance: number;
  balance: number;
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
  shippingAddress?: string;
  shippingState?: string;
}

export default function OrderSuccess() {
  const [params] = useSearchParams();
  const orderId = params.get("orderId") || "NC00000001";
  const total = params.get("total") || "0";
  const method = params.get("method") || "online";
  const advance = params.get("advance") || "";
  const balance = params.get("balance") || "";
  const shipping = Number(params.get("shipping") || "0");

  const [storedSummary, setStoredSummary] = useState<StoredOrderSummary | null>(null);
  const [liveOrder, setLiveOrder] = useState<{
    total?: number;
    shippingFee?: number;
    codAdvanceAmount?: number;
    balanceOnDelivery?: number;
    shippingAddress?: string;
    shippingState?: string;
    paymentMethod?: string;
  } | null>(null);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem("nithi_last_order_summary");
      if (raw) {
        const parsed = JSON.parse(raw) as StoredOrderSummary;
        if (parsed && parsed.orderId === orderId) {
          setStoredSummary(parsed);
        }
      }
    } catch {}

    if (orderId && orderId !== "NC00000001") {
      fetch(`/api/orders/track?id=${encodeURIComponent(orderId)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((json) => {
          if (json?.success && json.data) {
            setLiveOrder(json.data);
          }
        })
        .catch(() => {});
    }
  }, [orderId]);

  const effectiveMethod = liveOrder?.paymentMethod || storedSummary?.method || method;
  const isCOD = effectiveMethod?.toLowerCase() === "cod";
  const totalNum = Number(liveOrder?.total ?? storedSummary?.total ?? total) || 0;
  const shippingNum = Number(liveOrder?.shippingFee ?? storedSummary?.shipping ?? shipping) || 0;
  const advanceNum = Number(
    liveOrder?.codAdvanceAmount ?? (advance !== "" ? advance : storedSummary?.advance ?? 0)
  ) || 0;
  const paidAmount = isCOD ? advanceNum : totalNum;
  const pendingBalance = isCOD
    ? Number(
        liveOrder?.balanceOnDelivery ??
          (balance !== "" ? balance : storedSummary?.balance ?? Math.max(0, totalNum - advanceNum))
      )
    : 0;
  const deliveryAddress = storedSummary?.shippingAddress || liveOrder?.shippingAddress || "";
  const deliveryState = storedSummary?.shippingState || liveOrder?.shippingState || "Tamil Nadu";
  const isTNOrSouth = ["tamil nadu", "kerala", "karnataka", "andhra pradesh", "telangana"].includes(
    deliveryState.toLowerCase()
  );
  const deliveryEta = isTNOrSouth ? "2–3 business days after dispatch" : "3–5 business days after dispatch";

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-12 font-body bg-[#FDFBF7]">
      <div className="max-w-lg w-full text-center">
        {/* Order Confirmed Checkmark Animation */}
        <div className="w-18 h-18 bg-[#064E3B] border-4 border-[#C9A227]/40 rounded-full flex items-center justify-center mx-auto mb-5 shadow-lg text-white">
          <svg className="w-9 h-9 text-amber-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
          </svg>
        </div>

        <span className="inline-block bg-emerald-100 text-[#064E3B] text-xs uppercase tracking-wider font-bold px-3 py-1 rounded-full mb-2">
          Order Successfully Placed
        </span>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#064E3B] mb-2 tracking-tight">
          Thank You For Your Order!
        </h1>
        <p className="text-slate-600 text-xs sm:text-sm mb-6 max-w-md mx-auto leading-relaxed">
          Your order has been confirmed with Nithi Collections. A receipt confirmation has been dispatched.
        </p>

        {/* Order Details Card */}
        <div className="bg-[#FFFFFF] border border-[#E8E2D5] rounded-2xl p-5 sm:p-6 text-left space-y-3 mb-6 shadow-sm">
          <div className="flex justify-between items-center border-b border-[#E2E8F0] pb-2.5">
            <span className="text-xs text-slate-500 uppercase tracking-wider font-semibold">Order ID</span>
            <span className="text-sm font-bold text-[#064E3B] font-mono">#{orderId}</span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-xs text-slate-500 uppercase tracking-wider">Total Amount (incl. 5% GST)</span>
            <span className="text-base font-bold text-[#0F172A]">₹{totalNum.toLocaleString("en-IN")}</span>
          </div>
          <div className="bg-[#FAF8F1] rounded-xl p-3 border border-[#E8E2D5] space-y-1.5 text-xs text-[#5C635E]">
            <div className="flex justify-between">
              <span>CGST (2.5%)</span>
              <span className="font-semibold text-stone-800">₹{Math.round((totalNum / 1.05) * 0.025).toLocaleString("en-IN")}</span>
            </div>
            <div className="flex justify-between">
              <span>SGST (2.5%)</span>
              <span className="font-semibold text-stone-800">₹{Math.round((totalNum / 1.05) * 0.025).toLocaleString("en-IN")}</span>
            </div>
            <div className="flex justify-between">
              <span>Delivery Charge</span>
              <span className="font-bold text-[#064E3B]">
                {shippingNum > 0 ? `₹${shippingNum.toLocaleString("en-IN")}` : "ST Courier (FREE)"}
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-[#E8E2D5] bg-[#FAF8F1]/70 p-3.5 space-y-2">
            <div className="flex justify-between items-center text-[#064E3B] font-semibold">
              <span className="text-xs uppercase tracking-wider">Paid / Advance Amount</span>
              <span className="text-sm font-bold">✓ ₹{paidAmount.toLocaleString("en-IN")}</span>
            </div>
            <div className="flex justify-between items-center font-semibold">
              <span className="text-xs uppercase tracking-wider text-amber-900">Pending / Remaining Balance</span>
              <span className={`text-sm font-bold ${pendingBalance > 0 ? "text-amber-800" : "text-[#064E3B]"}`}>
                {pendingBalance > 0
                  ? `₹${pendingBalance.toLocaleString("en-IN")} (Pending / COD)`
                  : "₹0 (Paid in Full)"}
              </span>
            </div>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-xs text-slate-500 uppercase tracking-wider">Payment Method</span>
            <span className="text-xs font-semibold text-[#0F172A] px-2.5 py-0.5 rounded-full bg-slate-100">
              {isCOD
                ? paidAmount > 0
                  ? `COD (₹${paidAmount.toLocaleString("en-IN")} Advance Paid)`
                  : "Cash on Delivery"
                : "Online Prepaid (Razorpay UPI/Cards)"}
            </span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-xs text-slate-500 uppercase tracking-wider">Expected Dispatch</span>
            <span className="text-xs font-semibold text-emerald-700">Within 24–48 hours</span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-xs text-slate-500 uppercase tracking-wider">Estimated Delivery</span>
            <span className="text-xs font-semibold text-emerald-700">{deliveryEta}</span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-xs text-slate-500 uppercase tracking-wider">Order Status</span>
            <span className="text-xs bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full font-bold">
              Confirmed & Packing
            </span>
          </div>
          {deliveryAddress && (
            <div className="pt-2.5 border-t border-[#E2E8F0] space-y-1">
              <span className="text-[11px] text-slate-500 uppercase tracking-wider font-semibold block">
                Confirmed Delivery Address
              </span>
              {storedSummary?.customerName && (
                <p className="text-xs font-bold text-[#0F172A]">
                  {storedSummary.customerName} {storedSummary.customerPhone ? `· ${storedSummary.customerPhone}` : ""}
                </p>
              )}
              <p className="text-xs text-slate-600 leading-relaxed">{deliveryAddress}</p>
            </div>
          )}
        </div>

        {isCOD && (
          <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3.5 mb-6 text-xs text-[#0F172A] text-left space-y-1.5">
            <p className="font-bold text-[#064E3B] flex items-center gap-1.5">
              <span>✦</span> Cash on Delivery Confirmation
            </p>
            <p className="text-slate-600 leading-relaxed">
              {paidAmount > 0
                ? `Your ₹${paidAmount.toLocaleString("en-IN")} advance booking payment has been recorded. The remaining balance of ₹${pendingBalance.toLocaleString("en-IN")} is payable upon parcel delivery.`
                : "Your COD order has been confirmed. The full amount is payable in cash upon parcel delivery."}
            </p>
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Link
            to={`/account?trackId=${encodeURIComponent(orderId)}`}
            className="flex-1 border-2 border-[#064E3B] text-[#064E3B] py-3.5 text-xs font-bold uppercase tracking-wider hover:bg-emerald-50 rounded-xl transition-colors"
          >
            Track My Order (#{orderId})
          </Link>
          <Link
            to="/shop"
            className="flex-1 bg-[#064E3B] text-white py-3.5 text-xs font-bold uppercase tracking-wider hover:bg-[#0B3D2E] rounded-xl shadow-md transition-colors"
          >
            Continue Shopping →
          </Link>
        </div>

        <p className="mt-8 text-xs text-slate-500">
          Need order assistance or delivery questions? Contact our customer support at{" "}
          <a
            href="tel:8122436850"
            className="text-[#064E3B] font-bold underline hover:text-[#0B3D2E]"
          >
            8122436850
          </a>{" "}
          /{" "}
          <a
            href="tel:9345136762"
            className="text-[#064E3B] font-bold underline hover:text-[#0B3D2E]"
          >
            9345136762
          </a>
        </p>
      </div>
    </div>
  );
}
