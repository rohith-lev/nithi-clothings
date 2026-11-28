import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import Customer from "@/lib/models/Customer";
import Order from "@/lib/models/Order";
import { requireAdmin, escapeRegex } from "@/lib/auth";

export async function GET(request: NextRequest) {
  const { errorResponse } = requireAdmin(request);
  if (errorResponse) return errorResponse;

  try {
    await connectToDatabase();
    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search");
    const customerId = searchParams.get("customerId");
    const includeOrders = searchParams.get("includeOrders") === "true";

    if (customerId && includeOrders) {
      const cust = await Customer.findOne({ customerId }).lean();
      if (!cust) {
        return NextResponse.json({ success: false, error: "Customer not found" }, { status: 404 });
      }
      const phoneDigits = String((cust as any).phone || "").replace(/[^0-9]/g, "").slice(-10);
      const orFilters: Record<string, unknown>[] = [{ customerId }];
      if (phoneDigits) orFilters.push({ customerPhone: new RegExp(`${escapeRegex(phoneDigits)}$`) });
      if ((cust as any).email) orFilters.push({ customerEmail: String((cust as any).email).toLowerCase() });

      const orders = await Order.find({ $or: orFilters }).sort({ createdAt: -1 }).limit(100).lean();
      return NextResponse.json({ success: true, data: cust, orders });
    }

    const filter: Record<string, unknown> = {};
    if (search) {
      const safeSearch = escapeRegex(search.trim());
      if (safeSearch) {
        const regex = new RegExp(safeSearch, "i");
        filter.$or = [{ name: regex }, { phone: regex }, { email: regex }, { customerId: regex }];
      }
    }

    const customers = await Customer.find(filter).sort({ registrationDate: -1 }).limit(500).lean();
    return NextResponse.json({ success: true, data: customers });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: (error as Error).message },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const { errorResponse } = requireAdmin(request);
  if (errorResponse) return errorResponse;

  try {
    await connectToDatabase();
    const body = await request.json().catch(() => ({}));
    const customerId = typeof body.customerId === "string" ? body.customerId.trim() : "";
    const status = typeof body.status === "string" ? body.status.toUpperCase().trim() : "";
    if (!customerId || !["ACTIVE", "INACTIVE", "BLOCKED"].includes(status)) {
      return NextResponse.json(
        { success: false, error: "Valid customerId and status (ACTIVE, INACTIVE, BLOCKED) are required." },
        { status: 400 }
      );
    }

    const updated = await Customer.findOneAndUpdate(
      { customerId },
      { $set: { status } },
      { returnDocument: "after" }
    ).lean();

    if (!updated) {
      return NextResponse.json({ success: false, error: "Customer not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true, data: updated });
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
    const customerId = searchParams.get("customerId") || searchParams.get("id") || body.customerId || body.id;

    if (all || customerId === "all") {
      const confirmToken = searchParams.get("confirm") || body.confirm;
      if (confirmToken !== "CONFIRM_PURGE_ALL_CUSTOMERS" || user?.role !== "Super Admin") {
        return NextResponse.json(
          {
            success: false,
            error: "Mass customer purge requires Super Admin privileges and explicit confirmation (confirm: 'CONFIRM_PURGE_ALL_CUSTOMERS').",
          },
          { status: 403 }
        );
      }
      const res = await Customer.deleteMany({});
      return NextResponse.json({
        success: true,
        message: `All ${res.deletedCount} customers purged successfully`,
        data: { deletedCount: res.deletedCount },
      });
    }

    if (!customerId) {
      return NextResponse.json(
        { success: false, error: "Customer ID is required" },
        { status: 400 }
      );
    }

    const cleanId = String(customerId).trim();
    const deleted = await Customer.findOneAndDelete({
      $or: [
        { customerId: cleanId },
        { customerId: new RegExp(`^${escapeRegex(cleanId)}$`, "i") },
        ...(cleanId.match(/^[0-9a-fA-F]{24}$/) ? [{ _id: cleanId }] : []),
      ],
    });

    if (!deleted) {
      return NextResponse.json(
        { success: false, error: "Customer not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: `Customer ${deleted.name || deleted.customerId} deleted successfully`,
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: (error as Error).message },
      { status: 500 }
    );
  }
}
