import mongoose, { Schema } from "mongoose";

export const RETURN_RECORD_TYPES = ["RETURN", "REFUND", "EXCHANGE", "RESALE"] as const;
export type ReturnRecordType = (typeof RETURN_RECORD_TYPES)[number];

export const RETURN_RECORD_STATUSES = [
  "PENDING_APPROVAL",
  "PICKUP_SCHEDULED",
  "APPROVED_PICKUP_SCHEDULED",
  "REFUND_COMPLETED",
  "EXCHANGE_COMPLETED",
  "RESALE_LISTED",
  "REJECTED",
  "DELETED",
] as const;

const returnRecordSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    type: {
      type: String,
      enum: RETURN_RECORD_TYPES,
      default: "RETURN",
      index: true,
    },
    orderId: { type: String, required: true, index: true },
    customer: { type: String, required: true },
    product: { type: String, required: true },
    reason: { type: String, default: "" },
    amount: { type: Number, default: 0, min: 0 },
    status: {
      type: String,
      enum: RETURN_RECORD_STATUSES,
      default: "PENDING_APPROVAL",
      index: true,
    },
    previousStatus: { type: String, default: "" },
    date: { type: String, default: "" },
    notes: { type: String, default: "" },

    // Soft-delete / archive fields (never hard-deleted for ledger & audit integrity)
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null, index: true },
    archivedAt: { type: Date, default: null },
    deletedBy: { type: String, default: null },

    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
  },
  { suppressReservedKeysWarning: true }
);

returnRecordSchema.index({ isDeleted: 1, deletedAt: 1, createdAt: -1 });

returnRecordSchema.pre("save", function () {
  if (this.isDeleted && !this.deletedAt) {
    const now = new Date();
    this.deletedAt = now;
    if (!this.archivedAt) this.archivedAt = now;
  }
  this.updatedAt = new Date();
});

const ReturnRecord =
  mongoose.models.ReturnRecord || mongoose.model("ReturnRecord", returnRecordSchema);

export default ReturnRecord;
