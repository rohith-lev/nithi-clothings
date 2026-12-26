import { useState, useEffect, useCallback } from "react";
import { adminApi } from "../../services/api";
import type { PaymentTransaction, PaymentCounts, ReturnCounts } from "../../types/store";
import { TrashIcon, PlusIcon } from "../../components/admin/AdminIcons";

type ViewMode = "active" | "archived" | "all";
type MethodFilter = "all" | "upi" | "cod";

function formatTimestamp(val?: string | null): string {
  if (!val) return "—";
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function AdminPayments() {
  const [viewMode, setViewMode] = useState<ViewMode>("active");
  const [methodFilter, setMethodFilter] = useState<MethodFilter>("all");
  const [txList, setTxList] = useState<PaymentTransaction[]>([]);
  const [counts, setCounts] = useState<PaymentCounts>({
    active: 0,
    archived: 0,
    total: 0,
    totalActiveAmount: 0,
    totalArchivedAmount: 0,
    totalLedgerAmount: 0,
    totalSettled: 0,
    codAdvancesCollected: 0,
    pendingCodBalance: 0,
  });
  const [returnSummary, setReturnSummary] = useState<ReturnCounts>({
    active: 0,
    archived: 0,
    total: 0,
    totalAmountActive: 0,
    totalAmountArchived: 0,
    totalLedgerAmount: 0,
  });

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [showArchiveAllModal, setShowArchiveAllModal] = useState(false);
  const [archivingAll, setArchivingAll] = useState(false);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({
    orderId: "",
    customer: "",
    method: "UPI / GPay",
    amount: "",
    status: "SUCCESS" as PaymentTransaction["status"],
    reference: "",
  });

  const showToast = useCallback((text: string, type: "success" | "error" = "success") => {
    setToast({ type, text });
    setTimeout(() => {
      setToast((curr) => (curr?.text === text ? null : curr));
    }, 4500);
  }, []);

  const loadPayments = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    const res = await adminApi.getPayments({
      view: viewMode,
      method: methodFilter,
    });
    if (res.success) {
      setTxList(res.data);
      setCounts(res.counts);
    } else {
      const msg = res.error || "Failed to load payment transactions.";
      setLoadError(msg);
      showToast(msg, "error");
    }
    setLoading(false);
  }, [viewMode, methodFilter, showToast]);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);

  useEffect(() => {
    adminApi
      .getReturns({ view: "all" })
      .then((res) => {
        if (res?.success && res?.counts) {
          setReturnSummary(res.counts);
        }
      })
      .catch(() => {
        // Safe fallback if returns endpoint is unavailable or records are archived
      });
  }, []);

  const handleSoftDelete = async (tx: PaymentTransaction) => {
    if (
      !confirm(
        `Archive (soft-delete) transaction ${tx.id}?\n\nIt will be hidden from the active ledger immediately and kept archived for financial audit integrity. You can restore it anytime under "Archived / Deleted".`
      )
    ) {
      return;
    }

    setBusyId(tx.id);
    const res = await adminApi.softDeletePayment(tx.id);
    setBusyId(null);

    if (res.success) {
      if (viewMode === "active") {
        setTxList((prev) => prev.filter((t) => t.id !== tx.id));
      } else {
        await loadPayments();
      }
      if (res.counts) setCounts(res.counts);
      showToast(res.message || `Archived ${tx.id}. Ledger totals preserved.`, "success");
    } else {
      showToast(res.error || `Failed to archive ${tx.id}.`, "error");
    }
  };

  const handleRestore = async (tx: PaymentTransaction) => {
    setBusyId(tx.id);
    const res = await adminApi.restorePayment(tx.id);
    setBusyId(null);

    if (res.success) {
      if (viewMode === "archived") {
        setTxList((prev) => prev.filter((t) => t.id !== tx.id));
      } else {
        await loadPayments();
      }
      if (res.counts) setCounts(res.counts);
      showToast(res.message || `Restored ${tx.id} to active ledger.`, "success");
    } else {
      showToast(res.error || `Failed to restore ${tx.id}.`, "error");
    }
  };

  const handleConfirmArchiveAll = async () => {
    if (archivingAll) return;
    setArchivingAll(true);
    const res = await adminApi.softDeleteAllPayments();
    setArchivingAll(false);
    setShowArchiveAllModal(false);

    if (res.success) {
      if (viewMode === "active") {
        setTxList([]);
      } else {
        await loadPayments();
      }
      if (res.counts) setCounts(res.counts);
      showToast(res.message || "All active transactions archived (soft-deleted).", "success");
    } else {
      showToast(res.error || "Failed to archive transactions.", "error");
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.orderId.trim() || !form.customer.trim()) {
      showToast("Order ID and customer name are required.", "error");
      return;
    }

    setCreating(true);
    const res = await adminApi.createPayment({
      orderId: form.orderId.trim(),
      customer: form.customer.trim(),
      method: form.method,
      amount: Math.max(0, Number(form.amount) || 0),
      status: form.status,
      reference: form.reference.trim(),
    });
    setCreating(false);

    if (res.success) {
      setShowCreateModal(false);
      setForm({
        orderId: "",
        customer: "",
        method: "UPI / GPay",
        amount: "",
        status: "SUCCESS",
        reference: "",
      });
      if (res.counts) setCounts(res.counts);
      showToast(res.message || "Transaction recorded.", "success");
      await loadPayments();
    } else {
      showToast(res.error || "Failed to record transaction.", "error");
    }
  };

  return (
    <div className="space-y-6 font-body">
      {/* Toast Notification */}
      {toast && (
        <div
          role={toast.type === "error" ? "alert" : "status"}
          className={`fixed top-6 right-6 z-50 max-w-md rounded-2xl px-4 py-3 text-xs font-semibold shadow-xl border flex items-start gap-2.5 ${
            toast.type === "error"
              ? "bg-rose-950 text-rose-50 border-rose-600"
              : "bg-stone-900 text-white border-emerald-500/40"
          }`}
        >
          <span>{toast.type === "error" ? "⚠" : "✓"}</span>
          <span className="flex-1 leading-relaxed">{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-white/70 hover:text-white font-bold ml-1 cursor-pointer"
            aria-label="Dismiss notification"
          >
            ✕
          </button>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900 font-sans">
            Payments & Financial Settlement
          </h1>
          <p className="text-xs text-stone-500 mt-1">
            Database-backed ledger for UPI, Card, Net Banking, COD Collections, and Advance payments. Deleted entries are archived (soft-deleted) to preserve audit integrity.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="px-3.5 py-1.5 text-xs font-bold text-white bg-[#064E3B] hover:bg-[#0B3D2E] rounded-xl shadow-xs transition-all inline-flex items-center gap-1.5 cursor-pointer"
          >
            <PlusIcon size={14} />
            <span>Record Payment</span>
          </button>
          <button
            type="button"
            disabled={counts.active === 0 || archivingAll}
            onClick={() => setShowArchiveAllModal(true)}
            className="px-3.5 py-1.5 text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100/80 border border-rose-200/80 rounded-xl shadow-2xs transition-all inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <TrashIcon size={14} />
            <span>Archive All</span>
          </button>
          <span className="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
            ● Gateway Active (Razorpay / PhonePe)
          </span>
        </div>
      </div>

      {loadError && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-900 flex items-center justify-between gap-3"
        >
          <span className="font-semibold">⚠ {loadError}</span>
          <button
            type="button"
            onClick={loadPayments}
            className="px-3 py-1 rounded-lg bg-rose-600 text-white font-bold hover:bg-rose-700 shrink-0 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* KPI Cards (live from MongoDB, preserved across archiving) */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="p-5 rounded-3xl bg-white border border-stone-200 shadow-2xs">
          <p className="text-[11px] font-bold text-stone-500 uppercase tracking-wider">Settled Payments</p>
          <p className="text-2xl font-bold font-sans text-stone-900 mt-1">
            ₹{Number(counts.totalSettled || 0).toLocaleString("en-IN")}
          </p>
          <span className="text-[11px] text-emerald-700 font-medium">
            {counts.active} active · {counts.archived} archived
          </span>
        </div>

        <div className="p-5 rounded-3xl bg-white border border-stone-200 shadow-2xs">
          <p className="text-[11px] font-bold text-stone-500 uppercase tracking-wider">COD Advances Collected</p>
          <p className="text-2xl font-bold font-sans text-blue-900 mt-1">
            ₹{Number(counts.codAdvancesCollected || 0).toLocaleString("en-IN")}
          </p>
          <span className="text-[11px] text-blue-700 font-medium">Retained in ledger</span>
        </div>

        <div className="p-5 rounded-3xl bg-white border border-stone-200 shadow-2xs">
          <p className="text-[11px] font-bold text-stone-500 uppercase tracking-wider">Pending COD Balance</p>
          <p className="text-2xl font-bold font-sans text-amber-900 mt-1">
            ₹{Number(counts.pendingCodBalance || 0).toLocaleString("en-IN")}
          </p>
          <span className="text-[11px] text-amber-700 font-medium">Due upon courier delivery</span>
        </div>

        <div className="p-5 rounded-3xl bg-white border border-stone-200 shadow-2xs">
          <p className="text-[11px] font-bold text-stone-500 uppercase tracking-wider">Returns / Refunds Ledger</p>
          <p className="text-2xl font-bold font-sans text-stone-900 mt-1">
            ₹{Number(returnSummary?.totalLedgerAmount || 0).toLocaleString("en-IN")}
          </p>
          <span className="text-[11px] text-stone-500 font-medium">
            {returnSummary?.active || 0} active · {returnSummary?.archived || 0} archived (preserved)
          </span>
        </div>
      </div>

      {/* Transaction Table */}
      <div className="rounded-3xl border border-stone-200 bg-white p-6 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Active / Archived / All Toggle */}
          <div className="inline-flex rounded-xl bg-stone-100 p-1 gap-1 self-start">
            <button
              type="button"
              onClick={() => setViewMode("active")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                viewMode === "active"
                  ? "bg-white text-stone-900 shadow-2xs"
                  : "text-stone-600 hover:text-stone-900"
              }`}
            >
              Active ({counts.active})
            </button>
            <button
              type="button"
              onClick={() => setViewMode("archived")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                viewMode === "archived"
                  ? "bg-rose-600 text-white shadow-2xs"
                  : "text-stone-600 hover:text-rose-700"
              }`}
            >
              Archived / Deleted ({counts.archived})
            </button>
            <button
              type="button"
              onClick={() => setViewMode("all")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                viewMode === "all"
                  ? "bg-[#041D16] text-[#DFC15E] shadow-2xs"
                  : "text-stone-600 hover:text-stone-900"
              }`}
            >
              All ({counts.total})
            </button>
          </div>

          {/* Method Filters */}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setMethodFilter("all")}
              className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                methodFilter === "all" ? "bg-[#041D16] text-[#DFC15E]" : "bg-stone-100 text-stone-600"
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setMethodFilter("upi")}
              className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                methodFilter === "upi" ? "bg-[#041D16] text-[#DFC15E]" : "bg-stone-100 text-stone-600"
              }`}
            >
              UPI / Online
            </button>
            <button
              type="button"
              onClick={() => setMethodFilter("cod")}
              className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                methodFilter === "cod" ? "bg-[#041D16] text-[#DFC15E]" : "bg-stone-100 text-stone-600"
              }`}
            >
              COD
            </button>
          </div>
        </div>

        <h2 className="text-sm font-bold text-stone-800 uppercase tracking-wider">
          {viewMode === "archived"
            ? `Archived / Soft-Deleted Transactions (${txList.length})`
            : viewMode === "all"
              ? `All Payment Transactions (${txList.length})`
              : `Active Payment Transactions (${txList.length})`}
        </h2>

        <div className="overflow-x-auto rounded-2xl border border-stone-200">
          <table className="w-full text-left text-xs">
            <thead className="bg-stone-50 font-bold text-stone-600 border-b border-stone-200">
              <tr>
                <th className="px-4 py-3">Transaction ID</th>
                <th className="px-4 py-3">Order ID</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Payment Method</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 font-medium">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-stone-400">
                    Loading payment transactions...
                  </td>
                </tr>
              ) : txList.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-stone-400">
                    {viewMode === "archived"
                      ? "No archived or soft-deleted transactions."
                      : "No payment transactions recorded."}
                  </td>
                </tr>
              ) : (
                txList.map((t) => {
                  const isArchived = t.isDeleted === true || Boolean(t.deletedAt) || t.status === "DELETED";
                  const isBusy = busyId === t.id;
                  return (
                    <tr
                      key={t.id}
                      className={`hover:bg-stone-50/50 ${isArchived ? "bg-rose-50/20 opacity-85" : ""}`}
                    >
                      <td className="px-4 py-3 font-mono font-bold text-stone-800 whitespace-nowrap">
                        {t.id}
                        {isArchived && t.deletedAt && (
                          <span className="block text-[10px] font-normal text-rose-600">
                            Archived: {formatTimestamp(t.deletedAt)}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-stone-600 whitespace-nowrap">{t.orderId}</td>
                      <td className="px-4 py-3 font-semibold text-stone-900">{t.customer}</td>
                      <td className="px-4 py-3 text-stone-700">{t.method}</td>
                      <td className="px-4 py-3 font-bold text-stone-900 whitespace-nowrap">
                        ₹{Number(t.amount || 0).toLocaleString("en-IN")}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            t.status === "SUCCESS"
                              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                              : t.status === "DELETED"
                                ? "bg-rose-50 text-rose-700 border-rose-200"
                                : "bg-amber-50 text-amber-800 border-amber-200"
                          }`}
                        >
                          {t.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-stone-500 text-[11px] whitespace-nowrap">
                        {t.date || formatTimestamp(t.createdAt)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {isArchived ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleRestore(t)}
                            className="px-3 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-[11px] disabled:opacity-50 cursor-pointer"
                          >
                            {isBusy ? "Restoring..." : "Restore"}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleSoftDelete(t)}
                            className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200/60 disabled:opacity-50 cursor-pointer"
                            title="Archive (soft-delete) transaction"
                          >
                            <TrashIcon size={13} />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Record Payment Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateSubmit}
            className="bg-white rounded-3xl shadow-2xl border border-stone-200 max-w-md w-full p-6 text-stone-800 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <h3 className="font-bold text-base text-stone-900">Record Payment Transaction</h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="text-stone-400 hover:text-stone-900 font-bold"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-stone-700 mb-1">Order ID *</label>
                <input
                  type="text"
                  required
                  value={form.orderId}
                  onChange={(e) => setForm({ ...form, orderId: e.target.value })}
                  placeholder="ORD-1001"
                  className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl"
                />
              </div>
              <div>
                <label className="block font-bold text-stone-700 mb-1">Amount (₹) *</label>
                <input
                  type="number"
                  min="0"
                  required
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                  placeholder="250"
                  className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl"
                />
              </div>
            </div>

            <div>
              <label className="block font-bold text-stone-700 mb-1">Customer Name *</label>
              <input
                type="text"
                required
                value={form.customer}
                onChange={(e) => setForm({ ...form, customer: e.target.value })}
                placeholder="Customer full name"
                className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-stone-700 mb-1">Method</label>
                <select
                  value={form.method}
                  onChange={(e) => setForm({ ...form, method: e.target.value })}
                  className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl font-semibold"
                >
                  <option value="UPI / GPay">UPI / GPay</option>
                  <option value="UPI / PhonePe">UPI / PhonePe</option>
                  <option value="Net Banking">Net Banking</option>
                  <option value="Card / Razorpay">Card / Razorpay</option>
                  <option value="COD Advance">COD Advance</option>
                  <option value="COD Cash on Delivery">COD Cash on Delivery</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-stone-700 mb-1">Status</label>
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value as PaymentTransaction["status"] })}
                  className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl font-semibold"
                >
                  <option value="SUCCESS">SUCCESS</option>
                  <option value="PENDING_DELIVERY">PENDING_DELIVERY</option>
                  <option value="PENDING">PENDING</option>
                  <option value="REFUNDED">REFUNDED</option>
                  <option value="FAILED">FAILED</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block font-bold text-stone-700 mb-1">Gateway Reference (optional)</label>
              <input
                type="text"
                value={form.reference}
                onChange={(e) => setForm({ ...form, reference: e.target.value })}
                placeholder="pay_..."
                className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 border border-stone-200 rounded-xl font-semibold text-stone-600 hover:bg-stone-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating}
                className="px-5 py-2 bg-[#064E3B] text-white rounded-xl font-bold hover:bg-[#0B3D2E] disabled:opacity-50"
              >
                {creating ? "Saving..." : "Save Transaction"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Archive All Modal */}
      {showArchiveAllModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl border border-stone-200 max-w-md w-full p-6 text-stone-800 space-y-4">
            <div className="flex items-center gap-3 text-rose-600">
              <div className="w-11 h-11 rounded-2xl bg-rose-50 flex items-center justify-center border border-rose-200">
                <TrashIcon size={22} />
              </div>
              <div>
                <h3 className="font-bold text-lg text-stone-900 leading-tight">Archive All Active Transactions?</h3>
                <p className="text-xs text-emerald-700 font-semibold">Soft-Delete (Restorable)</p>
              </div>
            </div>

            <p className="text-xs text-stone-600 leading-relaxed">
              This will mark <strong>all {counts.active} active payment transactions</strong> as{" "}
              <code className="px-1 py-0.5 rounded bg-stone-100 font-mono">DELETED</code> and hide them from the active table.
              No rows are removed from MongoDB — settled totals and audit logs remain intact, and entries can be restored under{" "}
              <strong>Archived / Deleted</strong>.
            </p>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={archivingAll}
                onClick={() => setShowArchiveAllModal(false)}
                className="px-4 py-2.5 border border-stone-200 rounded-xl text-xs font-semibold text-stone-700 hover:bg-stone-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={archivingAll}
                onClick={handleConfirmArchiveAll}
                className="px-5 py-2.5 bg-rose-600 text-white rounded-xl text-xs font-bold hover:bg-rose-700 shadow-md transition disabled:opacity-50"
              >
                {archivingAll ? "Archiving..." : "Yes, Archive All"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
