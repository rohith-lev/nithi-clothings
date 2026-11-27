import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import Booking from "@/lib/models/Booking";
import { requireAdmin, checkRateLimit, getClientIp, escapeRegex } from "@/lib/auth";

export async function GET(request: NextRequest) {
  const { errorResponse } = requireAdmin(request);
  if (errorResponse) return errorResponse;

  try {
    await connectToDatabase();
    const bookings = await Booking.find().sort({ createdAt: -1 }).limit(200).lean();
    return NextResponse.json({ success: true, data: bookings });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: (error as Error).message },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const rateLimit = checkRateLimit(`booking:${ip}`, 10, 5 * 60 * 1000);
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { success: false, error: "Too many booking requests. Please wait a few minutes." },
      { status: 429 }
    );
  }

  try {
    await connectToDatabase();
    const body = await request.json().catch(() => ({}));
    const cleanStr = (v: unknown, max = 200) =>
      typeof v === "string" ? v.replace(/[<>]/g, "").trim().slice(0, max) : "";

    const customerName = cleanStr(body.customerName, 100);
    const customerPhone = cleanStr(body.customerPhone, 30);
    const customerEmail = cleanStr(body.customerEmail, 120).toLowerCase();
    const serviceOrProduct = cleanStr(body.serviceOrProduct, 150);
    const date = cleanStr(body.date, 30) || new Date().toISOString().slice(0, 10);
    const time = cleanStr(body.time, 30);
    const notes = cleanStr(body.notes, 1000);
    const quantity = Math.max(1, Math.min(100, parseInt(String(body.quantity || 1), 10) || 1));

    if (!customerName || !customerPhone || !serviceOrProduct) {
      return NextResponse.json(
        { success: false, error: "Name, phone, and service/subject are required." },
        { status: 400 }
      );
    }

    const bookingId = `BK-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 100)}`;
    const newBooking = new Booking({
      bookingId,
      customerName,
      customerPhone,
      customerEmail,
      serviceOrProduct,
      date,
      time,
      quantity,
      notes,
      paymentStatus: "Pending",
      bookingStatus: "Pending",
    });
    await newBooking.save();
    return NextResponse.json({ success: true, data: newBooking });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: (error as Error).message },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const { errorResponse } = requireAdmin(request);
  if (errorResponse) return errorResponse;

  try {
    await connectToDatabase();
    const { searchParams } = new URL(request.url);
    const body = await request.json().catch(() => ({}));

    const all = searchParams.get("all") === "true" || body.all === true;
    const bookingId = searchParams.get("bookingId") || searchParams.get("id") || body.bookingId || body.id;

    if (all || bookingId === "all") {
      const res = await Booking.deleteMany({});
      return NextResponse.json({
        success: true,
        message: `All ${res.deletedCount} bookings purged successfully`,
        data: { deletedCount: res.deletedCount },
      });
    }

    if (!bookingId) {
      return NextResponse.json(
        { success: false, error: "Booking ID is required" },
        { status: 400 }
      );
    }

    const cleanId = String(bookingId).trim();
    const safeId = escapeRegex(cleanId);
    const deleted = await Booking.findOneAndDelete({
      $or: [
        { bookingId: cleanId },
        { bookingId: new RegExp(`^${safeId}$`, "i") },
        ...(cleanId.match(/^[0-9a-fA-F]{24}$/) ? [{ _id: cleanId }] : []),
      ],
    });

    if (!deleted) {
      return NextResponse.json(
        { success: false, error: "Booking not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: `Booking #${deleted.bookingId} deleted successfully`,
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: (error as Error).message },
      { status: 500 }
    );
  }
}
