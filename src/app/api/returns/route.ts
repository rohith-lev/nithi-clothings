import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import ReturnRecord, {
  RETURN_RECORD_TYPES,
  RETURN_RECORD_STATUSES,
  type ReturnRecordType,
} from "@/lib/models/ReturnRecord";
import AuditLog from "@/lib/models/AuditLog";
import { requireAdmin, escapeRegex } from "@/lib/auth";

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

function normalizeType(val: unknown): ReturnRecordType {
  const upper = String(val || "RETURN").toUpperCase().trim();
  return (RETURN_RECORD_TYPES as readonly string[]).includes(upper)
    ? (upper as ReturnRecordType)
    : "RETURN";
}

function formatDateLabel(d = new Date()): string {
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

async function computeSummaryCounts() {
  const all = await ReturnRecord.find({}, { isDeleted: 1, deletedAt: 1, status: 1, amount: 1, type: 1 }).lean();
  let active = 0;
  let archived = 0;
  let totalAmountActive = 0;
  let totalAmountArchived = 0;
  let totalLedgerAmount = 0;

  for (const doc of all as any[]) {
    const amt = Number.isFinite(Number(doc.amount)) ? Math.max(0, Number(doc.amount)) : 0;
    const isSoftDeleted = doc.isDeleted === true || doc.deletedAt != null || doc.status === "DELETED";
    totalLedgerAmount += amt;
    if (isSoftDeleted) {
      archived++;
      totalAmountArchived += amt;
    } else {
      active++;
      totalAmountActive += amt;
    }
  }

  return {
    active,
    archived,
    total: all.length,
    totalAmountActive,
    totalAmountArchived,
    totalLedgerAmount,
  };
}

/**
 * GET /api/returns
 * - Default (view=active): excludes all soft-deleted/archived records (`isDeleted != true`, `deletedAt == null`, `status != "DELETED"`).
 * - view=archived (or onlyDeleted=true): returns only soft-deleted/archived records.
 * - view=all (or includeDeleted=true): returns both active and archived records.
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
    const typeParam = (searchParams.get("type") || "ALL").toUpperCase().trim();
    const search = (searchParams.get("search") || "").trim();

    const conditions: Record<string, any>[] = [];

    if (viewParam === "archived" || viewParam === "deleted" || onlyDeleted) {
      conditions.push(ARCHIVED_FILTER);
    } else if (viewParam === "all" || includeDeleted) {
      // No soft-delete filter when explicitly viewing all records
    } else {
      conditions.push(ACTIVE_FILTER);
    }

    if (typeParam && typeParam !== "ALL" && (RETURN_RECORD_TYPES as readonly string[]).includes(typeParam)) {
      conditions.push({ type: typeParam });
    }

    if (search) {
      const safe = escapeRegex(search);
      if (safe) {
        const re = new RegExp(safe, "i");
        conditions.push({
          $or: [
            { id: re },
            { orderId: re },
            { customer: re },
            { product: re },
            { reason: re },
          ],
        });
      }
    }

    const query = conditions.length > 0 ? { $and: conditions } : {};
    const [records, counts] = await Promise.all([
      ReturnRecord.find(query).sort({ createdAt: -1 }).lean(),
      computeSummaryCounts(),
    ]);

    return NextResponse.json({
      success: true,
      data: records,
      counts,
      view:
        viewParam === "archived" || viewParam === "deleted" || onlyDeleted
          ? "archived"
          : viewParam === "all" || includeDeleted
            ? "all"
            : "active",
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: "Failed to fetch return records: " + (error as Error).message },
      { status: 500 }
    );
  }
}

/**
 * POST /api/returns
 * Creates a new Return / Exchange / Refund / Resale record.
 */
export async function POST(request: NextRequest) {
  const { user, errorResponse } = requireAdmin(request);
  if (errorResponse) return errorResponse;

  try {
    await connectToDatabase();
    const body = await request.json().catch(() => ({}));

    const type = normalizeType(body.type);
    const prefix =
      type === "REFUND" ? "REF" : type === "EXCHANGE" ? "EXC" : type === "RESALE" ? "RSL" : "RET";

    const id = cleanStr(body.id, 60) || `${prefix}-${Date.now().toString().slice(-6)}`;
    const orderId = cleanStr(body.orderId, 60);
    const customer = cleanStr(body.customer, 120);
    const product = cleanStr(body.product, 160);
    const reason = cleanStr(body.reason, 400);
    const notes = cleanStr(body.notes, 500);
    const parsedAmount = Number(body.amount);
    const amount = Number.isFinite(parsedAmount) && parsedAmount >= 0 ? Math.round(parsedAmount * 100) / 100 : 0;

    if (!orderId || !customer || !product) {
      return NextResponse.json(
        { success: false, error: "Order ID, customer name, and product name are required." },
        { status: 400 }
      );
    }

    const requestedStatus = String(body.status || "PENDING_APPROVAL").toUpperCase().trim();
    const safeStatus =
      requestedStatus !== "DELETED" && (RETURN_RECORD_STATUSES as readonly string[]).includes(requestedStatus)
        ? requestedStatus
        : "PENDING_APPROVAL";

    const existing = await ReturnRecord.findOne({ id }).lean();
    if (existing) {
      return NextResponse.json(
        { success: false, error: `A record with ID "${id}" already exists.` },
        { status: 409 }
      );
    }

    const created = await new ReturnRecord({
      id,
      type,
      orderId,
      customer,
      product,
      reason,
      amount,
      status: safeStatus,
      previousStatus: "",
      date: cleanStr(body.date, 40) || formatDateLabel(),
      notes,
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
        targetType: type,
        targetId: created.id,
        targetName: `${created.id} (${created.orderId})`,
        oldValue: "",
        newValue: `${type} | Status: ${created.status} | Amount: ₹${created.amount}`,
        reason: reason || "Created via Returns & Refunds Desk",
      }).save();
    } catch (logErr) {
      console.error("Non-fatal audit log error:", logErr);
    }

    const counts = await computeSummaryCounts();
    return NextResponse.json({
      success: true,
      data: created,
      counts,
      message: `${type} record #${created.id} created.`,
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: "Failed to create return record: " + (error as Error).message },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/returns
 * Supports status/notes updates and restoring soft-deleted/archived records (`action: "restore"`).
 */
export async function PATCH(request: NextRequest) {
  const { user, errorResponse } = requireAdmin(request);
  if (errorResponse) return errorResponse;

  try {
    await connectToDatabase();
    const body = await request.json().catch(() => ({}));
    const id = cleanStr(body.id, 60);
    const ids: string[] = Array.isArray(body.ids)
      ? body.ids.map((v: unknown) => cleanStr(v, 60)).filter(Boolean)
      : id
        ? [id]
        : [];

    if (ids.length === 0) {
      return NextResponse.json(
        { success: false, error: "Record ID is required." },
        { status: 400 }
      );
    }

    const adminName = user?.name || user?.email || "Super Admin";
    const isRestore = body.action === "restore" || body.restore === true;

    if (isRestore) {
      const records = await ReturnRecord.find({ id: { $in: ids } });
      if (records.length === 0) {
        return NextResponse.json(
          { success: false, error: "No matching archived records found." },
          { status: 404 }
        );
      }

      const restoredIds: string[] = [];
      for (const rec of records) {
        const nextStatus =
          rec.previousStatus && rec.previousStatus !== "DELETED"
            ? rec.previousStatus
            : "PENDING_APPROVAL";
        const prevVal = `Status: ${rec.status}, isDeleted: ${rec.isDeleted}`;
        rec.isDeleted = false;
        rec.deletedAt = null;
        rec.archivedAt = null;
        rec.deletedBy = null;
        rec.status = nextStatus;
        rec.updatedAt = new Date();
        await rec.save();
        restoredIds.push(rec.id);

        try {
          await new AuditLog({
            id: `log-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            timestamp: new Date().toISOString(),
            adminName,
            action: "RESTORE",
            targetType: rec.type || "RETURN",
            targetId: rec.id,
            targetName: `${rec.id} (${rec.orderId})`,
            oldValue: prevVal,
            newValue: `Status: ${nextStatus}, isDeleted: false`,
            reason: "Restored from archived/deleted records",
          }).save();
        } catch (logErr) {
          console.error("Non-fatal audit log error:", logErr);
        }
      }

      const counts = await computeSummaryCounts();
      return NextResponse.json({
        success: true,
        data: { restoredCount: restoredIds.length, ids: restoredIds },
        counts,
        message: `Restored ${restoredIds.length} record(s) back to active view.`,
      });
    }

    // Standard single-record update (approve, status transition, notes, amount)
    const rec = await ReturnRecord.findOne({ id: ids[0] });
    if (!rec) {
      return NextResponse.json(
        { success: false, error: `Return record "${ids[0]}" not found.` },
        { status: 404 }
      );
    }

    if (rec.isDeleted || rec.deletedAt != null || rec.status === "DELETED") {
      return NextResponse.json(
        { success: false, error: "Cannot edit an archived/deleted record. Restore it first." },
        { status: 409 }
      );
    }

    const oldSnapshot = `Status: ${rec.status}, Amount: ₹${rec.amount || 0}`;

    if (body.status !== undefined) {
      const nextStatus = String(body.status).toUpperCase().trim();
      if (nextStatus === "DELETED") {
        return NextResponse.json(
          { success: false, error: "Use DELETE /api/returns to archive/soft-delete a record." },
          { status: 400 }
        );
      }
      if (!(RETURN_RECORD_STATUSES as readonly string[]).includes(nextStatus)) {
        return NextResponse.json(
          { success: false, error: `Invalid status "${nextStatus}".` },
          { status: 400 }
        );
      }
      rec.status = nextStatus;
    }

    if (body.type !== undefined) rec.type = normalizeType(body.type);
    if (body.reason !== undefined) rec.reason = cleanStr(body.reason, 400);
    if (body.notes !== undefined) rec.notes = cleanStr(body.notes, 500);
    if (body.amount !== undefined) {
      const amt = Number(body.amount);
      if (Number.isFinite(amt) && amt >= 0) rec.amount = Math.round(amt * 100) / 100;
    }

    rec.updatedAt = new Date();
    await rec.save();

    try {
      await new AuditLog({
        id: `log-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        timestamp: new Date().toISOString(),
        adminName,
        action: "UPDATE",
        targetType: rec.type || "RETURN",
        targetId: rec.id,
        targetName: `${rec.id} (${rec.orderId})`,
        oldValue: oldSnapshot,
        newValue: `Status: ${rec.status}, Amount: ₹${rec.amount || 0}`,
        reason: "Updated via Returns & Refunds Desk",
      }).save();
    } catch (logErr) {
      console.error("Non-fatal audit log error:", logErr);
    }

    const counts = await computeSummaryCounts();
    return NextResponse.json({
      success: true,
      data: rec,
      counts,
      message: `Record #${rec.id} updated successfully.`,
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: "Failed to update return record: " + (error as Error).message },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/returns
 * SOFT DELETE ONLY — marks records with `isDeleted: true`, `deletedAt`, `archivedAt`, `deletedBy`, `status: "DELETED"`
 * instead of removing documents from MongoDB, preserving audit & financial ledger integrity.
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
        { success: false, error: "Return record ID (or all=true) is required." },
        { status: 400 }
      );
    }

    const targetFilter = archiveAll
      ? ACTIVE_FILTER
      : {
          id: { $in: rawIds },
          ...ACTIVE_FILTER,
        };

    const recordsToArchive = await ReturnRecord.find(targetFilter);

    if (recordsToArchive.length === 0) {
      const counts = await computeSummaryCounts();
      if (archiveAll) {
        return NextResponse.json({
          success: true,
          softDeleted: true,
          data: { archivedCount: 0, ids: [], deletedAt: null },
          counts,
          message: "No active return records to archive.",
        });
      }
      return NextResponse.json(
        { success: false, error: "Active return record not found (it may already be archived)." },
        { status: 404 }
      );
    }

    const now = new Date();
    const adminName = user?.name || user?.email || "Super Admin";
    const archivedIds: string[] = [];

    for (const rec of recordsToArchive) {
      const priorStatus = rec.status !== "DELETED" ? rec.status : rec.previousStatus || "PENDING_APPROVAL";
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
          targetType: rec.type || "RETURN",
          targetId: rec.id,
          targetName: `${rec.id} (${rec.orderId})`,
          oldValue: `Status: ${priorStatus}, Amount: ₹${rec.amount || 0}, isDeleted: false`,
          newValue: `Status: DELETED, isDeleted: true, deletedAt: ${now.toISOString()}`,
          reason: archiveAll ? "Bulk soft-delete / archive" : "Archived via Returns & Refunds Desk",
        }).save();
      } catch (logErr) {
        console.error("Non-fatal audit log error:", logErr);
      }
    }

    const counts = await computeSummaryCounts();
    return NextResponse.json({
      success: true,
      softDeleted: true,
      data: {
        archivedCount: archivedIds.length,
        ids: archivedIds,
        deletedAt: now.toISOString(),
      },
      counts,
      message: `${archivedIds.length} record(s) archived (soft-deleted) and hidden from active views. Audit and ledger totals remain intact.`,
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: "Failed to archive return record: " + (error as Error).message },
      { status: 500 }
    );
  }
}
