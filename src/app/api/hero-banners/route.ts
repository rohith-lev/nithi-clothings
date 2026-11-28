import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import HeroBanner from "@/lib/models/HeroBanner";
import { requireAdmin } from "@/lib/auth";

export async function GET(request: NextRequest) {
  try {
    await connectToDatabase();
    const { searchParams } = new URL(request.url);
    const activeOnly = searchParams.get("activeOnly") === "true";

    const banners = await HeroBanner.find().sort({ priority: 1, createdAt: -1 }).lean();

    if (activeOnly) {
      const now = Date.now();
      const live = banners.filter((b: any) => {
        if (b.status !== "LIVE" && b.status !== "SCHEDULED") return false;
        if (b.startDate && new Date(b.startDate).getTime() > now) return false;
        if (b.endDate && new Date(b.endDate).getTime() < now) return false;
        return true;
      });
      return NextResponse.json({ success: true, data: live });
    }

    return NextResponse.json({ success: true, data: banners });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || "Failed to fetch hero banners" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const { errorResponse } = requireAdmin(request);
  if (errorResponse) return errorResponse;

  try {
    await connectToDatabase();
    const body = await request.json().catch(() => ({}));
    const cleanStr = (v: unknown, max = 300) =>
      typeof v === "string" ? v.replace(/[<>]/g, "").trim().slice(0, max) : "";

    const title = cleanStr(body.title, 150);
    const imageUrl = cleanStr(body.imageUrl, 600);
    if (!title || !imageUrl) {
      return NextResponse.json(
        { success: false, error: "Banner title and image URL are required." },
        { status: 400 }
      );
    }

    const bannerId = cleanStr(body.id, 80) || `banner-${Date.now()}`;
    const validPlacements = new Set(["homepage_hero", "homepage_secondary", "shop_top"]);
    const validStatuses = new Set(["LIVE", "DRAFT", "SCHEDULED", "INACTIVE"]);

    const updated = await HeroBanner.findOneAndUpdate(
      { id: bannerId },
      {
        $set: {
          id: bannerId,
          title,
          subtitle: cleanStr(body.subtitle, 300),
          badgeText: cleanStr(body.badgeText, 120),
          imageUrl,
          mobileImageUrl: cleanStr(body.mobileImageUrl, 600),
          placement: validPlacements.has(body.placement) ? body.placement : "homepage_hero",
          linkTarget: cleanStr(body.linkTarget, 300) || "/shop",
          ctaLabel: cleanStr(body.ctaLabel, 60) || "Shop All Collections",
          startDate: cleanStr(body.startDate, 40),
          endDate: cleanStr(body.endDate, 40),
          status: validStatuses.has(body.status) ? body.status : "LIVE",
          priority: Math.max(1, parseInt(String(body.priority || 1), 10) || 1),
        },
      },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
    );

    return NextResponse.json({ success: true, data: updated, message: "Hero banner saved successfully." });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || "Failed to save hero banner" },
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
    const id = (searchParams.get("id") || "").trim();
    if (!id) {
      return NextResponse.json({ success: false, error: "Banner ID is required" }, { status: 400 });
    }
    const deleted = await HeroBanner.findOneAndDelete({ id });
    if (!deleted) {
      return NextResponse.json({ success: false, error: "Banner not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true, message: "Banner deleted successfully." });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || "Failed to delete banner" },
      { status: 500 }
    );
  }
}
