import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import Order from "@/lib/models/Order";
import Product from "@/lib/models/Product";
import { requireAdmin, escapeRegex } from "@/lib/auth";
import { sendCustomerTrackingWhatsAppNotification } from "@/services/notificationService";
import { syncOrderMilestoneForCustomer } from "@/lib/milestoneSync";

const VALID_ORDER_STATUSES = new Set([
  "Pending",
  "Confirmed",
  "Processing",
  "Packed",
  "Shipped",
  "Delivered",
  "Cancelled",
  "Returned",
]);

const VALID_PAYMENT_STATUSES = new Set(["Pending", "Paid", "Failed", "Refunded"]);

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ orderId: string }> }
) {
  const { errorResponse } = requireAdmin(request);
  if (errorResponse) return errorResponse;

  try {
    await connectToDatabase();
    const { orderId } = await params;
    const cleanOrderId = (orderId || "").trim();
    const order = await Order.findOne({
      $or: [
        { orderId: cleanOrderId },
        { orderId: new RegExp(`^${escapeRegex(cleanOrderId)}$`, "i") },
        ...(cleanOrderId.match(/^[0-9a-fA-F]{24}$/) ? [{ _id: cleanOrderId }] : []),
      ],
    }).lean();

    if (!order) {
      return NextResponse.json(
        { success: false, error: "Order not found" },
        { status: 404 }
      );
    }

    // Enrich line items with product category / SKU if missing on the order snapshot
    const orderData = order as Record<string, any>;
    const rawItems = Array.isArray(orderData.items) ? orderData.items : [];
    const productIds = rawItems
      .map((it: any) => String(it?.productId || "").trim())
      .filter(Boolean);

    if (productIds.length > 0) {
      const objectIds = productIds.filter((id: string) => /^[0-9a-fA-F]{24}$/.test(id));
      const products = await Product.find({
        $or: [
          { id: { $in: productIds } },
          ...(objectIds.length > 0 ? [{ _id: { $in: objectIds } }] : []),
        ],
      })
        .select("id sku category subcategory")
        .lean();

      const productMap = new Map<string, any>();
      for (const p of products as any[]) {
        if (p.id) productMap.set(String(p.id), p);
        if (p._id) productMap.set(String(p._id), p);
      }

      orderData.items = rawItems.map((it: any) => {
        const prod = productMap.get(String(it?.productId || ""));
        return {
          ...it,
          sku: it.sku || prod?.sku || "",
          category: it.category || prod?.category || "",
        };
      });
    }

    return NextResponse.json({ success: true, data: orderData });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: (error as Error).message },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ orderId: string }> }
) {
  const { errorResponse } = requireAdmin(request);
  if (errorResponse) return errorResponse;

  try {
    await connectToDatabase();
    const { orderId } = await params;
    const cleanOrderId = (orderId || "").trim();
    const body = await request.json().catch(() => ({}));
    const { orderStatus, paymentStatus, notes, courierName, trackingId, stCourierTrackingId, trackingUrl, dispatchDate } = body;

    const updateFields: Record<string, unknown> = {};

    const cleanTracking = typeof (stCourierTrackingId || trackingId) === "string"
      ? (stCourierTrackingId || trackingId).slice(0, 100).replace(/[<>]/g, "").trim()
      : undefined;

    const cleanCourier = typeof courierName === "string"
      ? courierName.slice(0, 100).replace(/[<>]/g, "").trim()
      : cleanTracking !== undefined ? "ST Courier" : undefined;

    if (cleanCourier !== undefined) {
      updateFields.courierName = cleanCourier || "ST Courier";
    }

    const cleanCustomUrl =
      typeof trackingUrl === "string" && /^https?:\/\//i.test(trackingUrl.trim())
        ? trackingUrl.trim().slice(0, 300)
        : "";

    if (cleanTracking !== undefined) {
      updateFields.trackingId = cleanTracking;
      updateFields.stCourierTrackingId = cleanTracking;
      if (cleanCustomUrl) {
        updateFields.trackingUrl = cleanCustomUrl;
      } else if (cleanTracking) {
        const isST = !cleanCourier || cleanCourier.toLowerCase().includes("st");
        updateFields.trackingUrl = isST
          ? `https://stcourier.com/track-consignment?awb=${encodeURIComponent(cleanTracking)}`
          : `https://www.google.com/search?q=${encodeURIComponent(`${cleanCourier} tracking ${cleanTracking}`)}`;
      } else {
        updateFields.trackingUrl = "";
      }
    } else if (cleanCustomUrl) {
      updateFields.trackingUrl = cleanCustomUrl;
    }

    if (dispatchDate !== undefined) {
      updateFields.dispatchDate = typeof dispatchDate === "string" ? dispatchDate.slice(0, 50).trim() : "";
    }

    if (orderStatus !== undefined) {
      if (!VALID_ORDER_STATUSES.has(orderStatus)) {
        return NextResponse.json(
          {
            success: false,
            error: `Invalid order status. Allowed values: ${Array.from(VALID_ORDER_STATUSES).join(", ")}`,
          },
          { status: 400 }
        );
      }
      updateFields.orderStatus = orderStatus;
    }

    if (paymentStatus !== undefined) {
      if (!VALID_PAYMENT_STATUSES.has(paymentStatus)) {
        return NextResponse.json(
          {
            success: false,
            error: `Invalid payment status. Allowed values: ${Array.from(VALID_PAYMENT_STATUSES).join(", ")}`,
          },
          { status: 400 }
        );
      }
      updateFields.paymentStatus = paymentStatus;
    }

    if (notes !== undefined) {
      updateFields.notes = typeof notes === "string" ? notes.slice(0, 500).replace(/[<>]/g, "") : "";
    }

    const updated = await Order.findOneAndUpdate(
      {
        $or: [
          { orderId: cleanOrderId },
          { orderId: new RegExp(`^${escapeRegex(cleanOrderId)}$`, "i") },
          ...(cleanOrderId.match(/^[0-9a-fA-F]{24}$/) ? [{ _id: cleanOrderId }] : []),
        ],
      },
      { $set: updateFields },
      { returnDocument: "after", new: true }
    );

    if (!updated) {
      return NextResponse.json(
        { success: false, error: "Order not found" },
        { status: 404 }
      );
    }

    // Sync Processing+ milestone spend & credit points idempotently
    await syncOrderMilestoneForCustomer(updated).catch((e) =>
      console.error("Milestone spend sync error:", e)
    );

    // Trigger automated customer tracking notification on WhatsApp if tracking ID was entered/updated
    if (updateFields.trackingId && typeof updateFields.trackingId === "string" && updateFields.trackingId.trim()) {
      sendCustomerTrackingWhatsAppNotification(updated).catch((e) =>
        console.error("Customer tracking WhatsApp error:", e)
      );
    }

    return NextResponse.json({
      success: true,
      data: updated,
      message: "Order status updated successfully",
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: (error as Error).message },
      { status: 500 }
    );
  }
}
