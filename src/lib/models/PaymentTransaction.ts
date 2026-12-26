import mongoose, { Schema } from "mongoose";

export const PAYMENT_STATUSES = [
  "SUCCESS",
  "PENDING_DELIVERY",
  "PENDING",
  "FAILED",
  "REFUNDED",
  "DELETED",
] as const;

export type PaymentTransactionStatus = (typeof PAYMENT_STATUSES)[number];

const paymentTransactionSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    orderId: { type: String, required: true, index: true },
    customer: { type: String, required: true },
    method: { type: String, default: "UPI / Online" },
    amount: { type: Number, required: true, default: 0, min: 0 },
    status: {
      type: String,
      enum: PAYMENT_STATUSES,
      default: "SUCCESS",
      index: true,
    },
    previousStatus: { type: String, default: "" },
    reference: { type: String, default: "" },
    date: { type: String, default: "" },
    notes: { type: String, default: "" },

    // Soft-delete / archive fields (never hard-deleted for financial ledger integrity)
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null, index: true },
    archivedAt: { type: Date, default: null },
    deletedBy: { type: String, default: null },

    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
  },
  { suppressReservedKeysWarning: true }
);

paymentTransactionSchema.index({ isDeleted: 1, deletedAt: 1, createdAt: -1 });

paymentTransactionSchema.pre("save", function () {
  if (this.isDeleted && !this.deletedAt) {
    const now = new Date();
    this.deletedAt = now;
    if (!this.archivedAt) this.archivedAt = now;
  }
  this.updatedAt = new Date();
});

const PaymentTransaction =
  mongoose.models.PaymentTransaction ||
  mongoose.model("PaymentTransaction", paymentTransactionSchema);

export default PaymentTransaction;
