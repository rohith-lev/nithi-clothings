import { useState, useEffect, useCallback } from "react";
import { useParams, useNavigate, Link } from "react-router";
import {
  ArrowLeft,
  Printer,
  Download,
  Package,
  Truck,
  User,
  MapPin,
  CreditCard,
  FileText,
  CheckCircle2,
  ExternalLink,
  Phone,
  Mail,
  Save,
  Clock,
  AlertCircle,
} from "lucide-react";
import { adminApi } from "../../services/api";

interface OrderLineItem {
  productId: string;
  productName: string;
  sku?: string;
  category?: string;
  selectedSize?: string;
  size?: string;
  selectedColor?: string;
  color?: string;
  selectedType?: string;
  quantity: number;
  price: number;
  discount?: number;
  finalPrice?: number;
  image?: string;
}

interface DetailedOrder {
  _id?: string;
  orderId: string;
  customerId?: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  shippingAddress: string;
  shippingCity?: string;
  shippingState?: string;
  shippingPincode?: string;
  billingAddress?: string;
  billingCity?: string;
  billingState?: string;
  billingPincode?: string;
  items: OrderLineItem[];
  subtotal: number;
  shippingFee: number;
  codFee?: number;
  discount: number;
  tax: number;
  cgst: number;
  sgst: number;
  total: number;
  codAdvanceAmount: number;
  balanceOnDelivery: number;
  paymentMethod: string;
  paymentStatus: string;
  orderStatus: string;
  paymentReference?: string;
  courierName?: string;
  trackingId?: string;
  stCourierTrackingId?: string;
  trackingUrl?: string;
  dispatchDate?: string;
  invoiceNumber?: string;
  notes?: string;
  createdAt: string;
  updatedAt?: string;
}

const FULFILLMENT_STAGES = [
  "Pending",
  "Confirmed",
  "Processing",
  "Packed",
  "Shipped",
  "Delivered",
] as const;

const ALL_ORDER_STATUSES = [
  "Pending",
  "Confirmed",
  "Processing",
  "Packed",
  "Shipped",
  "Delivered",
  "Cancelled",
  "Returned",
] as const;

const PAYMENT_STATUSES = ["Pending", "Paid", "Failed", "Refunded"] as const;

const STATUS_BADGE_MAP: Record<string, string> = {
  Pending: "bg-amber-50 text-amber-900 border-amber-200",
  Confirmed: "bg-blue-50 text-blue-900 border-blue-200",
  Processing: "bg-indigo-50 text-indigo-900 border-indigo-200",
  Packed: "bg-purple-50 text-purple-900 border-purple-200",
  Shipped: "bg-teal-50 text-teal-900 border-teal-200",
  Delivered: "bg-emerald-50 text-emerald-900 border-emerald-200",
  Cancelled: "bg-rose-50 text-rose-900 border-rose-200",
  Returned: "bg-stone-100 text-stone-800 border-stone-300",
};

const PAYMENT_BADGE_MAP: Record<string, string> = {
  Paid: "bg-emerald-50 text-emerald-800 border-emerald-200",
  Pending: "bg-amber-50 text-amber-800 border-amber-200",
  Failed: "bg-rose-50 text-rose-800 border-rose-200",
  Refunded: "bg-stone-100 text-stone-700 border-stone-300",
};

