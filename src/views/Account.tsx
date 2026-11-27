import React, { useState, useEffect, useMemo } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { useCustomerAuth, customerAuthService } from "../services/customerAuth";
import type { OrderRecord } from "../types/store";

const INDIAN_STATES = [
  "Tamil Nadu", "Kerala", "Karnataka", "Andhra Pradesh", "Telangana",
  "Maharashtra", "Delhi", "Gujarat", "Rajasthan", "West Bengal",
  "Uttar Pradesh", "Bihar", "Madhya Pradesh", "Odisha", "Punjab",
  "Haryana", "Assam", "Other",
];

const DEFAULT_FALLBACK_ORDER_IMG = "https://images.unsplash.com/photo-1610030469983-98e550d6193c?w=800&h=1000&fit=crop&auto=format";

export default function Account() {
  const { customer, isLoggedIn, login, forgotPassword, resetPassword, updateProfile, logout } = useCustomerAuth();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  // Mode: "signin", "track", "profile", "orders"
  const initialTrackId = searchParams.get("trackId") || searchParams.get("orderId") || "";
  const [trackInput, setTrackInput] = useState(initialTrackId);
  const [trackingOrder, setTrackingOrder] = useState<OrderRecord | null>(null);
  const [trackError, setTrackError] = useState<string | null>(null);
  const [isSearchingTrack, setIsSearchingTrack] = useState(false);
  const [copiedTrackId, setCopiedTrackId] = useState<string | null>(null);

  // Sign In Form State (Individual Enter Boxes for Mobile Number & Email Address)
  const [authPhone, setAuthPhone] = useState("");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authName, setAuthName] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Forgot Password / OTP State
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [forgotIdentifier, setForgotIdentifier] = useState("");
  const [forgotOtp, setForgotOtp] = useState("");
  const [forgotNewPassword, setForgotNewPassword] = useState("");
  const [forgotStep, setForgotStep] = useState<1 | 2>(1);
  const [forgotMsg, setForgotMsg] = useState<string | null>(null);
  const [forgotErr, setForgotErr] = useState<string | null>(null);
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isResetting, setIsResetting] = useState(false);

  // Customer Orders List
  const [customerOrders, setCustomerOrders] = useState<OrderRecord[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [selectedOrderModal, setSelectedOrderModal] = useState<OrderRecord | null>(null);

  // Saved Delivery Address State
  const [isEditingAddress, setIsEditingAddress] = useState(false);
  const [addressForm, setAddressForm] = useState({
    name: "",
    phone: "",
    email: "",
    addressLine: "",
    areaLocality: "",
    city: "",
    state: "Tamil Nadu",
    pincode: "",
  });
  const [addressSaveSuccess, setAddressSaveSuccess] = useState(false);
  const [addressSaveError, setAddressSaveError] = useState<string | null>(null);
  const [isSavingAddress, setIsSavingAddress] = useState(false);

  // Sync addressForm with current logged-in customer profile
  useEffect(() => {
    if (customer) {
      setAddressForm({
        name: customer.name || "",
        phone: customer.phone || "",
        email: customer.email || "",
        addressLine: customer.addressLine || customer.address || "",
        areaLocality: customer.areaLocality || "",
        city: customer.city || "",
        state: customer.state || "Tamil Nadu",
        pincode: customer.pincode || "",
      });
    }
  }, [customer]);

  // If trackId was given in URL, auto-track
  useEffect(() => {
    if (initialTrackId) {
      setTrackInput(initialTrackId);
      handleTrackQuery(initialTrackId);
    }
  }, [initialTrackId]);

  // Load customer orders when logged in
  useEffect(() => {
    if (isLoggedIn && customer?.customerId) {
      loadCustomerOrders();
    }
  }, [isLoggedIn, customer?.customerId]);

  const loadCustomerOrders = async () => {
    if (!customer) return;
    setLoadingOrders(true);
    const token = customerAuthService.getToken();

    try {
      const res = await fetch("/api/customers/orders", {
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });

      if (!res.ok) {
        setLoadingOrders(false);
        return;
      }

      const json = await res.json().catch(() => ({}));
      if (json.success && Array.isArray(json.data)) {
        const mapped: OrderRecord[] = json.data.map((o: any) => ({
          id: o.orderId || o.id,
          orderId: o.orderId || o.id,
          customerName: o.customerName || (o.customer?.name ?? "Customer"),
          customerPhone: o.customerPhone || (o.customer?.phone ?? ""),
          customerEmail: o.customerEmail || (o.customer?.email ?? ""),
          items: (o.items || []).map((it: any) => ({
            productId: it.productId,
            productName: it.productName || it.name,
            size: it.selectedSize || it.size || "Free Size",
            color: it.selectedColor || it.color || "Standard",
            quantity: it.quantity || 1,
            price: it.price || 0,
            image: it.image || "",
          })),
          subtotal: o.subtotal || o.total || 0,
          shippingFee: o.shippingFee || 0,
          discount: o.discount || 0,
          total: o.total || 0,
          status: o.orderStatus || o.status || "Pending",
          paymentMethod: o.paymentMethod || "COD",
          shippingState: o.shippingState || "Tamil Nadu",
          shippingAddress: o.shippingAddress || "",
          courierName: o.courierName || "ST Courier",
          trackingId: o.stCourierTrackingId || o.trackingId || "",
          stCourierTrackingId: o.stCourierTrackingId || o.trackingId || "",
          trackingUrl: o.trackingUrl || "",
          dispatchDate: o.dispatchDate || "",
          createdAt: o.createdAt || new Date().toISOString(),
        }));
        setCustomerOrders(mapped);
        if (json.customerSummary) {
          customerAuthService.syncCustomerSummary(json.customerSummary);
        }
      }
    } catch (e) {
      console.warn("Could not fetch customer orders:", e);
    } finally {
      setLoadingOrders(false);
    }
  };

  const ordersWithTracking = useMemo(() => {
    return customerOrders.filter((o) => Boolean(o.trackingId && o.trackingId.trim()));
  }, [customerOrders]);

  const handleCopyTrackingId = (trackingId: string) => {
    if (typeof window !== "undefined" && navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(trackingId);
      setCopiedTrackId(trackingId);
      setTimeout(() => setCopiedTrackId(null), 2500);
    }
  };

  const handleTrackQuery = async (queryId: string) => {
    const rawTrimmed = queryId.trim();
    if (!rawTrimmed) return;
    const cleanId = rawTrimmed.replace(/^(order\s*#?|#)\s*/i, "").trim() || rawTrimmed;
    setIsSearchingTrack(true);
    setTrackError(null);

    try {
      const res = await fetch(`/api/orders/track?id=${encodeURIComponent(cleanId)}`);
      const json = await res.json().catch(() => ({}));

      if (res.ok && json.success && json.data) {
        const found = json.data;
        const mapped: OrderRecord = {
          id: found.orderId,
          orderId: found.orderId,
          customerName: found.customerName || "Customer",
          customerPhone: found.customerPhone || "",
          customerEmail: found.customerEmail || "",
          items: (found.items || []).map((it: any) => ({
            productId: it.productId,
            productName: it.productName || it.name,
            size: it.size || it.selectedSize || "Free Size",
            color: it.color || it.selectedColor || "Standard",
            quantity: it.quantity || 1,
            price: it.price || 0,
            image: it.image || "",
          })),
          subtotal: found.subtotal || found.total || 0,
          shippingFee: found.shippingFee || 0,
          discount: found.discount || 0,
          total: found.total || 0,
          status: found.orderStatus || found.status || "Pending",
          paymentMethod: found.paymentMethod || "COD",
          shippingState: found.shippingState || "Tamil Nadu",
          shippingAddress: found.shippingAddress || "",
          courierName: found.courierName || "ST Courier",
          trackingId: found.stCourierTrackingId || found.trackingId || "",
          stCourierTrackingId: found.stCourierTrackingId || found.trackingId || "",
          trackingUrl: found.trackingUrl || "",
          dispatchDate: found.dispatchDate || "",
          createdAt: found.createdAt || new Date().toISOString(),
        };
        setTrackingOrder(mapped);
      } else {
        setTrackError(json.error || `No consignment found for "${cleanId}". Please verify your reference number.`);
        setTrackingOrder(null);
      }
    } catch (e) {
      setTrackError("Unable to fetch consignment status. Please try again.");
      setTrackingOrder(null);
    } finally {
      setIsSearchingTrack(false);
    }
  };

  // Direct Sign In (with Mobile Number and/or Email Address)
  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPhone = authPhone.replace(/[^0-9]/g, "").slice(0, 10);
    const cleanEmail = authEmail.trim();

    if (!cleanPhone && !cleanEmail) {
      setAuthError("Please enter your Mobile Number or Email Address.");
      return;
    }

    if (cleanPhone && cleanPhone.length !== 10) {
      setAuthError("Please enter a valid 10-digit Indian Mobile Number (e.g. 98401 23456).");
      return;
    }

    if (cleanEmail && (!cleanEmail.includes("@") || !cleanEmail.includes("."))) {
      setAuthError("Please enter a valid Email Address (e.g. name@example.com).");
      return;
    }

    setIsSubmitting(true);
    setAuthError(null);

    const primaryIdentifier = cleanPhone || cleanEmail;
    const res = await login(primaryIdentifier, authPassword, authName, {
      phone: cleanPhone,
      email: cleanEmail,
    });
    setIsSubmitting(false);

    if (res.success) {
      setAuthPhone("");
      setAuthEmail("");
      setAuthPassword("");
      setAuthName("");
      const redirectUrl = searchParams.get("redirect");
      if (redirectUrl) {
        navigate(redirectUrl);
        return;
      }
      if (trackInput.trim()) {
        handleTrackQuery(trackInput.trim());
      }
    } else {
      setAuthError(res.error || "Authentication failed. Please try again.");
    }
  };

  // Request 6-digit OTP for password recovery
  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotIdentifier.trim()) {
      setForgotErr("Please enter your registered email address or mobile number.");
      return;
    }
    setIsSendingOtp(true);
    setForgotErr(null);
    setForgotMsg(null);

    const res = await forgotPassword(forgotIdentifier);
    setIsSendingOtp(false);

    if (res.success) {
      setForgotMsg(res.message || "A 6-digit OTP verification code has been dispatched to your email address.");
      setForgotStep(2);
    } else {
      setForgotErr(res.error || "Failed to dispatch recovery code. Please check your details.");
    }
  };

  // Verify OTP and reset password
  const handleExecuteReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotOtp.trim() || forgotOtp.trim().length !== 6) {
      setForgotErr("Please enter the 6-digit verification code sent to your email.");
      return;
    }
    if (!forgotNewPassword || forgotNewPassword.length < 6) {
      setForgotErr("Your new password must be at least 6 characters.");
      return;
    }

    setIsResetting(true);
    setForgotErr(null);
    setForgotMsg(null);

    const res = await resetPassword(forgotIdentifier, forgotOtp, forgotNewPassword);
    setIsResetting(false);

    if (res.success) {
      setForgotMsg("Password successfully updated! You can now sign in with your new password.");
      setTimeout(() => {
        setShowForgotPassword(false);
        setForgotStep(1);
        setForgotOtp("");
        setAuthPassword(forgotNewPassword);
        if (forgotIdentifier.includes("@")) {
          setAuthEmail(forgotIdentifier);
        } else {
          setAuthPhone(forgotIdentifier.replace(/[^0-9]/g, "").slice(0, 10));
        }
      }, 2000);
    } else {
      setForgotErr(res.error || "Verification failed. Please check the OTP code.");
    }
  };

  // Save Delivery Address & Profile
  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingAddress(true);
    setAddressSaveError(null);
    setAddressSaveSuccess(false);

    const res = await updateProfile({
      name: addressForm.name,
      phone: addressForm.phone,
      email: addressForm.email,
      addressLine: addressForm.addressLine,
      areaLocality: addressForm.areaLocality,
      city: addressForm.city,
      state: addressForm.state,
      pincode: addressForm.pincode,
    });

    setIsSavingAddress(false);
    if (res.success) {
      setAddressSaveSuccess(true);
      setIsEditingAddress(false);
      setTimeout(() => setAddressSaveSuccess(false), 4000);
    } else {
      setAddressSaveError(res.error || "Failed to save address.");
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "Delivered":
        return "bg-emerald-100 text-emerald-800 border-emerald-300";
      case "Shipped":
        return "bg-teal-100 text-teal-800 border-teal-300";
      case "Packed":
      case "Processing":
        return "bg-indigo-100 text-indigo-800 border-indigo-300";
      case "Confirmed":
        return "bg-blue-100 text-blue-800 border-blue-300";
      case "Cancelled":
        return "bg-rose-100 text-rose-800 border-rose-300";
      default:
        return "bg-amber-100 text-amber-800 border-amber-300";
    }
  };

  const trackingSteps = [
    { label: "Order Placed", key: "Confirmed" },
    { label: "Processing", key: "Processing" },
    { label: "Packed", key: "Packed" },
    { label: "Dispatched", key: "Shipped" },
    { label: "Delivered", key: "Delivered" },
  ];

  const getStepProgressIndex = (status: string) => {
    switch (status) {
      case "Pending": return 0;
      case "Confirmed": return 1;
      case "Processing": return 2;
      case "Packed": return 3;
      case "Shipped": return 4;
      case "Delivered": return 5;
      default: return 1;
    }
  };

  return (
    <div className="min-h-[85vh] bg-[#FAF8F1] py-10 px-4 sm:px-6 lg:px-8 font-body">
      <div className="max-w-5xl mx-auto">
        {/* Page Top Header */}
        <div className="text-center mb-10">
          <span className="text-xs uppercase tracking-[0.25em] text-[#C9A227] font-bold block mb-2">
            ✦ Nithi Collections Client Concierge ✦
          </span>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#064E3B] tracking-tight">
            {isLoggedIn ? `Welcome Back, ${customer?.name}` : "Customer Sign In & Consignment Tracking"}
          </h1>
          <p className="text-xs sm:text-sm text-[#5C635E] mt-2 max-w-lg mx-auto">
            Access your curated orders, verify live courier dispatch details, and manage your saved delivery addresses.
          </p>
        </div>

        {/* Global Live Tracking Search Box */}
        <div className="bg-[#FFFFFF] border-2 border-[#C9A227]/40 rounded-2xl p-6 sm:p-8 shadow-sm mb-10 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-32 h-32 bg-[#C9A227]/5 rounded-bl-full pointer-events-none" />
          <div className="max-w-2xl mx-auto text-center">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FAF8F1] border border-[#C9A227] text-[11px] font-bold uppercase tracking-wider text-[#064E3B] mb-3">
              <span>📦</span> Instant Order & Consignment Tracker
            </span>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#171A18] mb-2">
              Have an Order ID or Courier Tracking ID?
            </h2>
            <p className="text-xs text-[#5C635E] mb-5">
              Enter your Order Reference Number (e.g. <span className="font-mono font-bold text-[#064E3B]">ORD-1024</span>) or Courier Tracking / AWB Number to inspect dispatch status.
            </p>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleTrackQuery(trackInput);
              }}
              className="flex flex-col sm:flex-row gap-2.5 max-w-xl mx-auto"
            >
              <div className="relative flex-1">
                <input
                  type="text"
                  value={trackInput}
                  onChange={(e) => setTrackInput(e.target.value)}
                  placeholder="Enter Tracking ID or Order ID..."
                  className="w-full bg-[#FAF8F1] border border-[#C9A227]/50 rounded-xl px-4 py-3.5 text-sm text-[#171A18] font-mono placeholder:font-sans placeholder-[#8A7060] focus:outline-none focus:ring-2 focus:ring-[#C9A227] focus:bg-[#FFFFFF]"
                  required
                />
                {trackInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setTrackInput("");
                      setTrackingOrder(null);
                      setTrackError(null);
                    }}
                    className="absolute right-3 top-3.5 text-stone-400 hover:text-stone-700 text-xs p-1"
                  >
                    ✕
                  </button>
                )}
              </div>
              <button
                type="submit"
                disabled={isSearchingTrack}
                className="px-6 py-3.5 bg-[#064E3B] text-[#FAF8F1] hover:bg-[#0B3D2E] text-xs font-bold uppercase tracking-[0.16em] rounded-xl transition-all shadow-md disabled:opacity-50 shrink-0 flex items-center justify-center gap-2"
              >
                {isSearchingTrack ? (
                  <span>Tracking...</span>
                ) : (
                  <span>🔍 Track Order</span>
                )}
              </button>
            </form>

            {/* Quick Track Chips for Signed-In Customer's Active Shipments */}
            {isLoggedIn && ordersWithTracking.length > 0 && (
              <div className="mt-4 pt-3.5 border-t border-[#C9A227]/30 flex flex-wrap items-center justify-center gap-2 text-xs">
                <span className="text-[10px] uppercase font-bold text-[#5C635E] tracking-wider">
                  ⚡ Quick Track Active Consignment:
                </span>
                {ordersWithTracking.map((ord) => (
                  <button
                    key={ord.id}
                    type="button"
                    onClick={() => {
                      const idToTrack = ord.trackingId || ord.id;
                      setTrackInput(idToTrack);
                      handleTrackQuery(idToTrack);
                    }}
                    className="px-3 py-1.5 bg-[#FAF8F1] hover:bg-[#064E3B] hover:text-[#FAF8F1] border border-[#C9A227] rounded-full font-mono text-xs text-[#064E3B] font-bold transition-all shadow-2xs cursor-pointer flex items-center gap-1.5 group"
                  >
                    <span>🚚</span>
                    <span className="group-hover:text-[#FAF8F1]">{ord.trackingId}</span>
                    <span className="text-[10px] text-stone-500 group-hover:text-stone-300 font-sans font-normal">
                      ({ord.courierName || "Courier"})
                    </span>
                  </button>
                ))}
              </div>
            )}

            {trackError && (
              <div className="mt-4 p-3.5 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl flex items-center justify-center gap-2 text-left max-w-xl mx-auto">
                <span>⚠️</span>
                <span>{trackError}</span>
              </div>
            )}
          </div>

          {/* Tracking Result Card */}
          {trackingOrder && (
            <div className="mt-8 border-t border-[#E8E2D5] pt-8 animate-in fade-in slide-in-from-bottom-2 duration-300">
              <div className="max-w-3xl mx-auto bg-[#FAF8F1] border border-[#C9A227]/40 rounded-xl p-5 sm:p-6 text-left">
                {/* Header status bar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-[#E8E2D5] gap-3">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-[10px] uppercase tracking-wider text-[#C9A227] font-bold">Order Details</span>
                      <span className="text-stone-300">•</span>
                      <span className="text-xs font-mono font-bold text-[#064E3B]">#{trackingOrder.id}</span>
                    </div>
                    <h3 className="font-display font-bold text-lg text-[#171A18]">
                      Shipment for {trackingOrder.customerName}
                    </h3>
                    <p className="text-[11px] text-[#5C635E]">
                      Destination: {trackingOrder.shippingAddress || trackingOrder.shippingState}
                    </p>
                  </div>
                  <div className="flex flex-col sm:items-end gap-1">
                    <span className={`px-3 py-1 rounded-full text-xs font-bold border uppercase tracking-wider ${getStatusBadge(trackingOrder.status)}`}>
                      {trackingOrder.status}
                    </span>
                    <span className="text-[10px] text-[#5C635E]">
                      Ordered on {new Date(trackingOrder.createdAt).toLocaleDateString("en-IN", { month: "short", day: "numeric", year: "numeric" })}
                    </span>
                  </div>
                </div>

                {/* Priority 1 Highlight Box: Courier & Tracking Info */}
                <div className="my-4 p-4 rounded-xl bg-white border border-[#C9A227]/50 shadow-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div>
                      <span className="text-[10px] text-[#5C635E] uppercase tracking-wider block font-semibold">Courier Partner</span>
                      <span className="font-bold text-[#171A18] text-sm">
                        {trackingOrder.courierName || "Assigning Courier..."}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-[#5C635E] uppercase tracking-wider block font-semibold">Tracking ID / AWB</span>
                      <span className="font-mono font-bold text-[#064E3B] text-sm">
                        {trackingOrder.trackingId || "Awaiting Courier Dispatch"}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-[#5C635E] uppercase tracking-wider block font-semibold">Dispatch Date</span>
                      <span className="font-semibold text-stone-700">
                        {trackingOrder.dispatchDate || "Within 24–48 hours"}
                      </span>
                    </div>
                  </div>

                  {trackingOrder.trackingId && (
                    <div className="mt-3 pt-3 border-t border-[#E8E2D5] flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-[#064E3B]">🚚 Partner: ST Courier</span>
                        <span className="font-mono text-[11px] bg-emerald-50 text-[#064E3B] border border-emerald-200 px-2 py-0.5 rounded font-bold">
                          AWB: {trackingOrder.trackingId}
                        </span>
                      </div>
                      <a
                        href={`https://stcourier.com/track-consignment?awb=${encodeURIComponent(trackingOrder.trackingId)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3.5 py-1.5 bg-[#064E3B] hover:bg-[#0B3D2E] text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors shadow-2xs cursor-pointer"
                      >
                        <span>Track Parcel on ST Courier →</span>
                      </a>
                    </div>
                  )}
                </div>

                {/* Milestones Stepper */}
                <div className="py-4">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#064E3B] block mb-3">
                    Milestones:
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                    {trackingSteps.map((st, idx) => {
                      const currentIdx = getStepProgressIndex(trackingOrder.status);
                      const isDone = currentIdx >= idx + 1;
                      const isCurrent = currentIdx === idx + 1;

                      return (
                        <div
                          key={st.key}
                          className={`p-2.5 rounded-xl border text-center transition-all ${
                            isCurrent
                              ? "bg-[#064E3B] text-[#FAF8F1] border-[#C9A227] shadow-sm"
                              : isDone
                              ? "bg-white text-[#064E3B] border-emerald-300"
                              : "bg-stone-50 text-stone-400 border-stone-200 opacity-60"
                          }`}
                        >
                          <div className={`w-6 h-6 mx-auto mb-1 rounded-full flex items-center justify-center text-xs font-bold ${
                            isCurrent
                              ? "bg-[#C9A227] text-[#064E3B]"
                              : isDone
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-stone-200 text-stone-500"
                          }`}>
                            {isDone ? "✓" : idx + 1}
                          </div>
                          <span className="text-[10px] font-bold block leading-tight">{st.label}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Items in this order */}
                <div className="pt-4 border-t border-[#E8E2D5]">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#5C635E] block mb-2">
                    Items in Consignment ({trackingOrder.items.length})
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {trackingOrder.items.map((item, i) => (
                      <div key={i} className="flex items-center gap-3 p-2.5 bg-white rounded-lg border border-[#E8E2D5]">
                        <img
                          src={item.image || DEFAULT_FALLBACK_ORDER_IMG}
                          alt={item.productName || "Product"}
                          className="w-12 h-14 object-cover rounded-md border border-stone-200 shrink-0 bg-stone-100"
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).src = DEFAULT_FALLBACK_ORDER_IMG;
                          }}
                        />
                        <div className="text-xs">
                          <p className="font-bold text-[#171A18] line-clamp-1">{item.productName || "Pure Cotton Nighty"}</p>
                          <p className="text-[10px] text-[#5C635E]">
                            Size: <span className="font-semibold text-[#064E3B]">{item.size}</span>
                            {item.color && item.color !== "Standard" && (
                              <span> • <span className="text-stone-700 font-medium">{item.color}</span></span>
                            )}
                            <span> • Qty: {item.quantity}</span>
                          </p>
                          <p className="text-xs font-bold text-[#064E3B] mt-0.5">₹{(item.price * item.quantity).toLocaleString("en-IN")}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Dynamic Logged In Section vs Sign In Section */}
        {isLoggedIn && customer ? (
          <div className="space-y-8 animate-in fade-in duration-300">
            {/* Customer Profile Banner */}
            <div className="bg-[#FFFFFF] border border-[#E8E2D5] rounded-2xl p-6 sm:p-7 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-full bg-[#064E3B] border-2 border-[#C9A227] flex items-center justify-center text-2xl font-display font-bold text-[#C9A227] shadow-md">
                  {customer.name ? customer.name.slice(0, 1).toUpperCase() : "C"}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-xl sm:text-2xl font-bold text-[#171A18]">
                      {customer.name}
                    </h2>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#FAF8F1] border border-[#C9A227] text-[10px] font-bold uppercase tracking-wider text-[#064E3B]">
                      Verified Shopper
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-[#5C635E] mt-1 font-mono">
                    {customer.phone && <span>📞 {customer.phone}</span>}
                    {customer.email && <span>✉️ {customer.email}</span>}
                    <span>🆔 {customer.customerId}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 self-end md:self-center">
                <Link
                  to="/shop"
                  className="px-4 py-2.5 bg-[#064E3B] text-[#FAF8F1] hover:bg-[#0B3D2E] text-xs font-bold uppercase tracking-wider rounded-xl transition-all shadow-xs"
                >
                  Browse Shop
                </Link>
                <button
                  type="button"
                  onClick={logout}
                  className="px-4 py-2.5 border border-stone-300 hover:border-stone-400 text-stone-700 text-xs font-bold uppercase tracking-wider rounded-xl hover:bg-stone-50 transition-all cursor-pointer"
                >
                  Sign Out
                </button>
              </div>
            </div>

            {/* Customer Spend Tracking & ₹25,000 Milestone & Privilege Gifts */}
            <div className="bg-[#FFFFFF] border border-[#E8E2D5] rounded-2xl p-6 sm:p-7 shadow-xs space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E8E2D5] pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-lg">🌟</span>
                    <h3 className="font-display font-bold text-lg text-[#064E3B]">
                      Privilege Rewards & Spend Milestones
                    </h3>
                  </div>
                  <p className="text-xs text-[#5C635E] mt-0.5">
                    Track your cumulative purchase total toward the ₹25,000 Milestone and view your exclusive privilege gifts.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-3 py-1 bg-[#FAF8F1] border border-[#C9A227]/40 text-[#8A5F38] text-xs font-bold rounded-full font-mono">
                    🪙 {customer.creditPoints || 0} Credit Points
                  </span>
                  <span className="px-3 py-1 bg-emerald-50 border border-emerald-200 text-[#064E3B] text-xs font-bold rounded-full font-mono">
                    ₹{(customer.totalSpent || 0).toLocaleString("en-IN")} Lifetime Purchases
                  </span>
                </div>
              </div>

              {/* ₹25,000 Milestone Progress Bar */}
              <div className="space-y-2">
                <div className="flex justify-between items-center text-xs">
                  <span className="font-semibold text-stone-700">₹25,000 VIP Milestone Progress</span>
                  <span className="font-bold text-[#064E3B]">
                    ₹{(customer.totalSpent || 0).toLocaleString("en-IN")} / ₹25,000 ({Math.min(100, Math.round(((customer.totalSpent || 0) / 25000) * 100))}%)
                  </span>
                </div>
                <div className="w-full bg-stone-100 rounded-full h-3 overflow-hidden border border-stone-200 p-0.5">
                  <div
                    className="bg-gradient-to-r from-[#064E3B] via-[#C9A227] to-[#064E3B] h-full rounded-full transition-all duration-500"
                    style={{ width: `${Math.min(100, Math.round(((customer.totalSpent || 0) / 25000) * 100))}%` }}
                  />
                </div>
                <p className="text-[11px] text-stone-500">
                  {(customer.totalSpent || 0) >= 25000
                    ? "🎉 Congratulations! You have achieved the ₹25,000 Elite Milestone. Special gifts and privileges are unlocked!"
                    : `Spend ₹${Math.max(0, 25000 - (customer.totalSpent || 0)).toLocaleString("en-IN")} more to achieve the prestigious ₹25,000 VIP Milestone.`}
                </p>
              </div>

              {/* Explicitly Assigned Gifts List */}
              {customer.assignedGifts && customer.assignedGifts.length > 0 && (
                <div className="pt-4 border-t border-[#E8E2D5] space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#064E3B] flex items-center gap-1.5">
                    <span>🎁</span> Assigned Gifts & Exclusive Offers (From Nithi Collections)
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {customer.assignedGifts.map((gift: any) => (
                      <div
                        key={gift.id}
                        className="p-4 rounded-xl border border-[#C9A227]/40 bg-[#FAF8F1] shadow-2xs space-y-1.5"
                      >
                        <div className="flex justify-between items-start">
                          <h5 className="font-bold text-sm text-stone-900">{gift.title}</h5>
                          {gift.value && gift.value > 0 ? (
                            <span className="font-bold text-xs text-[#064E3B] bg-emerald-100 px-2 py-0.5 rounded-full">
                              ₹{gift.value} Value
                            </span>
                          ) : null}
                        </div>
                        {gift.description && (
                          <p className="text-xs text-stone-600 leading-relaxed">{gift.description}</p>
                        )}
                        {gift.couponCode && (
                          <div className="flex items-center gap-2 pt-1 font-mono text-xs">
                            <span className="text-stone-500 text-[11px]">Promo Code:</span>
                            <span className="bg-white border border-stone-300 px-2 py-0.5 rounded font-bold text-[#064E3B]">
                              {gift.couponCode}
                            </span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* PRIORITY 1: Active Consignments & Tracking IDs Spotlight */}
            {ordersWithTracking.length > 0 && (
              <div className="bg-[#FFFFFF] border-2 border-emerald-600/30 rounded-2xl p-6 sm:p-7 shadow-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-[#E8E2D5] mb-5 gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="p-1.5 rounded-lg bg-emerald-50 text-emerald-800 text-sm">🚚</span>
                      <h3 className="font-display text-xl font-bold text-[#171A18]">
                        Active Consignments & Live Tracking IDs
                      </h3>
                    </div>
                    <p className="text-xs text-[#5C635E] mt-0.5">
                      Your dispatched orders with live AWB courier consignment tracking numbers.
                    </p>
                  </div>
                  <span className="text-xs bg-emerald-50 text-emerald-800 border border-emerald-200 px-3 py-1 rounded-full font-bold self-start sm:self-auto">
                    {ordersWithTracking.length} {ordersWithTracking.length === 1 ? "Active Shipment" : "Active Shipments"}
                  </span>
                </div>

                <div className="space-y-4">
                  {ordersWithTracking.map((ord) => (
                    <div
                      key={ord.id}
                      className="bg-[#FAF8F1] border border-[#C9A227]/40 rounded-xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                    >
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-mono font-bold text-[#064E3B] bg-white px-2 py-0.5 rounded border border-stone-200">
                            Order #{ord.id}
                          </span>
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border uppercase tracking-wider ${getStatusBadge(ord.status)}`}>
                            {ord.status}
                          </span>
                          {ord.courierName && (
                            <span className="text-xs font-bold text-stone-700">
                              via {ord.courierName}
                            </span>
                          )}
                        </div>

                        {/* Highlighted Tracking ID Block */}
                        <div className="flex items-center gap-2.5 pt-1">
                          <span className="text-xs text-[#5C635E] font-medium">Tracking ID / AWB:</span>
                          <span className="font-mono text-sm font-bold text-[#064E3B] bg-emerald-100/70 border border-emerald-300 px-3 py-1 rounded-lg">
                            {ord.trackingId}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyTrackingId(ord.trackingId || "")}
                            className="px-2.5 py-1 text-[11px] font-semibold bg-white border border-stone-300 hover:border-[#064E3B] rounded-lg transition-colors cursor-pointer text-stone-700"
                            title="Copy Tracking ID"
                          >
                            {copiedTrackId === ord.trackingId ? "✓ Copied!" : "📋 Copy"}
                          </button>
                        </div>

                        <div className="text-[11px] text-[#5C635E] flex flex-wrap items-center gap-3">
                          {ord.dispatchDate && (
                            <span>📅 Dispatched: {ord.dispatchDate}</span>
                          )}
                          <span>📍 Destination: {ord.shippingState}</span>
                          <span>🛍️ {ord.items.length} {ord.items.length === 1 ? "Item" : "Items"}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            const idToTrack = ord.trackingId || ord.id;
                            setTrackInput(idToTrack);
                            handleTrackQuery(idToTrack);
                            window.scrollTo({ top: 120, behavior: "smooth" });
                          }}
                          className="px-4 py-2.5 bg-[#064E3B] hover:bg-[#0B3D2E] text-white rounded-xl text-xs font-bold uppercase tracking-wider transition-all shadow-sm flex items-center gap-1.5 cursor-pointer"
                        >
                          <span>🔍 View Live Journey</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedOrderModal(ord)}
                          className="px-3.5 py-2.5 bg-white border border-stone-300 hover:border-stone-400 text-stone-700 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
                        >
                          Details
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* PRIORITY 2: Saved Delivery Address Card */}
            <div className="bg-[#FFFFFF] border border-[#E8E2D5] rounded-2xl p-6 sm:p-8 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-[#E8E2D5] mb-6 gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[#C9A227]">📍</span>
                    <h3 className="font-display text-xl font-bold text-[#171A18]">
                      Saved Delivery Address & Customer Details
                    </h3>
                  </div>
                  <p className="text-xs text-[#5C635E] mt-0.5">
                    This address will be automatically reused during checkout for fast 1-click orders.
                  </p>
                </div>
                {!isEditingAddress ? (
                  <button
                    type="button"
                    onClick={() => setIsEditingAddress(true)}
                    className="px-4 py-2 bg-stone-100 hover:bg-[#064E3B] hover:text-white text-stone-800 text-xs font-bold rounded-xl transition-colors cursor-pointer self-start sm:self-auto"
                  >
                    ✏️ Edit Delivery Address
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsEditingAddress(false)}
                    className="text-xs font-semibold text-stone-500 hover:text-stone-800 cursor-pointer self-start sm:self-auto"
                  >
                    Cancel Editing
                  </button>
                )}
              </div>

              {addressSaveSuccess && (
                <div className="mb-4 p-3 bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs rounded-xl flex items-center gap-2">
                  <span>✓</span>
                  <span>Delivery address saved and updated successfully!</span>
                </div>
              )}

              {addressSaveError && (
                <div className="mb-4 p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl flex items-center gap-2">
                  <span>⚠️</span>
                  <span>{addressSaveError}</span>
                </div>
              )}

              {!isEditingAddress ? (
                /* Saved Address Read View */
                <div className="bg-[#FAF8F1] rounded-2xl p-5 border border-[#E8E2D5] grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
                  <div className="space-y-2">
                    <div>
                      <span className="text-[10px] text-[#5C635E] uppercase tracking-wider font-bold block">Recipient Full Name</span>
                      <p className="font-bold text-stone-900 text-sm">{customer.name || "—"}</p>
                    </div>
                    <div>
                      <span className="text-[10px] text-[#5C635E] uppercase tracking-wider font-bold block">Mobile Phone Number</span>
                      <p className="font-mono text-stone-900">{customer.phone || "—"}</p>
                    </div>
                    <div>
                      <span className="text-[10px] text-[#5C635E] uppercase tracking-wider font-bold block">Email Address</span>
                      <p className="text-stone-700">{customer.email || "—"}</p>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div>
                      <span className="text-[10px] text-[#5C635E] uppercase tracking-wider font-bold block">Delivery Address Line</span>
                      <p className="text-stone-900 font-medium">{customer.addressLine || customer.address || "No street address saved yet."}</p>
                    </div>
                    {customer.areaLocality && (
                      <div>
                        <span className="text-[10px] text-[#5C635E] uppercase tracking-wider font-bold block">Area / Locality</span>
                        <p className="text-stone-900">{customer.areaLocality}</p>
                      </div>
                    )}
                    <div className="grid grid-cols-3 gap-2 pt-1">
                      <div>
                        <span className="text-[10px] text-[#5C635E] uppercase tracking-wider font-bold block">City</span>
                        <p className="text-stone-900 font-medium">{customer.city || "—"}</p>
                      </div>
                      <div>
                        <span className="text-[10px] text-[#5C635E] uppercase tracking-wider font-bold block">State</span>
                        <p className="text-stone-900 font-medium">{customer.state || "Tamil Nadu"}</p>
                      </div>
                      <div>
                        <span className="text-[10px] text-[#5C635E] uppercase tracking-wider font-bold block">PIN Code</span>
                        <p className="font-mono text-stone-900 font-bold">{customer.pincode || "—"}</p>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                /* Address Edit Form */
                <form onSubmit={handleSaveAddress} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-[11px] font-bold text-stone-700 uppercase tracking-wider mb-1">
                        Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={addressForm.name}
                        onChange={(e) => setAddressForm({ ...addressForm, name: e.target.value })}
                        className="w-full bg-[#FAF8F1] border border-stone-300 rounded-xl px-3.5 py-2.5 text-xs text-stone-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#C9A227]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-stone-700 uppercase tracking-wider mb-1">
                        Phone Number *
                      </label>
                      <input
                        type="tel"
                        required
                        value={addressForm.phone}
                        onChange={(e) => setAddressForm({ ...addressForm, phone: e.target.value })}
                        className="w-full bg-[#FAF8F1] border border-stone-300 rounded-xl px-3.5 py-2.5 text-xs text-stone-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#C9A227]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-stone-700 uppercase tracking-wider mb-1">
                        Email Address
                      </label>
                      <input
                        type="email"
                        value={addressForm.email}
                        onChange={(e) => setAddressForm({ ...addressForm, email: e.target.value })}
                        className="w-full bg-[#FAF8F1] border border-stone-300 rounded-xl px-3.5 py-2.5 text-xs text-stone-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#C9A227]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[11px] font-bold text-stone-700 uppercase tracking-wider mb-1">
                        Address Line (Flat, Door No, Building, Street) *
                      </label>
                      <input
                        type="text"
                        required
                        value={addressForm.addressLine}
                        onChange={(e) => setAddressForm({ ...addressForm, addressLine: e.target.value })}
                        placeholder="e.g. No. 42, Kumaran Road, 2nd Floor"
                        className="w-full bg-[#FAF8F1] border border-stone-300 rounded-xl px-3.5 py-2.5 text-xs text-stone-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#C9A227]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-stone-700 uppercase tracking-wider mb-1">
                        Area / Locality
                      </label>
                      <input
                        type="text"
                        value={addressForm.areaLocality}
                        onChange={(e) => setAddressForm({ ...addressForm, areaLocality: e.target.value })}
                        placeholder="e.g. Near Old Bus Stand, Gandhinagar"
                        className="w-full bg-[#FAF8F1] border border-stone-300 rounded-xl px-3.5 py-2.5 text-xs text-stone-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#C9A227]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-[11px] font-bold text-stone-700 uppercase tracking-wider mb-1">
                        City / Town *
                      </label>
                      <input
                        type="text"
                        required
                        value={addressForm.city}
                        onChange={(e) => setAddressForm({ ...addressForm, city: e.target.value })}
                        placeholder="e.g. Tiruppur"
                        className="w-full bg-[#FAF8F1] border border-stone-300 rounded-xl px-3.5 py-2.5 text-xs text-stone-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#C9A227]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-stone-700 uppercase tracking-wider mb-1">
                        State *
                      </label>
                      <select
                        value={addressForm.state}
                        onChange={(e) => setAddressForm({ ...addressForm, state: e.target.value })}
                        className="w-full bg-[#FAF8F1] border border-stone-300 rounded-xl px-3.5 py-2.5 text-xs text-stone-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#C9A227]"
                      >
                        {INDIAN_STATES.map((st) => (
                          <option key={st} value={st}>{st}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-stone-700 uppercase tracking-wider mb-1">
                        PIN / Postal Code *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={6}
                        value={addressForm.pincode}
                        onChange={(e) => setAddressForm({ ...addressForm, pincode: e.target.value })}
                        placeholder="641601"
                        className="w-full bg-[#FAF8F1] border border-stone-300 rounded-xl px-3.5 py-2.5 text-xs font-mono font-bold text-stone-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#C9A227]"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end gap-3 pt-3">
                    <button
                      type="button"
                      onClick={() => setIsEditingAddress(false)}
                      className="px-4 py-2.5 border border-stone-300 rounded-xl text-stone-700 text-xs font-semibold hover:bg-stone-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSavingAddress}
                      className="px-6 py-2.5 bg-[#064E3B] text-[#FAF8F1] hover:bg-[#0B3D2E] text-xs font-bold uppercase tracking-wider rounded-xl shadow-xs transition-colors disabled:opacity-50"
                    >
                      {isSavingAddress ? "Saving..." : "Save Delivery Address"}
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* PRIORITY 1 & 2: Customer Orders History Section */}
            <div className="bg-[#FFFFFF] border border-[#E8E2D5] rounded-2xl p-6 sm:p-8 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-[#E8E2D5] mb-6 gap-3">
                <div>
                  <h3 className="font-display text-xl font-bold text-[#171A18]">
                    My Orders & Consignments
                  </h3>
                  <p className="text-xs text-[#5C635E] mt-0.5">
                    View your verified order details, dispatch status, courier partner, and tracking numbers.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={loadCustomerOrders}
                  className="text-xs font-bold text-[#064E3B] hover:text-[#C9A227] inline-flex items-center gap-1 self-start sm:self-auto cursor-pointer"
                >
                  <span>🔄 Refresh Orders</span>
                </button>
              </div>

              {loadingOrders ? (
                <div className="py-12 text-center text-xs text-[#5C635E]">
                  <div className="w-6 h-6 border-2 border-[#C9A227] border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                  <span>Loading your orders...</span>
                </div>
              ) : customerOrders.length === 0 ? (
                <div className="py-12 text-center text-xs text-[#5C635E] space-y-3">
                  <div className="text-4xl">🛍️</div>
                  <p className="font-display text-base font-bold text-[#171A18]">No orders found yet</p>
                  <p className="max-w-xs mx-auto">
                    You haven't placed an order yet. Explore our handcrafted cotton nighties, unstitched salwar suits, and cord sets.
                  </p>
                  <Link
                    to="/shop"
                    className="inline-block px-5 py-2.5 bg-[#064E3B] text-[#FAF8F1] text-xs font-bold uppercase tracking-wider rounded-xl shadow-xs hover:bg-[#0B3D2E] transition-all"
                  >
                    Start Shopping
                  </Link>
                </div>
              ) : (
                <div className="space-y-4">
                  {customerOrders.map((ord) => (
                    <div
                      key={ord.id}
                      className="border border-[#E8E2D5] rounded-xl p-4 sm:p-5 hover:border-[#C9A227] transition-all bg-[#FAF8F1]/40"
                    >
                      {/* Order Header */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-[#E8E2D5] gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-sm text-[#064E3B]">Order ID: #{ord.id}</span>
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${getStatusBadge(ord.status)}`}>
                            {ord.status}
                          </span>
                        </div>
                        <div className="text-xs text-[#5C635E]">
                          Order Date: {new Date(ord.createdAt).toLocaleDateString("en-IN", { month: "short", day: "numeric", year: "numeric" })}
                        </div>
                      </div>

                      {/* PRIORITY 1: Courier Tracking Highlight Banner */}
                      {(ord.stCourierTrackingId || ord.trackingId) ? (
                        <div className="my-3 p-3 bg-white rounded-xl border border-emerald-300 shadow-2xs flex flex-wrap items-center justify-between gap-3 text-xs">
                          <div>
                            <span className="text-[10px] uppercase font-bold text-[#5C635E] block">Courier Partner</span>
                            <span className="font-bold text-[#171A18]">{ord.courierName || "ST Courier"}</span>
                          </div>
                          <div>
                            <span className="text-[10px] uppercase font-bold text-[#5C635E] block">Tracking ID / AWB</span>
                            <span className="font-mono font-bold text-[#064E3B] bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                              {ord.stCourierTrackingId || ord.trackingId}
                            </span>
                          </div>
                          {ord.dispatchDate && (
                            <div>
                              <span className="text-[10px] uppercase font-bold text-[#5C635E] block">Dispatched On</span>
                              <span className="font-medium text-stone-700">{ord.dispatchDate}</span>
                            </div>
                          )}
                          <a
                            href={ord.trackingUrl || `https://stcourier.com/track-consignment?awb=${encodeURIComponent(ord.stCourierTrackingId || ord.trackingId || "")}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 bg-[#064E3B] hover:bg-[#0B3D2E] text-white rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition-colors shadow-2xs"
                          >
                            <span>Track on ST Courier →</span>
                          </a>
                        </div>
                      ) : (
                        <div className="my-2.5 p-2.5 bg-amber-50/60 rounded-xl border border-amber-200/60 text-[11px] text-amber-900 flex items-center justify-between">
                          <span>📦 Awaiting Courier Dispatch — ST Courier AWB will appear here once dispatched.</span>
                        </div>
                      )}

                      {/* Items row */}
                      <div className="py-3 flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div className="flex items-center gap-3 overflow-x-auto py-1">
                          {ord.items.slice(0, 3).map((it, idx) => (
                            <div key={idx} className="flex items-center gap-2.5 shrink-0 bg-white/90 p-1.5 rounded-xl border border-stone-200 shadow-2xs">
                              <img
                                src={it.image || DEFAULT_FALLBACK_ORDER_IMG}
                                alt={it.productName || "Product"}
                                className="w-11 h-13 object-cover rounded-lg border border-stone-200 shrink-0 bg-stone-100"
                                onError={(e) => {
                                  (e.currentTarget as HTMLImageElement).src = DEFAULT_FALLBACK_ORDER_IMG;
                                }}
                              />
                              <div className="text-xs pr-1">
                                <p className="font-bold text-[#171A18] max-w-[150px] truncate" title={it.productName}>
                                  {it.productName || "Pure Cotton Nighty"}
                                </p>
                                <p className="text-[10px] text-[#5C635E] mt-0.5">
                                  Size: <span className="font-semibold text-[#064E3B]">{it.size}</span>
                                  {it.color && it.color !== "Standard" && (
                                    <span> • {it.color}</span>
                                  )}
                                  <span> • Qty: {it.quantity}</span>
                                </p>
                                <p className="text-[11px] font-bold text-[#064E3B] mt-0.5">
                                  ₹{(it.price * it.quantity).toLocaleString("en-IN")}
                                </p>
                              </div>
                            </div>
                          ))}
                          {ord.items.length > 3 && (
                            <button
                              type="button"
                              onClick={() => setSelectedOrderModal(ord)}
                              className="text-xs font-bold text-[#064E3B] bg-white border border-[#C9A227]/40 hover:bg-[#064E3B] hover:text-white px-3 py-2 rounded-xl transition-all shrink-0 cursor-pointer shadow-2xs"
                            >
                              +{ord.items.length - 3} more items
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-4 justify-between sm:justify-end">
                          <div className="text-right">
                            <span className="text-[10px] text-[#5C635E] uppercase block">Total</span>
                            <span className="font-display font-bold text-sm text-[#064E3B]">
                              ₹{ord.total.toLocaleString("en-IN")}
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setTrackInput(ord.trackingId || ord.id);
                                handleTrackQuery(ord.trackingId || ord.id);
                                window.scrollTo({ top: 120, behavior: "smooth" });
                              }}
                              className="px-3.5 py-2 bg-[#064E3B] text-[#FAF8F1] hover:bg-[#0B3D2E] text-xs font-bold uppercase tracking-wider rounded-lg shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                            >
                              <span>🚚 Track Consignment</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setSelectedOrderModal(ord)}
                              className="px-3 py-2 border border-stone-300 hover:border-stone-400 text-stone-700 text-xs font-bold rounded-lg hover:bg-stone-50 transition-colors cursor-pointer"
                            >
                              Order Details
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          /* Customer Sign In Portal (Email / Phone + Password & OTP Recovery) */
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
            <div className="bg-[#FFFFFF] border-2 border-[#C9A227]/30 rounded-2xl p-6 sm:p-8 shadow-sm">
              <div className="mb-6">
                <span className="text-[10px] uppercase tracking-[0.2em] font-bold text-[#C9A227] block mb-1">
                  Customer Portal
                </span>
                <h3 className="font-display text-2xl font-bold text-[#064E3B]">
                  {showForgotPassword ? "Reset Your Password" : "Sign In to My Account"}
                </h3>
                <p className="text-xs text-[#5C635E] mt-1">
                  {showForgotPassword
                    ? "Enter your registered email address or mobile number to receive a 6-digit OTP code."
                    : "Enter your mobile number or email address to access your orders, track consignments, and manage saved delivery addresses."}
                </p>
              </div>

              {/* Forgot Password Flow */}
              {showForgotPassword ? (
                <div className="space-y-4">
                  {forgotMsg && (
                    <div className="p-3 bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs rounded-xl">
                      ✓ {forgotMsg}
                    </div>
                  )}
                  {forgotErr && (
                    <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl">
                      ⚠️ {forgotErr}
                    </div>
                  )}

                  {forgotStep === 1 ? (
                    <form onSubmit={handleRequestOtp} className="space-y-4">
                      <div>
                        <label className="block text-xs font-bold text-[#171A18] uppercase tracking-wider mb-1.5">
                          Registered Email Address or Mobile Number *
                        </label>
                        <input
                          type="text"
                          required
                          value={forgotIdentifier}
                          onChange={(e) => setForgotIdentifier(e.target.value)}
                          placeholder="e.g. customer@example.com or 9840123456"
                          className="w-full bg-[#FAF8F1] border border-[#E8E2D5] focus:border-[#C9A227] focus:bg-white rounded-xl px-4 py-3 text-sm text-[#171A18] focus:outline-none transition-colors"
                        />
                        <p className="text-[10px] text-[#5C635E] mt-1">
                          A 6-digit recovery OTP will be delivered immediately to your registered email.
                        </p>
                      </div>

                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setShowForgotPassword(false);
                            setForgotErr(null);
                            setForgotMsg(null);
                          }}
                          className="px-4 py-3 border border-stone-300 text-stone-700 text-xs font-bold uppercase rounded-xl hover:bg-stone-50 transition-all cursor-pointer"
                        >
                          Back to Sign In
                        </button>
                        <button
                          type="submit"
                          disabled={isSendingOtp}
                          className="flex-1 py-3 bg-[#064E3B] text-white hover:bg-[#0B3D2E] text-xs font-bold uppercase tracking-wider rounded-xl shadow-md transition-all cursor-pointer disabled:opacity-50"
                        >
                          {isSendingOtp ? "Sending 6-Digit OTP..." : "Send Verification OTP →"}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <form onSubmit={handleExecuteReset} className="space-y-4">
                      <div>
                        <label className="block text-xs font-bold text-[#171A18] uppercase tracking-wider mb-1.5">
                          6-Digit Verification OTP *
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={6}
                          value={forgotOtp}
                          onChange={(e) => setForgotOtp(e.target.value)}
                          placeholder="Enter 6-digit OTP (e.g. 123456)"
                          className="w-full bg-[#FAF8F1] border border-[#E8E2D5] focus:border-[#C9A227] focus:bg-white rounded-xl px-4 py-3 text-sm font-mono tracking-widest text-center text-[#171A18] focus:outline-none transition-colors"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[#171A18] uppercase tracking-wider mb-1.5">
                          New Secure Password (min 6 characters) *
                        </label>
                        <input
                          type="password"
                          required
                          minLength={6}
                          value={forgotNewPassword}
                          onChange={(e) => setForgotNewPassword(e.target.value)}
                          placeholder="••••••••"
                          className="w-full bg-[#FAF8F1] border border-[#E8E2D5] focus:border-[#C9A227] focus:bg-white rounded-xl px-4 py-3 text-sm text-[#171A18] focus:outline-none transition-colors"
                        />
                      </div>

                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setForgotStep(1)}
                          className="px-4 py-3 border border-stone-300 text-stone-700 text-xs font-bold uppercase rounded-xl hover:bg-stone-50 transition-all cursor-pointer"
                        >
                          Resend OTP
                        </button>
                        <button
                          type="submit"
                          disabled={isResetting}
                          className="flex-1 py-3 bg-[#064E3B] text-white hover:bg-[#0B3D2E] text-xs font-bold uppercase tracking-wider rounded-xl shadow-md transition-all cursor-pointer disabled:opacity-50"
                        >
                          {isResetting ? "Updating Password..." : "Update Password & Sign In →"}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              ) : (
                /* Standard Sign In Form */
                <>
                  {authError && (
                    <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl mb-4">
                      ⚠️ {authError}
                    </div>
                  )}

                  <form onSubmit={handleSignIn} className="space-y-4">
                    {/* Individual Enter Box 1: Mobile Number */}
                    <div>
                      <label className="block text-xs font-bold text-[#171A18] uppercase tracking-wider mb-1.5">
                        Mobile Number
                      </label>
                      <div className="flex items-center rounded-xl border border-[#E8E2D5] bg-[#FAF8F1] focus-within:border-[#C9A227] focus-within:bg-white overflow-hidden transition-colors">
                        <span className="px-3.5 py-3 bg-stone-100 text-stone-700 text-xs font-bold font-mono border-r border-[#E8E2D5] flex items-center gap-1 shrink-0 select-none">
                          <span>🇮🇳</span>
                          <span>+91</span>
                        </span>
                        <input
                          type="tel"
                          maxLength={10}
                          value={authPhone}
                          onChange={(e) => setAuthPhone(e.target.value.replace(/[^0-9]/g, "").slice(0, 10))}
                          placeholder="e.g. 98401 23456"
                          className="w-full bg-transparent px-4 py-3 text-sm font-mono text-[#171A18] placeholder:font-sans placeholder:text-stone-400 focus:outline-none"
                        />
                      </div>
                      <p className="text-[10px] text-[#5C635E] mt-1">
                        10-digit mobile number for order delivery & tracking alerts.
                      </p>
                    </div>

                    {/* Divider */}
                    <div className="relative flex items-center justify-center my-2">
                      <div className="w-full border-t border-[#E8E2D5]" />
                      <span className="absolute bg-white px-3 text-[10px] font-bold uppercase tracking-wider text-stone-400 select-none">
                        OR / AND
                      </span>
                    </div>

                    {/* Individual Enter Box 2: Email Address */}
                    <div>
                      <label className="block text-xs font-bold text-[#171A18] uppercase tracking-wider mb-1.5">
                        Email Address
                      </label>
                      <input
                        type="email"
                        value={authEmail}
                        onChange={(e) => setAuthEmail(e.target.value)}
                        placeholder="e.g. customer@example.com"
                        className="w-full bg-[#FAF8F1] border border-[#E8E2D5] focus:border-[#C9A227] focus:bg-white rounded-xl px-4 py-3 text-sm text-[#171A18] focus:outline-none transition-colors"
                      />
                      <p className="text-[10px] text-[#5C635E] mt-1">
                        Used for tax invoices, order receipts, and OTP password recovery.
                      </p>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="block text-xs font-bold text-[#171A18] uppercase tracking-wider">
                          Password (Optional for Instant Sign-In)
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            setForgotIdentifier(authEmail || authPhone);
                            setShowForgotPassword(true);
                            setForgotErr(null);
                            setForgotMsg(null);
                          }}
                          className="text-xs font-semibold text-[#064E3B] hover:text-[#C9A227] hover:underline cursor-pointer"
                        >
                          Forgot Password?
                        </button>
                      </div>
                      <input
                        type="password"
                        value={authPassword}
                        onChange={(e) => setAuthPassword(e.target.value)}
                        placeholder="Enter password..."
                        className="w-full bg-[#FAF8F1] border border-[#E8E2D5] focus:border-[#C9A227] focus:bg-white rounded-xl px-4 py-3 text-sm text-[#171A18] focus:outline-none transition-colors"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#171A18] uppercase tracking-wider mb-1.5">
                        Your Full Name (Optional)
                      </label>
                      <input
                        type="text"
                        value={authName}
                        onChange={(e) => setAuthName(e.target.value)}
                        placeholder="e.g. Priya Rajendran"
                        className="w-full bg-[#FAF8F1] border border-[#E8E2D5] focus:border-[#C9A227] focus:bg-white rounded-xl px-4 py-3 text-sm text-[#171A18] focus:outline-none transition-colors"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="w-full py-3.5 bg-[#064E3B] text-[#FAF8F1] hover:bg-[#0B3D2E] text-xs font-bold uppercase tracking-[0.16em] rounded-xl shadow-md transition-all mt-2 cursor-pointer disabled:opacity-50"
                    >
                      {isSubmitting ? "Signing in..." : "Sign In to My Account →"}
                    </button>
                  </form>

                  {/* Demo Quick Logins */}
                  <div className="mt-8 pt-6 border-t border-[#E8E2D5]">
                    <span className="text-[10px] uppercase font-bold text-[#5C635E] tracking-wider block mb-2">
                      Instant One-Click Customer Login:
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {[
                        { name: "Priya Rajendran", phone: "9840123456", email: "priya@example.com" },
                        { name: "Saranya Devi", phone: "9789054321", email: "saranya@example.com" },
                      ].map((demo) => (
                        <button
                          key={demo.phone}
                          type="button"
                          onClick={async () => {
                            setAuthPhone(demo.phone);
                            setAuthEmail(demo.email);
                            setAuthName(demo.name);
                            await login(demo.phone, "", demo.name, { phone: demo.phone, email: demo.email });
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#FAF8F1] border border-[#C9A227]/40 hover:bg-[#C9A227]/10 text-xs text-[#064E3B] font-semibold transition-colors cursor-pointer flex items-center gap-1.5"
                        >
                          <span>👤</span>
                          <span>{demo.name} ({demo.phone})</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Privileges Card */}
            <div className="bg-[#0B3D2E] text-[#FAF8F1] rounded-2xl p-6 sm:p-8 relative overflow-hidden border border-[#C9A227]/30 shadow-md">
              <div className="absolute top-0 right-0 w-36 h-36 bg-[radial-gradient(#C9A227_1px,transparent_1px)] [background-size:16px_16px] opacity-20 pointer-events-none" />
              <span className="text-xs uppercase tracking-[0.25em] text-[#C9A227] font-bold block mb-2">
                Boutique Privileges
              </span>
              <h3 className="font-display text-2xl font-bold text-[#FAF8F1] mb-4">
                Why Sign In with Nithi Collections?
              </h3>

              <ul className="space-y-4 text-xs text-[#FAF8F1]/85">
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-[#C9A227] text-[#064E3B] flex items-center justify-center font-bold shrink-0 text-xs">
                    ✦
                  </span>
                  <div>
                    <strong className="text-white block">Order & Courier Tracking:</strong>
                    Direct live courier dispatch tracking ID and status for every parcel.
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-[#C9A227] text-[#064E3B] flex items-center justify-center font-bold shrink-0 text-xs">
                    ✦
                  </span>
                  <div>
                    <strong className="text-white block">Saved Delivery Addresses:</strong>
                    Save and reuse delivery addresses across Tamil Nadu and Pan-India.
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-[#C9A227] text-[#064E3B] flex items-center justify-center font-bold shrink-0 text-xs">
                    ✦
                  </span>
                  <div>
                    <strong className="text-white block">Order History:</strong>
                    Review past product sizes, types, and tax invoices anytime.
                  </div>
                </li>
              </ul>
            </div>
          </div>
        )}

        {/* Order Details Modal */}
        {selectedOrderModal && (
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-2xl border border-stone-200 max-w-lg w-full p-6 text-stone-800 text-xs animate-in zoom-in-95 duration-150 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between pb-3 border-b border-stone-200 mb-4">
                <div>
                  <span className="text-[10px] uppercase font-bold text-[#C9A227] tracking-wider block">
                    Verified Order Details
                  </span>
                  <div className="flex items-center gap-2 mt-0.5">
                    <h3 className="font-display font-bold text-xl text-stone-900">
                      Order #{selectedOrderModal.id}
                    </h3>
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border uppercase tracking-wider ${getStatusBadge(selectedOrderModal.status)}`}>
                      {selectedOrderModal.status}
                    </span>
                  </div>
                  <span className="text-[11px] text-[#5C635E]">
                    Placed on {new Date(selectedOrderModal.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedOrderModal(null)}
                  className="w-8 h-8 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-600 flex items-center justify-center text-sm font-bold transition-colors cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-4">
                {/* Delivery Address & Customer Info */}
                <div className="p-3.5 bg-[#FAF8F1] rounded-xl border border-[#E8E2D5] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-stone-900 text-sm">📍 Delivery Address</span>
                    <span className="font-mono text-stone-600 text-[11px]">📞 {selectedOrderModal.customerPhone}</span>
                  </div>
                  <p className="font-semibold text-stone-800">{selectedOrderModal.customerName}</p>
                  <p className="text-stone-600 leading-relaxed">{selectedOrderModal.shippingAddress || selectedOrderModal.shippingState}</p>
                </div>

                {/* Dispatch & Tracking Info */}
                <div className="p-3.5 bg-emerald-50/60 rounded-xl border border-emerald-200/80 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] uppercase font-bold text-emerald-900 tracking-wider">🚚 Courier & Consignment Status</span>
                    <span className="text-[10px] text-emerald-800 font-semibold">{selectedOrderModal.dispatchDate || "Within 24–48 hours"}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-[10px] text-stone-500 uppercase block font-semibold">Courier Partner</span>
                      <span className="font-bold text-stone-900">{selectedOrderModal.courierName || "Standard Express Courier"}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-stone-500 uppercase block font-semibold">Tracking ID / AWB</span>
                      {selectedOrderModal.trackingId ? (
                        <div className="flex flex-col gap-1.5 mt-0.5">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-bold text-[#064E3B] bg-emerald-100 px-2 py-0.5 rounded border border-emerald-300 text-xs">
                              {selectedOrderModal.trackingId}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopyTrackingId(selectedOrderModal.trackingId || "")}
                              className="px-1.5 py-0.5 text-[10px] bg-white border border-stone-300 rounded hover:border-[#064E3B] cursor-pointer"
                              title="Copy Tracking ID"
                            >
                              {copiedTrackId === selectedOrderModal.trackingId ? "✓" : "📋"}
                            </button>
                          </div>
                          <a
                            href={`https://stcourier.com/track-consignment?awb=${encodeURIComponent(selectedOrderModal.trackingId)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#064E3B] text-white text-[11px] font-bold hover:bg-[#0B3D2E] transition-colors w-fit"
                          >
                            <span>🚚 Track on ST Courier Portal →</span>
                          </a>
                        </div>
                      ) : (
                        <span className="text-amber-800 font-medium text-[11px]">Awaiting Courier Dispatch</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Payment Method Banner */}
                <div className="flex items-center justify-between p-3 bg-stone-50 rounded-xl border border-stone-200 text-xs">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-stone-500 block">Payment Method</span>
                    <span className="font-bold text-stone-900">
                      {selectedOrderModal.paymentMethod === "COD" || selectedOrderModal.paymentMethod?.toLowerCase() === "cod"
                        ? "💵 Cash on Delivery (COD)"
                        : "💳 Online Payment (Prepaid)"}
                    </span>
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-[10px] font-bold border bg-white border-stone-300 text-stone-700">
                    Payment: {selectedOrderModal.paymentMethod === "COD" || selectedOrderModal.paymentMethod?.toLowerCase() === "cod" ? "Pay on Delivery" : "Paid"}
                  </span>
                </div>

                {/* Items */}
                <div>
                  <span className="font-bold uppercase tracking-wider text-stone-600 text-[10px] block mb-2">
                    Purchased Products ({selectedOrderModal.items.length})
                  </span>
                  <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                    {selectedOrderModal.items.map((it, idx) => (
                      <div key={idx} className="flex items-center justify-between p-2.5 bg-stone-50 rounded-xl border border-stone-200">
                        <div className="flex items-center gap-3">
                          <img
                            src={it.image || DEFAULT_FALLBACK_ORDER_IMG}
                            alt={it.productName || "Product"}
                            className="w-12 h-14 object-cover rounded-lg border border-stone-200 shrink-0 bg-stone-100"
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).src = DEFAULT_FALLBACK_ORDER_IMG;
                            }}
                          />
                          <div>
                            <p className="font-bold text-stone-900 line-clamp-1">{it.productName || "Pure Cotton Nighty"}</p>
                            <p className="text-[10px] text-stone-500 mt-0.5">
                              Size: <span className="font-semibold text-[#064E3B]">{it.size}</span>
                              {it.color && it.color !== "Standard" && (
                                <span> • {it.color}</span>
                              )}
                              <span> • Qty: {it.quantity}</span>
                              <span> • ₹{it.price} each</span>
                            </p>
                          </div>
                        </div>
                        <span className="font-bold text-stone-900 text-xs shrink-0">
                          ₹{(it.price * it.quantity).toLocaleString("en-IN")}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Totals */}
                <div className="pt-3 border-t border-stone-200 space-y-1.5 text-xs">
                  <div className="flex justify-between text-stone-600">
                    <span>Subtotal:</span>
                    <span className="font-mono">₹{selectedOrderModal.subtotal.toLocaleString("en-IN")}</span>
                  </div>
                  {selectedOrderModal.discount > 0 && (
                    <div className="flex justify-between text-emerald-700 font-semibold">
                      <span>Combo / Coupon Discount:</span>
                      <span className="font-mono">-₹{selectedOrderModal.discount.toLocaleString("en-IN")}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-stone-600">
                    <span>CGST (2.5%):</span>
                    <span className="font-mono">₹{selectedOrderModal.cgst ?? Math.round(((selectedOrderModal.subtotal - selectedOrderModal.discount) * 0.025))}</span>
                  </div>
                  <div className="flex justify-between text-stone-600">
                    <span>SGST (2.5%):</span>
                    <span className="font-mono">₹{selectedOrderModal.sgst ?? Math.round(((selectedOrderModal.subtotal - selectedOrderModal.discount) * 0.025))}</span>
                  </div>
                  <div className="flex justify-between text-stone-600">
                    <span>Delivery (ST Courier):</span>
                    <span className="font-bold text-emerald-700">FREE (₹0)</span>
                  </div>
                  <div className="flex justify-between font-bold text-stone-900 text-sm pt-2 border-t">
                    <span>Total Amount (incl. 5% Tax):</span>
                    <span className="text-[#064E3B] font-display text-base">₹{selectedOrderModal.total.toLocaleString("en-IN")}</span>
                  </div>
                </div>
              </div>

              <div className="mt-6 flex justify-end gap-2.5 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => {
                    const idToTrack = selectedOrderModal.trackingId || selectedOrderModal.id;
                    setTrackInput(idToTrack);
                    setSelectedOrderModal(null);
                    handleTrackQuery(idToTrack);
                    window.scrollTo({ top: 120, behavior: "smooth" });
                  }}
                  className="px-4 py-2.5 bg-[#064E3B] text-[#FAF8F1] text-xs font-bold uppercase tracking-wider rounded-xl hover:bg-[#0B3D2E] transition-all cursor-pointer shadow-xs flex items-center gap-1.5"
                >
                  <span>🚚 Track Consignment</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedOrderModal(null)}
                  className="px-4 py-2.5 border border-stone-300 text-stone-700 text-xs font-bold uppercase tracking-wider rounded-xl hover:bg-stone-50 transition-colors cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
