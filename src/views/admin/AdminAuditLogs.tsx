import { useState, useEffect } from "react";
import type { AuditLog } from "../../types/store";
import { adminApi } from "../../services/api";
import { AuditIcon, SearchIcon, SparklesIcon, TrashIcon } from "../../components/admin/AdminIcons";

export default function AdminAuditLogs() {
  const lSafe = (val: unknown, fallback = "") =>
    typeof val === "string" && val.trim().length > 0 ? val : fallback;
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [search, setSearch] = useState("");
  const [targetType, setTargetType] = useState("all");
  const [showDeleteAllModal, setShowDeleteAllModal] = useState(false);
  const [deletingAll, setDeletingAll] = useState(false);

  const loadLogs = async () => {
    const res = await adminApi.getAuditLogs();
    setLogs(res);
  };

  useEffect(() => {
    loadLogs();
  }, []);

  const handleConfirmClearAll = async () => {
    setDeletingAll(true);
    const res = await adminApi.clearAuditLogs();
    setDeletingAll(false);
    setShowDeleteAllModal(false);
    if (res.success) {
      loadLogs();
    } else {
      alert(`Failed to clear audit logs: ${res.error || "Unknown error"}`);
    }
  };

  const filtered = logs.filter((l) => {
    if (!l) return false;
    if (targetType !== "all" && l.targetType !== targetType) return false;
    if (search) {
      const q = search.toLowerCase();
      return (
        String(l.targetName || "").toLowerCase().includes(q) ||
        String(l.action || "").toLowerCase().includes(q) ||
        String(l.adminName || "").toLowerCase().includes(q) ||
        String(l.targetId || "").toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-6 font-body">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-stone-900 tracking-tight">
              Security & System Audit Logs
            </h1>
            <span className="px-2.5 py-0.5 rounded-full bg-[#FAF8F1] border border-[#C9A227]/40 text-[#8A5F38] text-xs font-bold font-mono">
              {logs.length} Logged Events
            </span>
          </div>
          <p className="text-xs text-stone-500 mt-1">
            Immutable, chronological timeline of catalog mutations, batch restocks, price changes, and rule revisions.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowDeleteAllModal(true)}
          className="px-3.5 py-2 text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100/80 border border-rose-200/80 rounded-xl shadow-2xs transition-all inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
        >
          <TrashIcon size={14} />
          <span>Clear All Logs</span>
        </button>
      </div>

      <div className="bg-white p-5 rounded-3xl border border-stone-200 flex flex-col sm:flex-row items-center gap-3 text-xs shadow-2xs">
        <div className="relative flex-1 w-full">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search activity by dress name, admin user, or action..."
            className="w-full pl-10 pr-4 py-2.5 bg-stone-50 border border-stone-300 rounded-xl text-stone-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#C9A227]/50"
          />
          <div className="absolute left-3.5 top-3 text-stone-400">
            <SearchIcon size={16} />
          </div>
        </div>
        <select
          value={targetType}
          onChange={(e) => setTargetType(e.target.value)}
          className="w-full sm:w-48 py-2.5 px-3 bg-stone-50 border border-stone-300 rounded-xl text-xs font-semibold text-stone-700"
        >
          <option value="all">All Mutation Types</option>
          <option value="PRODUCT">Product Modifications</option>
          <option value="STOCK">Warehouse Stock Updates</option>
          <option value="PRICING">Pricing & Discount Adjustments</option>
          <option value="SHIPPING">Shipping Rule Changes</option>
          <option value="COD">COD Rules Revisions</option>
          <option value="RETURN">Returns (incl. Archived)</option>
          <option value="REFUND">Refunds (incl. Archived)</option>
          <option value="EXCHANGE">Exchanges (incl. Archived)</option>
          <option value="RESALE">Resales (incl. Archived)</option>
        </select>
      </div>

      <div className="bg-white rounded-3xl border border-stone-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-stone-50/80 border-b border-stone-200 text-stone-500 uppercase tracking-wider text-[10px]">
              <tr>
                <th className="p-4">Timestamp</th>
                <th className="p-4">Administrator</th>
                <th className="p-4">Action Event</th>
                <th className="p-4">Target Resource</th>
                <th className="p-4">Previous State</th>
                <th className="p-4">Applied State</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-16 text-center text-stone-400">
                    No activity logs recorded matching query.
                  </td>
                </tr>
              ) : (
                filtered.map((log) => (
                  <tr key={log.id} className="hover:bg-stone-50/80 transition-colors">
                    <td className="p-4 font-mono text-stone-500 text-[11px] whitespace-nowrap">
                      {log.timestamp}
                    </td>
                    <td className="p-4 font-bold text-stone-900">
                      <span className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-emerald-500" />
                        {log.adminName}
                      </span>
                    </td>
                    <td className="p-4">
                      <span className="px-2.5 py-1 rounded-full bg-[#FAF8F1] border border-[#C9A227]/40 text-[#8A5F38] font-bold text-[10px]">
                        {log.action}
                      </span>
                    </td>
                    <td className="p-4 font-semibold text-stone-800">{lSafe(log.targetName, "Archived / Unknown")}</td>
                    <td className="p-4 font-mono text-stone-400 text-[11px] max-w-xs truncate">
                      {lSafe(log.oldValue, "—")}
                    </td>
                    <td className="p-4 font-mono text-emerald-800 text-[11px] max-w-xs truncate font-bold">
                      {lSafe(log.newValue, "—")}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Clear All Audit Logs Confirmation Modal */}
      {showDeleteAllModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl border border-stone-200 max-w-md w-full p-6 sm:p-7 text-stone-800 animate-in zoom-in-95 duration-150 space-y-4">
            <div className="flex items-center gap-3 text-rose-600">
              <div className="w-11 h-11 rounded-2xl bg-rose-50 flex items-center justify-center border border-rose-200">
                <TrashIcon size={22} />
              </div>
              <div>
                <h3 className="font-bold text-lg text-stone-900 leading-tight">Clear All Audit Logs?</h3>
                <p className="text-xs text-rose-600 font-semibold">Irreversible Action</p>
              </div>
            </div>

            <p className="text-xs text-stone-600 leading-relaxed">
              Are you sure you want to permanently clear <strong>all {logs.length} system audit logs</strong> from MongoDB Atlas?
            </p>

            <div className="p-3.5 bg-rose-50 rounded-2xl border border-rose-200 text-xs text-rose-900 space-y-1">
              <p className="font-bold">⚠️ Warning:</p>
              <p>System activity records and audit trails will be purged.</p>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={deletingAll}
                onClick={() => setShowDeleteAllModal(false)}
                className="px-4 py-2.5 border border-stone-200 rounded-xl text-xs font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingAll}
                onClick={handleConfirmClearAll}
                className="px-5 py-2.5 bg-rose-600 text-white rounded-xl text-xs font-bold hover:bg-rose-700 shadow-md transition disabled:opacity-50 flex items-center gap-2"
              >
                {deletingAll ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Clearing Logs...</span>
                  </>
                ) : (
                  <span>Yes, Clear All Logs</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
