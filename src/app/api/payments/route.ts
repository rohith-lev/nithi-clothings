import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import PaymentTransaction, { PAYMENT_STATUSES } from "@/lib/models/PaymentTransaction";
import AuditLog from "@/lib/models/AuditLog";
import { requireAdmin } from "@/lib/auth";

const ACTIVE_FILTER = {
  isDeleted: { $ne: true },
  deletedAt: null,
  status: { $ne: "DELETED" },
};

const ARCHIVED_FILTER = {
  $or: [{ isDeleted: true }, { deletedAt: { $ne: null } }, { status: "DELETED" }],
};

function cleanStr(val: unknown, max = 300): string {
  if (typeof val !== "string") return "";
  return val.replace(/[<>]/g, "").trim().slice(0, max);
}

function formatDisplayDate(d = new Date()): string {
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

async function computePaymentCounts() {
  const all = await PaymentTransaction.find(
    {},
    { method: 1, amount: 1, status: 1, previousStatus: 1, isDeleted: 1, deletedAt: 1 }
  ).lean();

  let active = 0;
  let archived = 0;
  let totalActiveAmount = 0;
  let totalArchivedAmount = 0;
  let totalLedgerAmount = 0;
  let totalSettled = 0;
  let codAdvancesCollected = 0;
  let pendingCodBalance = 0;

  for (const doc of all as any[]) {
    const amt = Number.isFinite(Number(doc.amount)) ? Math.max(0, Number(doc.amount)) : 0;
    const isArchived = doc.isDeleted === true || doc.deletedAt != null || doc.status === "DELETED";
    const effectiveStatus = isArchived ? doc.previousStatus || "SUCCESS" : doc.status;
    const methodLower = String(doc.method || "").toLowerCase();

    totalLedgerAmount += amt;
    if (isArchived) {
      archived++;
      totalArchivedAmount += amt;
    } else {
      active++;
      totalActiveAmount += amt;
    }

    if (effectiveStatus === "SUCCESS") {
      totalSettled += amt;
      if (methodLower.includes("advance")) {
        codAdvancesCollected += amt;
      }
    } else if (effectiveStatus === "PENDING_DELIVERY" || (effectiveStatus === "PENDING" && methodLower.includes("cod"))) {
      pendingCodBalance += amt;
    }
  }

  return {
    active,
    archived,
    total: all.length,
    totalActiveAmount,
    totalArchivedAmount,
    totalLedgerAmount,
    totalSettled,
    codAdvancesCollected,
    pendingCodBalance,
  };
}

/**
 * GET /api/payments
 * Defaults to active records (`isDeleted != true`, `deletedAt == null`, `status != "DELETED"`).
 * Use `?view=archived` (or `?onlyDeleted=true`) for soft-deleted rows, `?view=all` for both.
 */
export async function GET(request: NextRequest) {
  const { errorResponse } = requireAdmin(request);
  if (errorResponse) return errorResponse;

  try {
    await connectToDatabase();
    const { searchParams } = new URL(request.url);
    const viewParam = (searchParams.get("view") || "").toLowerCase().trim();
    const onlyDeleted = searchParams.get("onlyDeleted") === "true";
    const includeDeleted = searchParams.get("includeDeleted") === "true";
    const methodParam = (searchParams.get("method") || "all").toLowerCase().trim();

    const conditions: Record<string, any>[] = [];
    if (viewParam === "archived" || viewParam === "deleted" || onlyDeleted) {
      conditions.push(ARCHIVED_FILTER);
    } else if (viewParam === "all" || includeDeleted) {
      // No filter
    } else {
      conditions.push(ACTIVE_FILTER);
    }

    if (methodParam === "upi") {
      conditions.push({ method: /upi|gpay|phonepe|online|card|net\s*banking|razorpay/i });
    } else if (methodParam === "cod") {
      conditions.push({ method: /cod|cash/i });
    }

    const query = conditions.length > 0 ? { $and: conditions } : {};
    const [records, counts] = await Promise.all([
      PaymentTransaction.find(query).sort({ createdAt: -1 }).lean(),
      computePaymentCounts(),
    ]);

    return NextResponse.json({
      success: true,
      data: records,
      counts,
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: "Failed to fetch payment transactions: " + (error as Error).message },
      { status: 500 }
    );
  }
}

/**
 * POST /api/payments
 * Records a new payment transaction.
 */
export async function POST(request: NextRequest) {
  const { user, errorResponse } = requireAdmin(request);
  if (errorResponse) return errorResponse;

  try {
    await connectToDatabase();
    const body = await request.json().catch(() => ({}));

    const id = cleanStr(body.id, 60) || `TXN-${Date.now().toString().slice(-6)}`;
    const orderId = cleanStr(body.orderId, 60);
    const customer = cleanStr(body.customer, 120);
    const method = cleanStr(body.method, 80) || "UPI / Online";
    const reference = cleanStr(body.reference, 120);
    const notes = cleanStr(body.notes, 400);
    const parsedAmount = Number(body.amount);
    const amount = Number.isFinite(parsedAmount) && parsedAmount >= 0 ? Math.round(parsedAmount * 100) / 100 : 0;

    if (!orderId || !customer) {
      return NextResponse.json(
        { success: false, error: "Order ID and customer name are required." },
        { status: 400 }
      );
    }

    const rawStatus = String(body.status || "SUCCESS").toUpperCase().trim();
    const status =
      rawStatus !== "DELETED" && (PAYMENT_STATUSES as readonly string[]).includes(rawStatus)
        ? rawStatus
        : "SUCCESS";

    const existing = await PaymentTransaction.findOne({ id }).lean();
    if (existing) {
      return NextResponse.json(
        { success: false, error: `Transaction ID "${id}" already exists.` },
        { status: 409 }
      );
    }

    const created = await new PaymentTransaction({
      id,
      orderId,
      customer,
      method,
      amount,
      status,
      previousStatus: "",
      reference,
      notes,
      date: cleanStr(body.date, 60) || formatDisplayDate(),
      isDeleted: false,
      deletedAt: null,
      archivedAt: null,
      deletedBy: null,
    }).save();

    try {
      await new AuditLog({
        id: `log-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        timestamp: new Date().toISOString(),
        adminName: user?.name || "Super Admin",
        action: "CREATE",
        targetType: "PAYMENT",
        targetId: created.id,
        targetName: `${created.id} (${created.orderId})`,
        oldValue: "",
        newValue: `${created.method} | ₹${created.amount} | ${created.status}`,
        reason: "Recorded via Payments & Financial Settlement",
      }).save();
    } catch (logErr) {
      console.error("Non-fatal audit log error:", logErr);
    }

    const counts = await computePaymentCounts();
    return NextResponse.json({
      success: true,
      data: created,
      counts,
      message: `Transaction ${created.id} recorded.`,
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: "Failed to record payment: " + (error as Error).message },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/payments
 * Restores soft-deleted/archived transactions (`action: "restore"`).
 */
export async function PATCH(request: NextRequest) {
  const { user, errorResponse } = requireAdmin(request);
  if (errorResponse) return errorResponse;

  try {
    await connectToDatabase();
    const body = await request.json().catch(() => ({}));
    const id = cleanStr(body.id, 60);

    if (!id) {
      return NextResponse.json(
        { success: false, error: "Transaction ID is required." },
        { status: 400 }
      );
    }

    const rec = await PaymentTransaction.findOne({ id });
    if (!rec) {
      return NextResponse.json(
        { success: false, error: `Transaction "${id}" not found.` },
        { status: 404 }
      );
    }

    const adminName = user?.name || user?.email || "Super Admin";

    if (body.action === "restore" || body.restore === true) {
      const nextStatus =
        rec.previousStatus && rec.previousStatus !== "DELETED"
          ? rec.previousStatus
          : "SUCCESS";
      rec.isDeleted = false;
      rec.deletedAt = null;
      rec.archivedAt = null;
      rec.deletedBy = null;
      rec.status = nextStatus;
      rec.updatedAt = new Date();
      await rec.save();

      try {
        await new AuditLog({
          id: `log-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          timestamp: new Date().toISOString(),
          adminName,
          action: "RESTORE",
          targetType: "PAYMENT",
          targetId: rec.id,
          targetName: `${rec.id} (${rec.orderId})`,
          oldValue: "Status: DELETED, isDeleted: true",
          newValue: `Status: ${nextStatus}, isDeleted: false`,
          reason: "Restored from archived payment transactions",
        }).save();
      } catch (logErr) {
        console.error("Non-fatal audit log error:", logErr);
      }

      const counts = await computePaymentCounts();
      return NextResponse.json({
        success: true,
        data: rec,
        counts,
        message: `Transaction ${rec.id} restored to active ledger.`,
      });
    }

    return NextResponse.json(
      { success: false, error: "Unsupported PATCH action. Use action: 'restore'." },
      { status: 400 }
    );
  } catch (error) {
    return NextResponse.json(
      { success: false, error: "Failed to update payment: " + (error as Error).message },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/payments
 * SOFT DELETE / ARCHIVE ONLY — never removes financial rows from MongoDB so historical totals
 * and audit trails remain intact.
 */
export async function DELETE(request: NextRequest) {
  const { user, errorResponse } = requireAdmin(request);
  if (errorResponse) return errorResponse;

  try {
    await connectToDatabase();
    const { searchParams } = new URL(request.url);
    const body = await request.json().catch(() => ({}));

    const archiveAll = searchParams.get("all") === "true" || body.all === true;
    const rawId = searchParams.get("id") || body.id;
    const rawIds: string[] = Array.isArray(body.ids)
      ? body.ids.map((v: unknown) => cleanStr(v, 60)).filter(Boolean)
      : rawId
        ? [cleanStr(rawId, 60)]
        : [];

    if (!archiveAll && rawIds.length === 0) {
      return NextResponse.json(
        { success: false, error: "Transaction ID (or all=true) is required." },
        { status: 400 }
      );
    }

    const filter = archiveAll
      ? ACTIVE_FILTER
      : { id: { $in: rawIds }, ...ACTIVE_FILTER };

    const targets = await PaymentTransaction.find(filter);

    if (targets.length === 0) {
      const counts = await computePaymentCounts();
      if (archiveAll) {
        return NextResponse.json({
          success: true,
          softDeleted: true,
          data: { archivedCount: 0, ids: [], deletedAt: null },
          counts,
          message: "No active transactions to archive.",
        });
      }
      return NextResponse.json(
        { success: false, error: `Active transaction "${rawIds[0]}" not found (it may already be archived).` },
        { status: 404 }
      );
    }

    const now = new Date();
    const adminName = user?.name || user?.email || "Super Admin";
    const archivedIds: string[] = [];

    for (const rec of targets) {
      const priorStatus = rec.status !== "DELETED" ? rec.status : rec.previousStatus || "SUCCESS";
      rec.previousStatus = priorStatus;
      rec.status = "DELETED";
      rec.isDeleted = true;
      rec.deletedAt = now;
      rec.archivedAt = now;
      rec.deletedBy = adminName;
      rec.updatedAt = now;
      await rec.save();
      archivedIds.push(rec.id);

      try {
        await new AuditLog({
          id: `log-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          timestamp: now.toISOString(),
          adminName,
          action: "SOFT_DELETE",
          targetType: "PAYMENT",
          targetId: rec.id,
          targetName: `${rec.id} (${rec.orderId})`,
          oldValue: `Status: ${priorStatus}, Amount: ₹${rec.amount || 0}, isDeleted: false`,
          newValue: `Status: DELETED, isDeleted: true, deletedAt: ${now.toISOString()}`,
          reason: archiveAll
            ? "Bulk soft-delete / archive via Payments Ledger"
            : "Archived via Payments & Financial Settlement",
        }).save();
      } catch (logErr) {
        console.error("Non-fatal audit log error:", logErr);
      }
    }

    const counts = await computePaymentCounts();
    return NextResponse.json({
      success: true,
      softDeleted: true,
      data: {
        archivedCount: archivedIds.length,
        ids: archivedIds,
        deletedAt: now.toISOString(),
      },
      counts,
      message: `${archivedIds.length} transaction(s) archived (soft-deleted) and hidden from active view. Ledger totals preserved.`,
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: "Failed to archive payment transaction: " + (error as Error).message },
      { status: 500 }
    );
  }
}