export default function AdminOrderDetail() {
  const { orderId } = useParams<{ orderId: string }>();
  const navigate = useNavigate();

  const [order, setOrder] = useState<DetailedOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Editable fields
  const [orderStatus, setOrderStatus] = useState("Pending");
  const [paymentStatus, setPaymentStatus] = useState("Pending");
  const [courierName, setCourierName] = useState("ST Courier");
  const [trackingId, setTrackingId] = useState("");
  const [trackingUrl, setTrackingUrl] = useState("");
  const [dispatchDate, setDispatchDate] = useState("");
  const [notes, setNotes] = useState("");

  const [storeInfo, setStoreInfo] = useState({
    storeName: "Nithi Collection",
    storeAddress:
      "No. 45, Avinashi Main Road, Kumaran Nagar, Tiruppur, Tamil Nadu - 641603",
    supportPhone: "+91 98765 43210",
  });

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  useEffect(() => {
    try {
      const raw = localStorage.getItem("nithi_db_settings_v4");
      if (raw) {
        const parsed = JSON.parse(raw);
        setStoreInfo({
          storeName: parsed.storeName || "Nithi Collection",
          storeAddress:
            parsed.storeAddress ||
            "No. 45, Avinashi Main Road, Kumaran Nagar, Tiruppur, Tamil Nadu - 641603",
          supportPhone: parsed.supportPhone || "+91 98765 43210",
        });
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const fetchOrder = useCallback(async () => {
    if (!orderId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}`);
      const json = await res.json();
      if (!res.ok || !json.success || !json.data) {
        setError(json.error || "Order not found");
        setOrder(null);
      } else {
        const o: DetailedOrder = json.data;
        setOrder(o);
        setOrderStatus(o.orderStatus || "Pending");
        setPaymentStatus(o.paymentStatus || "Pending");
        setCourierName(o.courierName || "ST Courier");
        setTrackingId(o.stCourierTrackingId || o.trackingId || "");
        setTrackingUrl(o.trackingUrl || "");
        setDispatchDate(o.dispatchDate || "");
        setNotes(o.notes || "");
      }
    } catch (err) {
      setError((err as Error).message || "Failed to load order details");
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    fetchOrder();
  }, [fetchOrder]);

  const handleQuickStatusChange = async (nextStatus: string) => {
    if (!order) return;
    setOrderStatus(nextStatus);
    setSaving(true);
    const res = await adminApi.updateOrderStatus(order.orderId, nextStatus);
    setSaving(false);
    if (res.success) {
      setOrder((prev) => (prev ? { ...prev, orderStatus: nextStatus } : prev));
      showToast(`Order #${order.orderId} updated to ${nextStatus}`);
    } else {
      setOrderStatus(order.orderStatus);
      showToast(res.error || "Failed to update status");
    }
  };

  const handlePaymentStatusChange = async (nextPayStatus: string) => {
    if (!order) return;
    setPaymentStatus(nextPayStatus);
    setSaving(true);
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(order.orderId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentStatus: nextPayStatus }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setOrder((prev) =>
          prev ? { ...prev, paymentStatus: nextPayStatus } : prev
        );
        showToast(`Payment status updated to ${nextPayStatus}`);
      } else {
        setPaymentStatus(order.paymentStatus);
        showToast(json.error || "Failed to update payment status");
      }
    } catch {
      setPaymentStatus(order.paymentStatus);
      showToast("Network error updating payment status");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveLogisticsAndNotes = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order) return;
    setSaving(true);
    const cleanTracking = trackingId.trim();
    const cleanCourier = courierName.trim() || "ST Courier";
    const computedUrl =
      trackingUrl.trim() ||
      (cleanTracking
        ? cleanCourier.toLowerCase().includes("st")
          ? `https://stcourier.com/track-consignment?awb=${encodeURIComponent(cleanTracking)}`
          : `https://www.google.com/search?q=${encodeURIComponent(`${cleanCourier} tracking ${cleanTracking}`)}`
        : "");

    let saveOk = false;
    let saveError = "Failed to save dispatch details";
    try {
      const response = await fetch(`/api/orders/${encodeURIComponent(order.orderId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderStatus,
          courierName: cleanCourier,
          trackingId: cleanTracking,
          stCourierTrackingId: cleanTracking,
          trackingUrl: computedUrl,
          dispatchDate: dispatchDate.trim(),
          notes: notes.trim(),
        }),
      });
      const json = await response.json();
      saveOk = response.ok && Boolean(json?.success);
      if (!saveOk && json?.error) saveError = json.error;
    } catch (err) {
      saveError = (err as Error).message || saveError;
    }
    setSaving(false);
    if (saveOk) {
      setTrackingUrl(computedUrl);
      setOrder((prev) =>
        prev
          ? {
              ...prev,
              orderStatus,
              courierName: cleanCourier,
              trackingId: cleanTracking,
              stCourierTrackingId: cleanTracking,
              trackingUrl: computedUrl,
              dispatchDate: dispatchDate.trim(),
              notes: notes.trim(),
            }
          : prev
      );
      showToast("Dispatch details & notes saved");
    } else {
      showToast(saveError);
    }
  };

  const handleDownloadInvoice = () => {
    if (!order) return;
    const invNo = order.invoiceNumber || `INV-${order.orderId}`;
    const isCod = String(order.paymentMethod || "").toLowerCase() === "cod";
    const paidAmount = isCod ? Number(order.codAdvanceAmount || 0) : Number(order.total || 0);
    const dueAmount = isCod
      ? Number(order.balanceOnDelivery ?? Math.max(0, order.total - paidAmount))
      : 0;
    const cgst = Number(
      order.cgst || Math.round(((order.subtotal || 0) - (order.discount || 0)) * 0.025)
    );
    const sgst = Number(
      order.sgst || Math.round(((order.subtotal || 0) - (order.discount || 0)) * 0.025)
    );

    const rowsHtml = (order.items || [])
      .map((item) => {
        const unit = Number(item.finalPrice ?? item.price ?? 0);
        const qty = Number(item.quantity || 1);
        const disc = Number(item.discount || 0);
        const lineSub = Math.max(0, unit * qty - disc);
        const sizeLabel = item.selectedSize || item.size || "Free Size";
        const colorLabel = item.selectedColor || item.color || "Standard";
        return `
          <tr>
            <td style="padding:10px;border-bottom:1px solid #e7e5e4;">
              <strong>${item.productName}</strong><br/>
              <span style="color:#78716c;font-size:11px;">SKU: ${item.sku || "—"} | ${item.category || "Apparel"}</span>
            </td>
            <td style="padding:10px;border-bottom:1px solid #e7e5e4;">${sizeLabel} / ${colorLabel}</td>
            <td style="padding:10px;border-bottom:1px solid #e7e5e4;text-align:center;">${qty}</td>
            <td style="padding:10px;border-bottom:1px solid #e7e5e4;text-align:right;">₹${unit.toLocaleString("en-IN")}</td>
            <td style="padding:10px;border-bottom:1px solid #e7e5e4;text-align:right;">${disc > 0 ? `-₹${disc.toLocaleString("en-IN")}` : "₹0"}</td>
            <td style="padding:10px;border-bottom:1px solid #e7e5e4;text-align:right;font-weight:700;">₹${lineSub.toLocaleString("en-IN")}</td>
          </tr>`;
      })
      .join("");

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Invoice ${invNo} - ${storeInfo.storeName}</title>
</head>
<body style="font-family:system-ui,-apple-system,sans-serif;color:#1c1917;max-width:820px;margin:32px auto;padding:24px;">
  <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #064E3B;padding-bottom:16px;margin-bottom:20px;">
    <div>
      <h1 style="margin:0;color:#064E3B;font-size:24px;">${storeInfo.storeName}</h1>
      <p style="margin:4px 0 0;font-size:12px;color:#57534e;max-width:340px;">${storeInfo.storeAddress}</p>
      <p style="margin:2px 0 0;font-size:12px;color:#57534e;">Support: ${storeInfo.supportPhone}</p>
    </div>
    <div style="text-align:right;">
      <div style="font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#8A5F38;font-weight:700;">Tax Invoice</div>
      <div style="font-size:18px;font-weight:700;margin-top:2px;">${invNo}</div>
      <div style="font-size:12px;color:#57534e;">Order: #${order.orderId}</div>
      <div style="font-size:12px;color:#57534e;">Date: ${new Date(order.createdAt).toLocaleString("en-IN")}</div>
    </div>
  </div>
  <div style="display:flex;justify-content:space-between;gap:24px;margin-bottom:24px;font-size:13px;">
    <div>
      <div style="font-size:11px;text-transform:uppercase;color:#78716c;font-weight:700;margin-bottom:4px;">Billed & Shipped To</div>
      <strong>${order.customerName}</strong><br/>
      ${order.shippingAddress}<br/>
      ${[order.shippingCity, order.shippingState, order.shippingPincode].filter(Boolean).join(", ")}<br/>
      Phone: ${order.customerPhone}${order.customerEmail ? `<br/>Email: ${order.customerEmail}` : ""}
    </div>
    <div style="text-align:right;">
      <div style="font-size:11px;text-transform:uppercase;color:#78716c;font-weight:700;margin-bottom:4px;">Payment & Status</div>
      Method: <strong>${order.paymentMethod}</strong><br/>
      Payment Status: <strong>${order.paymentStatus}</strong><br/>
      Order Status: <strong>${order.orderStatus}</strong>
    </div>
  </div>
  <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:20px;">
    <thead>
      <tr style="background:#faf8f1;text-align:left;font-size:11px;text-transform:uppercase;color:#57534e;">
        <th style="padding:10px;border-bottom:1px solid #d6d3d1;">Item</th>
        <th style="padding:10px;border-bottom:1px solid #d6d3d1;">Variant</th>
        <th style="padding:10px;border-bottom:1px solid #d6d3d1;text-align:center;">Qty</th>
        <th style="padding:10px;border-bottom:1px solid #d6d3d1;text-align:right;">Unit Price</th>
        <th style="padding:10px;border-bottom:1px solid #d6d3d1;text-align:right;">Discount</th>
        <th style="padding:10px;border-bottom:1px solid #d6d3d1;text-align:right;">Subtotal</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div style="margin-left:auto;max-width:320px;font-size:13px;">
    <div style="display:flex;justify-content:space-between;padding:4px 0;"><span>Subtotal:</span><span>₹${Number(order.subtotal || 0).toLocaleString("en-IN")}</span></div>
    ${Number(order.discount || 0) > 0 ? `<div style="display:flex;justify-content:space-between;padding:4px 0;color:#059669;"><span>Discount:</span><span>-₹${Number(order.discount).toLocaleString("en-IN")}</span></div>` : ""}
    <div style="display:flex;justify-content:space-between;padding:4px 0;"><span>CGST (2.5%):</span><span>₹${cgst.toLocaleString("en-IN")}</span></div>
    <div style="display:flex;justify-content:space-between;padding:4px 0;"><span>SGST (2.5%):</span><span>₹${sgst.toLocaleString("en-IN")}</span></div>
    <div style="display:flex;justify-content:space-between;padding:4px 0;"><span>Shipping / COD Fee:</span><span>${Number(order.shippingFee || 0) > 0 ? `₹${Number(order.shippingFee).toLocaleString("en-IN")}` : "FREE"}</span></div>
    <div style="display:flex;justify-content:space-between;padding:8px 0;border-top:2px solid #1c1917;margin-top:6px;font-weight:700;font-size:16px;"><span>Grand Total:</span><span>₹${Number(order.total || 0).toLocaleString("en-IN")}</span></div>
    <div style="display:flex;justify-content:space-between;padding:4px 0;color:#065f46;font-weight:600;"><span>Paid / Advance:</span><span>₹${paidAmount.toLocaleString("en-IN")}</span></div>
    <div style="display:flex;justify-content:space-between;padding:4px 0;color:#92400e;font-weight:600;"><span>Balance Due (COD):</span><span>₹${dueAmount.toLocaleString("en-IN")}</span></div>
  </div>
</body>
</html>`;

    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${invNo}.html`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Downloaded ${invNo}.html`);
  };

  if (loading) {
    return (
      <div className="py-24 flex flex-col items-center justify-center gap-3 text-stone-500">
        <div className="w-8 h-8 border-2 border-[#C9A227] border-t-transparent rounded-full animate-spin" />
        <p className="text-xs font-semibold">Loading order #{orderId}...</p>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="max-w-xl mx-auto my-12 bg-white rounded-3xl border border-stone-200 p-8 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto border border-rose-200">
          <AlertCircle size={24} />
        </div>
        <h2 className="font-display text-xl font-bold text-stone-900">
          Order Not Found
        </h2>
        <p className="text-xs text-stone-500">
          {error || `Could not locate order #${orderId}.`}
        </p>
        <button
          type="button"
          onClick={() => navigate("/admin/orders")}
          className="px-5 py-2.5 rounded-xl bg-[#064E3B] text-white text-xs font-bold hover:bg-[#0B3D2E] transition-colors inline-flex items-center gap-2 cursor-pointer"
        >
          <ArrowLeft size={14} />
          <span>Back to Orders</span>
        </button>
      </div>
    );
  }

  const isCod = String(order.paymentMethod || "").toLowerCase() === "cod";
  const paidAmount = isCod
    ? Number(order.codAdvanceAmount || 0)
    : Number(order.total || 0);
  const balanceDue = isCod
    ? Number(order.balanceOnDelivery ?? Math.max(0, order.total - paidAmount))
    : 0;
  const cgstAmount = Number(
    order.cgst || Math.round(((order.subtotal || 0) - (order.discount || 0)) * 0.025)
  );
  const sgstAmount = Number(
    order.sgst || Math.round(((order.subtotal || 0) - (order.discount || 0)) * 0.025)
  );
  const totalTax = Number(order.tax || cgstAmount + sgstAmount);
  const shippingAndCodFee = Number(order.shippingFee || 0) + Number(order.codFee || 0);
  const invoiceNo = order.invoiceNumber || `INV-${order.orderId}`;

  const hasSeparateBilling =
    Boolean(order.billingAddress?.trim()) &&
    order.billingAddress!.trim().toLowerCase() !==
      order.shippingAddress.trim().toLowerCase();

  const currentStageIndex = FULFILLMENT_STAGES.indexOf(
    order.orderStatus as (typeof FULFILLMENT_STAGES)[number]
  );

  return (
    <div className="space-y-6 font-body pb-12">
      {/* Toast */}
      {toast && (
        <div className="fixed top-6 right-6 z-50 bg-[#041D16] text-white border border-[#C9A227] px-5 py-3.5 rounded-2xl shadow-2xl flex items-center gap-3 text-xs animate-in fade-in slide-in-from-top-4 duration-200 no-print">
          <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />
          <span className="font-semibold">{toast}</span>
        </div>
      )}

      {/* Print-Only Brand Header */}
      <div className="hidden print:flex justify-between items-start border-b-2 border-[#064E3B] pb-4 mb-6">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#064E3B]">
            {storeInfo.storeName}
          </h1>
          <p className="text-xs text-stone-600 max-w-sm mt-1">
            {storeInfo.storeAddress}
          </p>
          <p className="text-xs text-stone-600">Support: {storeInfo.supportPhone}</p>
        </div>
        <div className="text-right">
          <p className="text-[10px] font-bold uppercase tracking-widest text-[#8A5F38]">
            Tax Invoice
          </p>
          <p className="font-mono font-bold text-base text-stone-900">{invoiceNo}</p>
          <p className="text-xs text-stone-500">Order #{order.orderId}</p>
        </div>
      </div>

      {/* Top Navigation & Order Header */}
      <div className="bg-white rounded-3xl border border-stone-200 p-5 sm:p-6 shadow-2xs space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 no-print">
              <Link
                to="/admin/orders"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-stone-500 hover:text-[#064E3B] transition-colors"
              >
                <ArrowLeft size={14} />
                <span>Orders</span>
              </Link>
              <span className="text-stone-300">/</span>
              <span className="text-xs font-mono font-semibold text-stone-700">
                #{order.orderId}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-stone-900 tracking-tight">
                Order #{order.orderId}
              </h1>
              <span
                className={`px-3 py-1 rounded-full text-xs font-bold border ${
                  STATUS_BADGE_MAP[order.orderStatus] ||
                  "bg-stone-100 text-stone-700 border-stone-200"
                }`}
              >
                {order.orderStatus}
              </span>
              <span
                className={`px-3 py-1 rounded-full text-xs font-bold border ${
                  PAYMENT_BADGE_MAP[order.paymentStatus] ||
                  "bg-stone-100 text-stone-700 border-stone-200"
                }`}
              >
                Payment: {order.paymentStatus}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-500">
              <span className="inline-flex items-center gap-1.5">
                <Clock size={13} className="text-stone-400" />
                Placed on{" "}
                {new Date(order.createdAt).toLocaleString("en-IN", {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </span>
              <span className="font-mono text-[11px] text-stone-500">
                Invoice: <strong className="text-stone-700">{invoiceNo}</strong>
              </span>
            </div>
          </div>

          {/* Quick Action Controls */}
          <div className="flex flex-wrap items-center gap-2.5 no-print">
            <div className="flex items-center gap-1.5 bg-stone-50 border border-stone-200 rounded-xl px-2.5 py-1.5">
              <span className="text-[11px] font-semibold text-stone-500">Status:</span>
              <select
                value={orderStatus}
                disabled={saving}
                onChange={(e) => handleQuickStatusChange(e.target.value)}
                className="bg-transparent text-xs font-bold text-stone-900 focus:outline-none cursor-pointer"
              >
                {ALL_ORDER_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5 bg-stone-50 border border-stone-200 rounded-xl px-2.5 py-1.5">
              <span className="text-[11px] font-semibold text-stone-500">Payment:</span>
              <select
                value={paymentStatus}
                disabled={saving}
                onChange={(e) => handlePaymentStatusChange(e.target.value)}
                className="bg-transparent text-xs font-bold text-stone-900 focus:outline-none cursor-pointer"
              >
                {PAYMENT_STATUSES.map((ps) => (
                  <option key={ps} value={ps}>
                    {ps}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-2 rounded-xl bg-[#064E3B] hover:bg-[#0B3D2E] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
            >
              <Printer size={14} />
              <span>Print Invoice</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadInvoice}
              className="px-3.5 py-2 rounded-xl bg-[#FAF8F1] hover:bg-[#F3EEE0] text-[#8A5F38] border border-[#C9A227]/40 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Download size={14} />
              <span>Download</span>
            </button>
          </div>
        </div>

        {/* Fulfillment Progress Stepper */}
        {order.orderStatus !== "Cancelled" && order.orderStatus !== "Returned" && (
          <div className="pt-4 border-t border-stone-100 no-print">
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {FULFILLMENT_STAGES.map((stage, idx) => {
                const completed = currentStageIndex >= idx;
                const isCurrent = currentStageIndex === idx;
                return (
                  <button
                    key={stage}
                    type="button"
                    disabled={saving}
                    onClick={() => handleQuickStatusChange(stage)}
                    className={`p-2.5 rounded-2xl border text-left transition-all cursor-pointer ${
                      isCurrent
                        ? "bg-[#064E3B] text-white border-[#064E3B] shadow-sm"
                        : completed
                        ? "bg-emerald-50/80 text-emerald-900 border-emerald-200"
                        : "bg-stone-50 text-stone-400 border-stone-200 hover:border-stone-300"
                    }`}
                  >
                    <div className="text-[10px] font-mono opacity-80">
                      0{idx + 1}
                    </div>
                    <div className="text-xs font-bold mt-0.5">{stage}</div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Columns: Line Items + Payment & Invoice Summary */}
        <div className="lg:col-span-2 space-y-6">
          {/* Line Items Card */}
          <div className="bg-white rounded-3xl border border-stone-200 shadow-2xs overflow-hidden">
            <div className="px-6 py-4 border-b border-stone-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Package size={16} className="text-[#064E3B]" />
                <h2 className="font-display font-bold text-base text-stone-900">
                  Order Line Items
                </h2>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-stone-100 text-stone-700 text-[11px] font-bold">
                {order.items.length} item{order.items.length === 1 ? "" : "s"}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-stone-50/80 border-b border-stone-200 text-stone-500 uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="p-4">Product</th>
                    <th className="p-4">SKU & Category</th>
                    <th className="p-4">Variant / Size</th>
                    <th className="p-4 text-center">Qty</th>
                    <th className="p-4 text-right">Unit Price</th>
                    <th className="p-4 text-right">Discount</th>
                    <th className="p-4 text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {order.items.map((item, idx) => {
                    const unitPrice = Number(item.finalPrice ?? item.price ?? 0);
                    const qty = Number(item.quantity || 1);
                    const itemDiscount = Number(item.discount || 0);
                    const lineSubtotal = Math.max(0, unitPrice * qty - itemDiscount);
                    const size = item.selectedSize || item.size || "Free Size";
                    const color = item.selectedColor || item.color || "Standard";

                    return (
                      <tr key={`${item.productId}-${idx}`} className="hover:bg-stone-50/60">
                        <td className="p-4">
                          <div className="flex items-center gap-3">
                            {item.image ? (
                              <img
                                src={item.image}
                                alt={item.productName}
                                className="w-11 h-11 rounded-xl object-cover border border-stone-200 shrink-0"
                              />
                            ) : (
                              <div className="w-11 h-11 rounded-xl bg-stone-100 border border-stone-200 flex items-center justify-center text-stone-400 shrink-0">
                                <Package size={16} />
                              </div>
                            )}
                            <div>
                              <div className="font-bold text-stone-900 text-xs sm:text-sm">
                                {item.productName}
                              </div>
                              <div className="text-[10px] text-stone-400 font-mono">
                                ID: {item.productId}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="p-4">
                          <div className="font-mono text-[11px] font-semibold text-stone-800">
                            {item.sku || "—"}
                          </div>
                          <div className="text-[11px] text-stone-500 mt-0.5">
                            {item.category || "Pure Cotton"}
                          </div>
                        </td>
                        <td className="p-4">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-[#FAF8F1] border border-[#C9A227]/30 text-stone-800 font-semibold text-[11px]">
                            {size}
                          </span>
                          <div className="text-[11px] text-stone-500 mt-1">
                            {color}
                            {item.selectedType ? ` • ${item.selectedType}` : ""}
                          </div>
                        </td>
                        <td className="p-4 text-center font-bold text-stone-900">
                          {qty}
                        </td>
                        <td className="p-4 text-right font-mono text-stone-700">
                          ₹{unitPrice.toLocaleString("en-IN")}
                        </td>
                        <td className="p-4 text-right font-mono text-emerald-700">
                          {itemDiscount > 0
                            ? `-₹${itemDiscount.toLocaleString("en-IN")}`
                            : "₹0"}
                        </td>
                        <td className="p-4 text-right font-mono font-bold text-stone-900">
                          ₹{lineSubtotal.toLocaleString("en-IN")}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Payment & Invoice Summary Card */}
          <div className="bg-white rounded-3xl border border-stone-200 p-6 shadow-2xs space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-stone-100">
              <div className="flex items-center gap-2">
                <CreditCard size={16} className="text-[#064E3B]" />
                <h2 className="font-display font-bold text-base text-stone-900">
                  Payment & Invoice Summary
                </h2>
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="text-xs font-bold text-[#064E3B] hover:text-[#C9A227] inline-flex items-center gap-1.5 transition-colors cursor-pointer no-print"
              >
                <FileText size={14} />
                <span>View / Print Tax Invoice</span>
              </button>
            </div>

            {/* Payment Method & Advance vs Balance Highlights */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3.5 rounded-2xl bg-stone-50 border border-stone-200">
                <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
                  Payment Method & Status
                </div>
                <div className="font-bold text-stone-900 text-sm mt-1">
                  {order.paymentMethod}
                </div>
                <div className="text-[11px] text-stone-600 mt-0.5">
                  Status: <span className="font-semibold">{order.paymentStatus}</span>
                </div>
                {order.paymentReference && (
                  <div className="text-[10px] font-mono text-stone-500 mt-1 truncate">
                    Ref: {order.paymentReference}
                  </div>
                )}
              </div>

              <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200">
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                  Paid / Advance Received
                </div>
                <div className="font-display font-bold text-emerald-900 text-xl mt-1">
                  ₹{paidAmount.toLocaleString("en-IN")}
                </div>
                <div className="text-[11px] text-emerald-700 mt-0.5">
                  {isCod ? "Online COD Advance" : "Full Online Payment"}
                </div>
              </div>

              <div
                className={`p-3.5 rounded-2xl border ${
                  balanceDue > 0
                    ? "bg-amber-50/80 border-amber-200"
                    : "bg-stone-50 border-stone-200"
                }`}
              >
                <div
                  className={`text-[10px] font-bold uppercase tracking-wider ${
                    balanceDue > 0 ? "text-amber-800" : "text-stone-400"
                  }`}
                >
                  Due / Balance on Delivery
                </div>
                <div
                  className={`font-display font-bold text-xl mt-1 ${
                    balanceDue > 0 ? "text-amber-900" : "text-stone-700"
                  }`}
                >
                  ₹{balanceDue.toLocaleString("en-IN")}
                </div>
                <div className="text-[11px] text-stone-500 mt-0.5">
                  {balanceDue > 0 ? "Collectible via COD" : "Fully Settled"}
                </div>
              </div>
            </div>

            {/* Itemized Totals */}
            <div className="bg-[#FAF8F1] rounded-2xl border border-stone-200 p-4 space-y-2 text-xs">
              <div className="flex justify-between text-stone-600">
                <span>Items Subtotal</span>
                <span className="font-mono font-semibold">
                  ₹{Number(order.subtotal || 0).toLocaleString("en-IN")}
                </span>
              </div>
              {Number(order.discount || 0) > 0 && (
                <div className="flex justify-between text-emerald-700 font-semibold">
                  <span>Order Discount</span>
                  <span className="font-mono">
                    -₹{Number(order.discount).toLocaleString("en-IN")}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-stone-600">
                <span>Shipping / COD Fees</span>
                <span className="font-mono font-semibold text-emerald-700">
                  {shippingAndCodFee > 0
                    ? `₹${shippingAndCodFee.toLocaleString("en-IN")}`
                    : "FREE (₹0)"}
                </span>
              </div>
              <div className="flex justify-between text-stone-600">
                <span>
                  Taxes (CGST ₹{cgstAmount.toLocaleString("en-IN")} + SGST ₹
                  {sgstAmount.toLocaleString("en-IN")})
                </span>
                <span className="font-mono font-semibold">
                  ₹{totalTax.toLocaleString("en-IN")}
                </span>
              </div>
              <div className="flex justify-between items-center pt-2.5 border-t border-stone-300 text-stone-900 font-bold text-sm">
                <span>Total Order Amount</span>
                <span className="font-display text-xl text-[#064E3B]">
                  ₹{Number(order.total || 0).toLocaleString("en-IN")}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Customer, Addresses & Courier Tracking */}
        <div className="space-y-6">
          {/* Customer & Shipping Details Card */}
          <div className="bg-white rounded-3xl border border-stone-200 p-6 shadow-2xs space-y-5">
            <div className="flex items-center gap-2 pb-3 border-b border-stone-100">
              <User size={16} className="text-[#064E3B]" />
              <h2 className="font-display font-bold text-base text-stone-900">
                Customer & Addresses
              </h2>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
                  Customer
                </div>
                <div className="font-bold text-stone-900 text-sm mt-0.5">
                  {order.customerName}
                </div>
                {order.customerId && (
                  <div className="text-[10px] font-mono text-stone-400">
                    Customer ID: {order.customerId}
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-1.5 pt-1">
                <a
                  href={`tel:${order.customerPhone}`}
                  className="inline-flex items-center gap-2 text-stone-700 hover:text-[#064E3B] font-semibold"
                >
                  <Phone size={13} className="text-[#C9A227]" />
                  <span>{order.customerPhone}</span>
                </a>
                {order.customerEmail && (
                  <a
                    href={`mailto:${order.customerEmail}`}
                    className="inline-flex items-center gap-2 text-stone-700 hover:text-[#064E3B] truncate"
                  >
                    <Mail size={13} className="text-[#C9A227]" />
                    <span className="truncate">{order.customerEmail}</span>
                  </a>
                )}
              </div>

              <div className="pt-3 border-t border-stone-100 space-y-1">
                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-stone-400">
                  <MapPin size={12} className="text-[#064E3B]" />
                  <span>Shipping Address</span>
                </div>
                <p className="text-stone-700 leading-relaxed font-medium">
                  {order.shippingAddress}
                </p>
                <p className="text-stone-600 font-semibold">
                  {[order.shippingCity, order.shippingState, order.shippingPincode]
                    .filter(Boolean)
                    .join(", ")}
                </p>
              </div>

              <div className="pt-3 border-t border-stone-100 space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
                  Billing Address
                </div>
                {hasSeparateBilling ? (
                  <div className="text-stone-700 leading-relaxed">
                    <p>{order.billingAddress}</p>
                    <p className="font-semibold">
                      {[order.billingCity, order.billingState, order.billingPincode]
                        .filter(Boolean)
                        .join(", ")}
                    </p>
                  </div>
                ) : (
                  <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-stone-50 border border-stone-200 text-stone-600 text-[11px] font-medium">
                    Same as shipping address
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Dispatch Notes & ST Courier Tracking Card */}
          <form
            onSubmit={handleSaveLogisticsAndNotes}
            className="bg-white rounded-3xl border border-stone-200 p-6 shadow-2xs space-y-4 no-print"
          >
            <div className="flex items-center justify-between pb-3 border-b border-stone-100">
              <div className="flex items-center gap-2">
                <Truck size={16} className="text-[#064E3B]" />
                <h2 className="font-display font-bold text-base text-stone-900">
                  Dispatch & Notes
                </h2>
              </div>
              <a
                href={`/account?trackId=${encodeURIComponent(order.orderId)}`}
                target="_blank"
                rel="noreferrer"
                className="text-[11px] font-bold text-[#064E3B] hover:underline inline-flex items-center gap-1"
              >
                <span>Customer View</span>
                <ExternalLink size={11} />
              </a>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                  Courier Partner
                </label>
                <input
                  type="text"
                  value={courierName}
                  onChange={(e) => setCourierName(e.target.value)}
                  placeholder="ST Courier"
                  className="w-full px-3 py-2 rounded-xl border border-stone-200 focus:outline-none focus:ring-2 focus:ring-[#C9A227]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                  Tracking ID / AWB Number
                </label>
                <input
                  type="text"
                  value={trackingId}
                  onChange={(e) => setTrackingId(e.target.value)}
                  placeholder="e.g. ST123456789IN"
                  className="w-full px-3 py-2 rounded-xl border border-stone-200 font-mono focus:outline-none focus:ring-2 focus:ring-[#C9A227]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                  Tracking URL
                </label>
                <input
                  type="url"
                  value={trackingUrl}
                  onChange={(e) => setTrackingUrl(e.target.value)}
                  placeholder="https://stcourier.com/track-consignment?awb=..."
                  className="w-full px-3 py-2 rounded-xl border border-stone-200 focus:outline-none focus:ring-2 focus:ring-[#C9A227]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                  Expected Dispatch Date
                </label>
                <input
                  type="date"
                  value={dispatchDate}
                  onChange={(e) => setDispatchDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-stone-200 focus:outline-none focus:ring-2 focus:ring-[#C9A227]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                  Delivery / Dispatch Notes
                </label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Special delivery instructions, packing notes, or advance payment remarks..."
                  className="w-full px-3 py-2 rounded-xl border border-stone-200 focus:outline-none focus:ring-2 focus:ring-[#C9A227] resize-none"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full py-2.5 rounded-xl bg-[#064E3B] hover:bg-[#0B3D2E] text-white font-bold text-xs inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
              >
                <Save size={14} />
                <span>{saving ? "Saving..." : "Save Dispatch & Notes"}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
