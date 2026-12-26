import { useState, useEffect, useCallback } from "react";
import { adminApi } from "../../services/api";
import type { ReturnRecord, ReturnRecordType, ReturnCounts } from "../../types/store";
import { TrashIcon, SearchIcon, PlusIcon } from "../../components/admin/AdminIcons";

type ViewMode = "active" | "archived" | "all";
type TypeFilter = "ALL" | ReturnRecordType;

const STATUS_BADGE_STYLES: Record<string, string> = {
  PENDING_APPROVAL: "bg-amber-50 text-amber-800 border-amber-200",
  PICKUP_SCHEDULED: "bg-blue-50 text-blue-800 border-blue-200",
  APPROVED_PICKUP_SCHEDULED: "bg-emerald-50 text-emerald-800 border-emerald-200",
  REFUND_COMPLETED: "bg-teal-50 text-teal-800 border-teal-200",
  EXCHANGE_COMPLETED: "bg-indigo-50 text-indigo-800 border-indigo-200",
  RESALE_LISTED: "bg-purple-50 text-purple-800 border-purple-200",
  REJECTED: "bg-stone-100 text-stone-700 border-stone-300",
  DELETED: "bg-rose-50 text-rose-700 border-rose-200",
};

const TYPE_BADGE_STYLES: Record<ReturnRecordType, string> = {
  RETURN: "bg-amber-50 text-amber-900 border-amber-200",
  EXCHANGE: "bg-blue-50 text-blue-900 border-blue-200",
  REFUND: "bg-emerald-50 text-emerald-900 border-emerald-200",
  RESALE: "bg-purple-50 text-purple-900 border-purple-200",
};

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

