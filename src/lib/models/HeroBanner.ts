import mongoose, { Schema } from "mongoose";

const heroBannerSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true },
    subtitle: { type: String, default: "" },
    badgeText: { type: String, default: "100% Pure Combed Cotton & Everyday Wear" },
    imageUrl: { type: String, required: true },
    mobileImageUrl: { type: String, default: "" },
    placement: {
      type: String,
      enum: ["homepage_hero", "homepage_secondary", "shop_top"],
      default: "homepage_hero",
    },
    linkTarget: { type: String, default: "/shop" },
    ctaLabel: { type: String, default: "Shop All Collections" },
    startDate: { type: String, default: "" },
    endDate: { type: String, default: "" },
    status: {
      type: String,
      enum: ["LIVE", "DRAFT", "SCHEDULED", "INACTIVE"],
      default: "LIVE",
    },
    priority: { type: Number, default: 1 },
  },
  { timestamps: true }
);

const HeroBanner = mongoose.models.HeroBanner || mongoose.model("HeroBanner", heroBannerSchema);
export default HeroBanner;
