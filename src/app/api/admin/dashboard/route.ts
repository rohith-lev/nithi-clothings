import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import Product from "@/lib/models/Product";
import Order from "@/lib/models/Order";
import { requireAdmin } from "@/lib/auth";

export async function GET(request: NextRequest) {
  const { errorResponse } = requireAdmin(request);
  if (errorResponse) return errorResponse;

  try {
    await connectToDatabase();

    const products = await Product.find({}).lean();
    const orders = await Order.find({}).lean();

    const totalProducts = products.length;
    const totalStock = products.reduce((acc: number, p: any) => acc + (p.stock || 0), 0);
    const outOfStockCount = products.filter((p: any) => (p.stock || 0) <= 0).length;
    const lowStockCount = products.filter((p: any) => (p.stock || 0) > 0 && (p.stock || 0) <= 10).length;

    const todayStr = new Date().toISOString().slice(0, 10);

    const todayOrders = orders.filter((o: any) => {
      if (!o.createdAt) return false;
      const dateStr = o.createdAt instanceof Date ? o.createdAt.toISOString() : String(o.createdAt);
      return dateStr.startsWith(todayStr);
    });
    const pendingOrders = orders.filter(
      (o: any) => (o.orderStatus || o.status) === "Pending" || (o.orderStatus || o.status) === "Processing"
    );

    const todaySales = todayOrders.reduce((sum: number, o: any) => sum + (o.total || 0), 0);
    const codOrders = orders.filter((o: any) => o.paymentMethod === "COD");
    const onlineOrders = orders.filter((o: any) => o.paymentMethod === "Online" || o.paymentMethod === "UPI");

    const lowStockItems = products
      .filter((p: any) => (p.stock || 0) <= 10)
      .slice(0, 8)
      .map((p: any) => ({
        id: p.id || (p._id ? String(p._id) : p.sku || ""),
        name: p.name,
        sku: p.sku || p.code,
        category: p.category,
        stock: p.stock || 0,
        soldQuantity: p.soldQuantity || 0,
        sizeOptions: Array.isArray(p.sizeOptions) ? p.sizeOptions : [],
        threshold: 10,
        image: p.coverImage || (p.images && p.images[0]) || "",
      }));

    // Location Breakdown by State / Region
    const locationMap: Record<string, { location: string; count: number; totalAmount: number }> = {};
    for (const o of orders) {
      const state = String((o as any).shippingState || "Tamil Nadu").trim() || "Tamil Nadu";
      if (!locationMap[state]) {
        locationMap[state] = { location: state, count: 0, totalAmount: 0 };
      }
      locationMap[state].count += 1;
      locationMap[state].totalAmount += Number((o as any).total || 0);
    }
    const locationBreakdown = Object.values(locationMap)
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    const topSelling = products
      .filter((p: any) => p.isBestSeller || (p.reviews && p.reviews > 50))
      .slice(0, 5)
      .map((p: any) => ({
        ...p,
        id: p.id || (p._id ? String(p._id) : p.sku || ""),
      }));

    const recentOrders = orders
      .sort((a: any, b: any) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())
      .slice(0, 6)
      .map((o: any, idx: number) => ({
        ...o,
        id: o.orderId || o.id || (o._id ? String(o._id) : `ord-${idx}-${Date.now()}`),
        customerName: o.customerName || (o.customer?.name ?? "Customer"),
        shippingState: o.shippingState || "Tamil Nadu",
        items: Array.isArray(o.items) ? o.items : [],
        total: o.total || o.subtotal || 0,
        paymentMethod: o.paymentMethod || "COD",
        status: o.orderStatus || o.status || "Pending",
      }));

    return NextResponse.json({
      success: true,
      data: {
        totalProducts,
        totalStock,
        lowStockCount,
        outOfStockCount,
        todayOrdersCount: todayOrders.length,
        pendingOrdersCount: pendingOrders.length,
        todaySales,
        codOrdersCount: codOrders.length,
        onlineOrdersCount: onlineOrders.length,
        lowStockItems,
        recentOrders,
        topSelling,
        locationBreakdown,
      },
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: "Failed to fetch dashboard metrics: " + (error as Error).message },
      { status: 500 }
    );
  }
}
