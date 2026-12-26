import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import Booking from "@/lib/models/Booking";
import { requireAdmin, escapeRegex } from "@/lib/auth";

const VALID_BOOKING_STATUSES = new Set(["Confirmed", "Pending", "Completed", "Cancelled"]);

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ bookingId: string }> }
) {
  const { errorResponse } = requireAdmin(request);
  if (errorResponse) return errorResponse;

  try {
    await connectToDatabase();
    const { bookingId } = await params;
    const cleanId = bookingId ? decodeURIComponent(bookingId).trim() : "";
    if (!cleanId) {
      return NextResponse.json(
        { success: false, error: "Booking ID is required." },
        { status: 400 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const bookingStatus = String(body.bookingStatus || body.status || "").trim();

    if (!VALID_BOOKING_STATUSES.has(bookingStatus)) {
      return NextResponse.json(
        {
          success: false,
          error: `Invalid booking status "${bookingStatus}". Allowed: Confirmed, Pending, Completed, Cancelled.`,
        },
        { status: 400 }
      );
    }

    const safeId = escapeRegex(cleanId);
    const updated = await Booking.findOneAndUpdate(
      {
        $or: [
          { bookingId: cleanId },
          { bookingId: new RegExp(`^${safeId}$`, "i") },
          ...(cleanId.match(/^[0-9a-fA-F]{24}$/) ? [{ _id: cleanId }] : []),
        ],
      },
      { $set: { bookingStatus } },
      { returnDocument: "after" }
    ).lean();

    if (!updated) {
      return NextResponse.json(
        { success: false, error: `Booking #${cleanId} not found.` },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: updated,
      message: `Booking #${(updated as any).bookingId || cleanId} updated to ${bookingStatus}.`,
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: (error as Error).message },
      { status: 500 }
    );
  }
}
