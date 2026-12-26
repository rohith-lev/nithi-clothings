import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import AuditLog from "@/lib/models/AuditLog";
import { requireAdmin } from "@/lib/auth";

export async function GET(request: NextRequest) {
  const { errorResponse } = requireAdmin(request);
  if (errorResponse) return errorResponse;

  try {
    await connectToDatabase();
    const { searchParams } = new URL(request.url);
    const targetType = (searchParams.get("targetType") || "").trim().toUpperCase();
    const filter = targetType && targetType !== "ALL" ? { targetType } : {};

    const [logs, totalCount, filteredCount] = await Promise.all([
      AuditLog.find(filter).sort({ createdAt: -1 }).limit(200).lean(),
      AuditLog.countDocuments({}),
      AuditLog.countDocuments(filter),
    ]);

    return NextResponse.json({
      success: true,
      data: logs,
      totalCount,
      filteredCount,
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: (error as Error).message },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const { user, errorResponse } = requireAdmin(request);
  if (errorResponse) return errorResponse;

  try {
    await connectToDatabase();
    const { searchParams } = new URL(request.url);
    const body = await request.json().catch(() => ({}));

    const all = searchParams.get("all") === "true" || body.all === true;
    const id = searchParams.get("id") || body.id;

    if (all || id === "all") {
      if (user?.role !== "Super Admin") {
        return NextResponse.json(
          {
            success: false,
            error: `Forbidden: Clearing all audit logs requires Super Admin privileges (your role: ${user?.role || "unknown"}).`,
          },
          { status: 403 }
        );
      }

      const confirmToken = searchParams.get("confirm") || body.confirm;
      if (confirmToken !== "CONFIRM_CLEAR_AUDIT_LOGS") {
        return NextResponse.json(
          {
            success: false,
            error: "Confirmation required: pass confirm='CONFIRM_CLEAR_AUDIT_LOGS' to clear all audit logs.",
          },
          { status: 400 }
        );
      }

      const res = await AuditLog.deleteMany({});
      return NextResponse.json({
        success: true,
        message: `All ${res.deletedCount} audit log(s) cleared successfully.`,
        data: { deletedCount: res.deletedCount, totalCount: 0 },
      });
    }

    if (!id) {
      return NextResponse.json(
        { success: false, error: "Audit log ID is required" },
        { status: 400 }
      );
    }

    const res = await AuditLog.findByIdAndDelete(id);
    return NextResponse.json({
      success: true,
      message: "Audit log deleted",
      data: res,
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: (error as Error).message },
      { status: 500 }
    );
  }
}
