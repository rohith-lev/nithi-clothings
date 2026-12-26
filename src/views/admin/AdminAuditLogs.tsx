import { useState, useEffect, useCallback } from "react";
import type { AuditLog } from "../../types/store";
import { adminApi } from "../../services/api";
import { useAdminAuth } from "../../services/auth";
import { SearchIcon, TrashIcon } from "../../components/admin/AdminIcons";

const CONFIRM_CLEAR_AUDIT_TOKEN = "CONFIRM_CLEAR_AUDIT_LOGS";

export default function AdminAuditLogs() {
  const { user } = useAdminAuth();
  const isSuperAdmin = user?.role === "Super Admin";

  const lSafe = (val: unknown, fallback = "") =>
    typeof val === "string" && val.trim().length > 0 ? val : fallback;

  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [targetType, setTargetType] = useState("all");
  const [showDeleteAllModal, setShowDeleteAllModal] = useState(false);
  const [deletingAll, setDeletingAll] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const showToast = useCallback((text: string, type: "success" | "error" = "success") => {
    setToast({ type, text });
    setTimeout(() => {
      setToast((curr) => (curr?.text === text ? null : curr));
    }, 5000);
  }, []);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    const res = await adminApi.getAuditLogsWithMeta();
    if (res.success) {
      setLogs(res.data);
      setTotalCount(res.totalCount);
    } else {
      const msg = res.error || "Failed to load audit logs from the server.";
      setLoadError(msg);
      showToast(msg, "error");
    }
    setLoading(false);
  }, [showToast]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const handleOpenClearModal = () => {
    setModalError(null);
    if (!isSuperAdmin) {
      showToast(
        `Clearing all audit logs requires Super Admin privileges (signed in as: ${user?.role || "unknown"}).`,
        "error"
      );
      return;
    }
    setShowDeleteAllModal(true);
  };

  const handleConfirmClearAll = async () => {
    if (deletingAll) return; // guard against duplicate queued clicks
    setDeletingAll(true);
    setModalError(null);

    try {
      const res = await adminApi.clearAuditLogs(CONFIRM_CLEAR_AUDIT_TOKEN);
      if (res.success) {
        setLogs([]);
        setTotalCount(0);
        setShowDeleteAllModal(false);
        showToast(res.message || `Cleared ${res.data?.count ?? 0} audit log(s) successfully.`, "success");
        // Re-sync with database to guarantee badge & table match backend state
        await loadLogs();
      } else {
        const errMsg = res.error || "Failed to clear audit logs. Please check your permissions and try again.";
        setModalError(errMsg);
        showToast(errMsg, "error");
      }
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : "Network error while clearing audit logs.";
      setModalError(errMsg);
      showToast(errMsg, "error");
    } finally {
      setDeletingAll(false);
    }
  };

  const filtered = logs.filter((l) => {
    if (!l) return false;
    if (targetType !== "all" && String(l.targetType || "").toUpperCase() !== targetType.toUpperCase()) {
      return false;
    }
    if (search.trim()) {
      const q = search.toLowerCase().trim();
      return (
        String(l.targetName || "").toLowerCase().includes(q) ||
        String(l.action || "").toLowerCase().includes(q) ||
        String(l.adminName || "").toLowerCase().includes(q) ||
        String(l.targetId || "").toLowerCase().includes(q) ||
        String(l.targetType || "").toLowerCase().includes(q)
      );
    }
    return true;
  });

  const isFiltering = targetType !== "all" || search.trim().length > 0;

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
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-stone-900 tracking-tight">
              Security & System Audit Logs
            </h1>
            <span className="px-2.5 py-0.5 rounded-full bg-[#FAF8F1] border border-[#C9A227]/40 text-[#8A5F38] text-xs font-bold font-mono">
              {isFiltering
                ? `${filtered.length} / ${totalCount} Logged Events`
                : `${totalCount} Logged Events`}
            </span>
          </div>
          <p className="text-xs text-stone-500 mt-1">
            Chronological timeline of catalog mutations, stock updates, price changes, and return/archive events. Super Admin can clear history with confirmation.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenClearModal}
          disabled={loading || totalCount === 0 || deletingAll}
          title={
            !isSuperAdmin
              ? "Only Super Admin can clear audit logs"
              : totalCount === 0
                ? "No audit logs to clear"
                : "Clear all audit logs"
          }
          className="px-3.5 py-2 text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100/80 border border-rose-200/80 rounded-xl shadow-2xs transition-all inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <TrashIcon size={14} />
          <span>{deletingAll ? "Clearing..." : "Clear All Logs"}</span>
        </button>
      </div>

      {/* Inline Load Error Alert */}
      {loadError && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-900 flex items-center justify-between gap-3"
        >
          <span className="font-semibold">⚠ {loadError}</span>
          <button
            type="button"
            onClick={loadLogs}
            className="px-3 py-1 rounded-lg bg-rose-600 text-white font-bold hover:bg-rose-700 shrink-0 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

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
          className="w-full sm:w-56 py-2.5 px-3 bg-stone-50 border border-stone-300 rounded-xl text-xs font-semibold text-stone-700"
        >
          <option value="all">All Mutation Types</option>
          <option value="PRODUCT">Product Modifications</option>
          <option value="CATEGORY">Category Changes</option>
          <option value="CUSTOMER">Customer Changes</option>
          <option value="STOCK">Warehouse Stock Updates</option>
          <option value="PRICING">Pricing & Discount Adjustments</option>
          <option value="SHIPPING">Shipping Rule Changes</option>
          <option value="COD">COD Rules Revisions</option>
          <option value="PAYMENT">Payments (incl. Archived)</option>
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
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-16 text-center text-stone-400">
                    Loading audit logs...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-16 text-center text-stone-400">
                    {isFiltering
                      ? "No activity logs match the selected filter or search."
                      : "No activity logs recorded."}
                  </td>
                </tr>
              ) : (
                filtered.map((log, idx) => (
                  <tr key={log.id || `${log.timestamp}-${idx}`} className="hover:bg-stone-50/80 transition-colors">
                    <td className="p-4 font-mono text-stone-500 text-[11px] whitespace-nowrap">
                      {lSafe(log.timestamp, "—")}
                    </td>
                    <td className="p-4 font-bold text-stone-900">
                      <span className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-emerald-500" />
                        {lSafe(log.adminName, "System")}
                      </span>
                    </td>
                    <td className="p-4">
                      <span className="px-2.5 py-1 rounded-full bg-[#FAF8F1] border border-[#C9A227]/40 text-[#8A5F38] font-bold text-[10px]">
                        {lSafe(log.action, "EVENT")}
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
                <p className="text-xs text-rose-600 font-semibold">Irreversible Super Admin Action</p>
              </div>
            </div>

            <p className="text-xs text-stone-600 leading-relaxed">
              Are you sure you want to permanently clear <strong>all {totalCount} system audit logs</strong> from MongoDB?
            </p>

            <div className="p-3.5 bg-rose-50 rounded-2xl border border-rose-200 text-xs text-rose-900 space-y-1">
              <p className="font-bold">⚠️ Warning:</p>
              <p>System activity records and audit trails will be purged. Returns, orders, and ledger records are not affected.</p>
            </div>

            {modalError && (
              <div
                role="alert"
                className="p-3 rounded-xl border border-rose-300 bg-rose-100/80 text-xs text-rose-900 font-semibold leading-relaxed"
              >
                {modalError}
              </div>
            )}

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={deletingAll}
                onClick={() => {
                  setModalError(null);
                  setShowDeleteAllModal(false);
                }}
                className="px-4 py-2.5 border border-stone-200 rounded-xl text-xs font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingAll}
                onClick={handleConfirmClearAll}
                className="px-5 py-2.5 bg-rose-600 text-white rounded-xl text-xs font-bold hover:bg-rose-700 shadow-md transition disabled:opacity-50 flex items-center gap-2 cursor-pointer"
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