export default function AdminReturns() {
  const [records, setRecords] = useState<ReturnRecord[]>([]);
  const [counts, setCounts] = useState<ReturnCounts>({
    active: 0,
    archived: 0,
    total: 0,
    totalAmountActive: 0,
    totalAmountArchived: 0,
    totalLedgerAmount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<ViewMode>("active");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("ALL");
  const [search, setSearch] = useState("");
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [showArchiveAllModal, setShowArchiveAllModal] = useState(false);
  const [archivingAll, setArchivingAll] = useState(false);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newForm, setNewForm] = useState<{
    type: ReturnRecordType;
    orderId: string;
    customer: string;
    product: string;
    amount: string;
    reason: string;
    notes: string;
  }>({
    type: "RETURN",
    orderId: "",
    customer: "",
    product: "",
    amount: "",
    reason: "",
    notes: "",
  });

  const showToast = (text: string, type: "success" | "error" = "success") => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 3500);
  };

  const loadRecords = useCallback(async () => {
    setLoading(true);
    const res = await adminApi.getReturns({
      view: viewMode,
      type: typeFilter,
      search,
    });
    if (res.success) {
      setRecords(res.data);
      setCounts(res.counts);
    } else {
      showToast(res.error || "Failed to load return records.", "error");
    }
    setLoading(false);
  }, [viewMode, typeFilter, search]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadRecords();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadRecords]);

  const handleApprove = async (id: string) => {
    setBusyId(id);
    const res = await adminApi.updateReturn(id, { status: "APPROVED_PICKUP_SCHEDULED" });
    setBusyId(null);
    if (res.success) {
      setRecords((prev) =>
        prev.map((r) => (r.id === id ? { ...r, status: "APPROVED_PICKUP_SCHEDULED" } : r))
      );
      if (res.counts) setCounts(res.counts);
      showToast(`Record #${id} approved.`);
    } else {
      showToast(res.error || "Failed to approve record.", "error");
    }
  };

  const handleSoftDelete = async (rec: ReturnRecord) => {
    if (
      !confirm(
        `Archive (soft-delete) ${rec.type.toLowerCase()} record #${rec.id}?\n\nIt will be hidden from active views immediately, while remaining preserved for audit logs and ledger totals. You can restore it anytime under "Archived / Deleted".`
      )
    ) {
      return;
    }

    setBusyId(rec.id);
    const res = await adminApi.softDeleteReturn(rec.id);
    setBusyId(null);

    if (res.success) {
      if (viewMode === "active") {
        // Immediately hide from active view
        setRecords((prev) => prev.filter((r) => r.id !== rec.id));
      } else {
        await loadRecords();
      }
      if (res.counts) setCounts(res.counts);
      showToast(`Archived #${rec.id}. Preserved for audit & ledger integrity.`);
    } else {
      showToast(res.error || `Failed to archive #${rec.id}.`, "error");
    }
  };

  const handleRestore = async (rec: ReturnRecord) => {
    setBusyId(rec.id);
    const res = await adminApi.restoreReturn(rec.id);
    setBusyId(null);

    if (res.success) {
      if (viewMode === "archived") {
        setRecords((prev) => prev.filter((r) => r.id !== rec.id));
      } else {
        await loadRecords();
      }
      if (res.counts) setCounts(res.counts);
      showToast(`Restored #${rec.id} back to active view.`);
    } else {
      showToast(res.error || `Failed to restore #${rec.id}.`, "error");
    }
  };

  const handleConfirmArchiveAll = async () => {
    setArchivingAll(true);
    const res = await adminApi.softDeleteAllReturns();
    setArchivingAll(false);
    setShowArchiveAllModal(false);

    if (res.success) {
      if (viewMode === "active") {
        setRecords([]);
      } else {
        await loadRecords();
      }
      if (res.counts) setCounts(res.counts);
      showToast(res.message || "All active records archived (soft-deleted).");
    } else {
      showToast(res.error || "Failed to archive records.", "error");
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newForm.orderId.trim() || !newForm.customer.trim() || !newForm.product.trim()) {
      showToast("Order ID, customer, and product are required.", "error");
      return;
    }

    setCreating(true);
    const res = await adminApi.createReturn({
      type: newForm.type,
      orderId: newForm.orderId.trim(),
      customer: newForm.customer.trim(),
      product: newForm.product.trim(),
      amount: Math.max(0, Number(newForm.amount) || 0),
      reason: newForm.reason.trim(),
      notes: newForm.notes.trim(),
    });
    setCreating(false);

    if (res.success) {
      setShowCreateModal(false);
      setNewForm({
        type: "RETURN",
        orderId: "",
        customer: "",
        product: "",
        amount: "",
        reason: "",
        notes: "",
      });
      if (res.counts) setCounts(res.counts);
      showToast(res.message || "Record created successfully.");
      await loadRecords();
    } else {
      showToast(res.error || "Failed to create record.", "error");
    }
  };

  return (
    <div className="space-y-6 font-body">
      {/* Toast */}
      {toast && (
        <div
          className={`fixed top-6 right-6 z-50 rounded-2xl px-4 py-3 text-xs font-semibold shadow-xl border ${
            toast.type === "error"
              ? "bg-rose-950 text-rose-50 border-rose-700"
              : "bg-stone-900 text-white border-emerald-500/40"
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900 font-sans">
            Returns, Exchanges, Refunds & Resales
          </h1>
          <p className="text-xs text-stone-500 mt-1">
            Deleted records are soft-deleted / archived and hidden from active views by default to preserve audit and ledger integrity.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="px-3.5 py-2 text-xs font-bold text-white bg-[#064E3B] hover:bg-[#0B3D2E] rounded-xl shadow-xs transition-all inline-flex items-center gap-1.5 cursor-pointer"
          >
            <PlusIcon size={14} />
            <span>New Record</span>
          </button>

          <button
            type="button"
            onClick={() => setShowArchiveAllModal(true)}
            disabled={counts.active === 0}
            className="px-3.5 py-2 text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100/80 border border-rose-200/80 rounded-xl shadow-2xs transition-all inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <TrashIcon size={14} />
            <span>Archive All</span>
          </button>
        </div>
      </div>

      {/* Ledger Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-3xl bg-white border border-stone-200 shadow-2xs">
          <p className="text-[11px] font-bold text-stone-500 uppercase tracking-wider">Active Claims</p>
          <p className="text-2xl font-bold font-sans text-stone-900 mt-1">{counts.active}</p>
          <span className="text-[11px] text-emerald-700 font-medium">
            ₹{counts.totalAmountActive.toLocaleString("en-IN")} active value
          </span>
        </div>

        <div className="p-5 rounded-3xl bg-white border border-stone-200 shadow-2xs">
          <p className="text-[11px] font-bold text-stone-500 uppercase tracking-wider">Archived / Deleted</p>
          <p className="text-2xl font-bold font-sans text-rose-700 mt-1">{counts.archived}</p>
          <span className="text-[11px] text-stone-500 font-medium">
            ₹{counts.totalAmountArchived.toLocaleString("en-IN")} retained in archive
          </span>
        </div>

        <div className="p-5 rounded-3xl bg-white border border-stone-200 shadow-2xs">
          <p className="text-[11px] font-bold text-stone-500 uppercase tracking-wider">Total Ledger Value</p>
          <p className="text-2xl font-bold font-sans text-[#064E3B] mt-1">
            ₹{counts.totalLedgerAmount.toLocaleString("en-IN")}
          </p>
          <span className="text-[11px] text-stone-500 font-medium">
            {counts.total} total record(s) (active + archived)
          </span>
        </div>
      </div>

      {/* Main Card */}
      <div className="rounded-3xl border border-stone-200 bg-white p-6 shadow-xs space-y-4">
        {/* Controls Row: View Mode (Active / Archived / All) + Type Filter + Search */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Active vs Archived Toggle */}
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

          {/* Search & Type */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 flex-1 lg:max-w-lg">
            <div className="relative flex-1">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search ID, order, customer, product..."
                className="w-full pl-9 pr-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#064E3B]/20"
              />
              <div className="absolute left-3 top-2.5 text-stone-400">
                <SearchIcon size={14} />
              </div>
            </div>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as TypeFilter)}
              className="px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs font-semibold text-stone-700"
            >
              <option value="ALL">All Types</option>
              <option value="RETURN">Returns</option>
              <option value="EXCHANGE">Exchanges</option>
              <option value="REFUND">Refunds</option>
              <option value="RESALE">Resales</option>
            </select>
          </div>
        </div>

        <h2 className="text-sm font-bold text-stone-800 uppercase tracking-wider">
          {viewMode === "archived"
            ? `Archived / Soft-Deleted Records (${records.length})`
            : viewMode === "all"
              ? `All Return, Exchange, Refund & Resale Records (${records.length})`
              : `Active Return & Replacement Claims (${records.length})`}
        </h2>

        <div className="overflow-x-auto rounded-2xl border border-stone-200">
          <table className="w-full text-left text-xs">
            <thead className="bg-stone-50 font-bold text-stone-600 border-b border-stone-200">
              <tr>
                <th className="px-4 py-3">Record ID</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Order ID</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Reason</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 font-medium">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-stone-400">
                    Loading records...
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-stone-400">
                    {viewMode === "archived"
                      ? "No archived or soft-deleted records."
                      : "No active return, exchange, refund, or resale records."}
                  </td>
                </tr>
              ) : (
                records.map((r) => {
                  const isSoftDeleted = r.isDeleted === true || Boolean(r.deletedAt) || r.status === "DELETED";
                  const rType: ReturnRecordType = r.type || "RETURN";
                  const statusStyle = STATUS_BADGE_STYLES[r.status] || "bg-stone-100 text-stone-700 border-stone-200";
                  const isBusy = busyId === r.id;

                  return (
                    <tr
                      key={r.id}
                      className={`hover:bg-stone-50/50 ${isSoftDeleted ? "bg-rose-50/20 opacity-85" : ""}`}
                    >
                      <td className="px-4 py-3 font-mono font-bold text-stone-800 whitespace-nowrap">
                        {r.id}
                        {isSoftDeleted && r.deletedAt && (
                          <span className="block text-[10px] font-normal text-rose-600">
                            Archived: {formatTimestamp(r.deletedAt)}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${TYPE_BADGE_STYLES[rType]}`}
                        >
                          {rType}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-stone-600 whitespace-nowrap">{r.orderId}</td>
                      <td className="px-4 py-3 font-semibold text-stone-900">{r.customer}</td>
                      <td className="px-4 py-3 text-stone-800">{r.product}</td>
                      <td className="px-4 py-3 font-mono font-bold text-stone-900 whitespace-nowrap">
                        ₹{Number(r.amount || 0).toLocaleString("en-IN")}
                      </td>
                      <td className="px-4 py-3 text-stone-600 text-[11px] max-w-[220px] truncate" title={r.reason}>
                        {r.reason || "—"}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${statusStyle}`}>
                          {r.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          {isSoftDeleted ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleRestore(r)}
                              className="px-3 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-[11px] disabled:opacity-50 cursor-pointer"
                            >
                              {isBusy ? "Restoring..." : "Restore"}
                            </button>
                          ) : (
                            <>
                              {r.status === "PENDING_APPROVAL" ? (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleApprove(r.id)}
                                  className="px-3 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-[11px] disabled:opacity-50 cursor-pointer"
                                >
                                  Approve
                                </button>
                              ) : (
                                <span className="text-[11px] text-stone-400">Processed</span>
                              )}
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleSoftDelete(r)}
                                className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200/60 disabled:opacity-50 cursor-pointer"
                                title="Archive (soft-delete) record"
                              >
                                <TrashIcon size={13} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateSubmit}
            className="bg-white rounded-3xl shadow-2xl border border-stone-200 max-w-md w-full p-6 text-stone-800 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <h3 className="font-bold text-base text-stone-900">New Return / Refund / Exchange / Resale</h3>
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
                <label className="block font-bold text-stone-700 mb-1">Type</label>
                <select
                  value={newForm.type}
                  onChange={(e) => setNewForm({ ...newForm, type: e.target.value as ReturnRecordType })}
                  className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl font-semibold"
                >
                  <option value="RETURN">Return</option>
                  <option value="EXCHANGE">Exchange</option>
                  <option value="REFUND">Refund</option>
                  <option value="RESALE">Resale</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-stone-700 mb-1">Amount (₹)</label>
                <input
                  type="number"
                  min="0"
                  value={newForm.amount}
                  onChange={(e) => setNewForm({ ...newForm, amount: e.target.value })}
                  placeholder="250"
                  className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl"
                />
              </div>
            </div>

            <div>
              <label className="block font-bold text-stone-700 mb-1">Order ID *</label>
              <input
                type="text"
                required
                value={newForm.orderId}
                onChange={(e) => setNewForm({ ...newForm, orderId: e.target.value })}
                placeholder="e.g. ORD-20261226-1001"
                className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl"
              />
            </div>

            <div>
              <label className="block font-bold text-stone-700 mb-1">Customer Name *</label>
              <input
                type="text"
                required
                value={newForm.customer}
                onChange={(e) => setNewForm({ ...newForm, customer: e.target.value })}
                placeholder="Customer full name"
                className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl"
              />
            </div>

            <div>
              <label className="block font-bold text-stone-700 mb-1">Product Name *</label>
              <input
                type="text"
                required
                value={newForm.product}
                onChange={(e) => setNewForm({ ...newForm, product: e.target.value })}
                placeholder="e.g. Budget friendly daily wear kurti"
                className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl"
              />
            </div>

            <div>
              <label className="block font-bold text-stone-700 mb-1">Reason</label>
              <textarea
                rows={2}
                value={newForm.reason}
                onChange={(e) => setNewForm({ ...newForm, reason: e.target.value })}
                placeholder="Size issue, damaged item, exchange request..."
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
                {creating ? "Saving..." : "Create Record"}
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
                <h3 className="font-bold text-lg text-stone-900 leading-tight">Archive All Active Records?</h3>
                <p className="text-xs text-emerald-700 font-semibold">Soft-Delete (Restorable)</p>
              </div>
            </div>

            <p className="text-xs text-stone-600 leading-relaxed">
              This will mark <strong>all {counts.active} active return/exchange/refund/resale records</strong> as{" "}
              <code className="px-1 py-0.5 rounded bg-stone-100 font-mono">DELETED</code> and hide them from the active table.
              No rows are removed from MongoDB — audit logs and ledger totals remain intact, and you can restore records from{" "}
              <strong>Archived / Deleted</strong> at any time.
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
