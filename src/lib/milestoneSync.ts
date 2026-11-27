import Order from "@/lib/models/Order";
import Customer from "@/lib/models/Customer";

export const MILESTONE_ELIGIBLE_STATUSES = new Set([
  "Processing",
  "Packed",
  "Shipped",
  "Delivered",
]);

function buildCustomerFilter(order: {
  customerId?: string;
  customerPhone?: string;
  customerEmail?: string;
}) {
  const orConditions: Record<string, unknown>[] = [];
  if (order.customerId) {
    orConditions.push({ customerId: order.customerId });
  }
  if (order.customerPhone) {
    const digits = String(order.customerPhone).replace(/[^0-9]/g, "").slice(-10);
    if (digits) {
      orConditions.push({ phone: new RegExp(`${digits}$`) });
    }
  }
  if (order.customerEmail) {
    orConditions.push({ email: String(order.customerEmail).toLowerCase().trim() });
  }
  return orConditions.length > 0 ? { $or: orConditions } : null;
}

/**
 * Idempotently sync an order's total toward the customer's cumulative spend & credit points
 * when the order reaches or progresses through the "Processing" milestone.
 * Uses an atomic flag (`milestoneSpendCounted`) on the Order document to prevent duplicate counting.
 */
export async function syncOrderMilestoneForCustomer(order: any): Promise<void> {
  if (!order || !order._id) return;

  const status = String(order.orderStatus || "");
  const orderTotal = Math.max(0, Number(order.total || 0));
  const pointsDelta = Math.max(0, Math.floor(orderTotal / 100));
  const custFilter = buildCustomerFilter(order);
  if (!custFilter || orderTotal <= 0) return;

  if (MILESTONE_ELIGIBLE_STATUSES.has(status)) {
    // Atomically claim milestoneSpendCounted = true only if not already counted
    const claimed = await Order.findOneAndUpdate(
      { _id: order._id, milestoneSpendCounted: { $ne: true } },
      { $set: { milestoneSpendCounted: true } },
      { returnDocument: "after" }
    );
    if (claimed) {
      await Customer.findOneAndUpdate(custFilter, {
        $inc: {
          totalSpent: orderTotal,
          creditPoints: pointsDelta,
        },
      });
    }
  } else if (status === "Cancelled" || status === "Returned") {
    // Atomically revert milestoneSpendCounted if previously counted
    const reverted = await Order.findOneAndUpdate(
      { _id: order._id, milestoneSpendCounted: true },
      { $set: { milestoneSpendCounted: false } },
      { returnDocument: "after" }
    );
    if (reverted) {
      const cust = await Customer.findOne(custFilter);
      if (cust) {
        cust.totalSpent = Math.max(0, (cust.totalSpent || 0) - orderTotal);
        cust.creditPoints = Math.max(0, (cust.creditPoints || 0) - pointsDelta);
        await cust.save();
      }
    }
  }
}

/**
 * Sync any uncounted Processing+ orders for a customer and return fresh milestone totals.
 */
export async function syncCustomerOrdersMilestones(
  orders: any[],
  customerFilter: Record<string, unknown>
): Promise<{ totalSpent: number; creditPoints: number; spendMilestoneTarget: number } | null> {
  for (const ord of orders) {
    if (
      MILESTONE_ELIGIBLE_STATUSES.has(String(ord.orderStatus || "")) &&
      ord.milestoneSpendCounted !== true
    ) {
      await syncOrderMilestoneForCustomer(ord);
    }
  }

  const cust = await Customer.findOne(customerFilter)
    .select("totalSpent creditPoints spendMilestoneTarget")
    .lean();

  if (!cust) return null;
  return {
    totalSpent: Number((cust as any).totalSpent || 0),
    creditPoints: Number((cust as any).creditPoints || 0),
    spendMilestoneTarget: Number((cust as any).spendMilestoneTarget || 25000),
  };
}
