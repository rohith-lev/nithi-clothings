import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import Category from "@/lib/models/Category";
import Product from "@/lib/models/Product";
import { requireAdmin, escapeRegex } from "@/lib/auth";

const CATEGORY_FALLBACK_IMAGES: Record<string, string> = {
  "90s": "https://images.unsplash.com/photo-1572804013309-59a88b7e92f1?w=600&h=700&fit=crop&auto=format",
  "90s-dress": "https://images.unsplash.com/photo-1572804013309-59a88b7e92f1?w=600&h=700&fit=crop&auto=format",
  "90s dress": "https://images.unsplash.com/photo-1572804013309-59a88b7e92f1?w=600&h=700&fit=crop&auto=format",
  nighty: "https://images.unsplash.com/photo-1610030469983-98e550d6193c?w=600&h=700&fit=crop&auto=format",
  nighties: "https://images.unsplash.com/photo-1610030469983-98e550d6193c?w=600&h=700&fit=crop&auto=format",
  "night-dress": "https://images.unsplash.com/photo-1617019114583-affb34d1b3cd?w=600&h=700&fit=crop&auto=format",
  "night dress": "https://images.unsplash.com/photo-1617019114583-affb34d1b3cd?w=600&h=700&fit=crop&auto=format",
  unstitched: "https://images.unsplash.com/photo-1610030469983-98e550d6193c?w=600&h=700&fit=crop&auto=format",
  "unstitched-salwar": "https://images.unsplash.com/photo-1610030469983-98e550d6193c?w=600&h=700&fit=crop&auto=format",
  "unstitched salwar material": "https://images.unsplash.com/photo-1610030469983-98e550d6193c?w=600&h=700&fit=crop&auto=format",
  chudis: "https://images.unsplash.com/photo-1610030469983-98e550d6193c?w=600&h=700&fit=crop&auto=format",
  "cord-set": "https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?w=600&h=700&fit=crop&auto=format",
  "cord set": "https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?w=600&h=700&fit=crop&auto=format",
  "coord-set": "https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?w=600&h=700&fit=crop&auto=format",
  "coord sets": "https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?w=600&h=700&fit=crop&auto=format",
  kurtis: "https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?w=600&h=700&fit=crop&auto=format",
  "kurtis(tops)": "https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?w=600&h=700&fit=crop&auto=format",
  "kurtis & tops": "https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?w=600&h=700&fit=crop&auto=format",
  "salwar-set": "https://images.unsplash.com/photo-1610030469983-98e550d6193c?w=600&h=700&fit=crop&auto=format",
  "salwar set": "https://images.unsplash.com/photo-1610030469983-98e550d6193c?w=600&h=700&fit=crop&auto=format",
  "salwar sets": "https://images.unsplash.com/photo-1610030469983-98e550d6193c?w=600&h=700&fit=crop&auto=format",
  maxi: "https://images.unsplash.com/photo-1572804013309-59a88b7e92f1?w=600&h=700&fit=crop&auto=format",
  "maxi gowns": "https://images.unsplash.com/photo-1572804013309-59a88b7e92f1?w=600&h=700&fit=crop&auto=format",
  default: "https://images.unsplash.com/photo-1610030469983-98e550d6193c?w=600&h=700&fit=crop&auto=format",
};

function resolveCategoryImage(name?: string, slug?: string, existingImg?: string): string {
  if (existingImg && typeof existingImg === "string" && existingImg.trim().length > 0 && !existingImg.includes("[object")) {
    return existingImg.trim();
  }
  const slugKey = (slug || "").toLowerCase().trim();
  const nameKey = (name || "").toLowerCase().trim();
  return CATEGORY_FALLBACK_IMAGES[slugKey] || CATEGORY_FALLBACK_IMAGES[nameKey] || CATEGORY_FALLBACK_IMAGES.default;
}

// Single source of truth: fetch synchronized categories directly from database
async function getSynchronizedCategories(activeOnly = false) {
  await connectToDatabase();

  let dbCategories = await Category.find().sort({ priority: 1, createdAt: 1 }).lean();

  // Filter out any blank, empty, or whitespace-only categories
  dbCategories = (dbCategories || []).filter(
    (cat: any) => cat && typeof cat.name === "string" && cat.name.trim().length > 0
  );

  // Ensure "Nighty" category is guaranteed to be present and available
  const hasNighty = dbCategories.some(
    (cat: any) =>
      (cat.name || "").toLowerCase().trim() === "nighty" ||
      (cat.slug || "").toLowerCase().trim() === "nighty" ||
      (cat.id || "").toLowerCase().trim() === "cat-nighty"
  );

  if (!hasNighty) {
    dbCategories.unshift({
      id: "cat-nighty",
      name: "Nighty",
      slug: "nighty",
      image: "/uploads/catalog/elite-xl-zip-model-nighty-collections.jpg",
      description: "Premium pure cotton nighties in Zip, Piping, Titanic and Maternity Feeding models.",
      subcategories: [
        { id: "sub-zip-nighty", name: "Zip nighty", parentGroup: "Normal Nighty (55 inches)" },
        { id: "sub-zipless-nighty", name: "Zipless nighty", parentGroup: "Normal Nighty (55 inches)" },
        { id: "sub-piping-nighty", name: "Piping nighty", parentGroup: "Normal Nighty (55 inches)" },
        { id: "sub-titanic-nighty", name: "Titanic model nighty", parentGroup: "Normal Nighty (55 inches)" },
        { id: "sub-collar-nighty", name: "Collar model nighty", parentGroup: "Normal Nighty (55 inches)" },
        { id: "sub-elastic-nighty", name: "Elastic model nighty", parentGroup: "Normal Nighty (55 inches)" },
        { id: "sub-feeding-vertical-zip", name: "Double side vertical zip", parentGroup: "Maternity & Feeding wear" },
        { id: "sub-feeding-frock", name: "Feeding frock model", parentGroup: "Frock model (55 inches)" },
        { id: "sub-60inch-zip", name: "60 inch Zip nighty", parentGroup: "60 inch Nighty" },
        { id: "sub-60inch-piping", name: "60 inch Piping nighty", parentGroup: "60 inch Nighty" },
        { id: "sub-3xl-nighty", name: "3XL Nighty collections", parentGroup: "Specialty Nighties" },
      ],
      isCustom: true,
      isActive: true,
      showOnHome: true,
      priority: 1,
    } as any);
  }

  // Aggregate dynamic product types and ensure all categories from active products exist
  const typeMap: Record<string, string[]> = {};
  try {
    const products = await Product.find({ status: "ACTIVE" }, "category subcategory productTypes coverImage images").lean();
    for (const p of products) {
      if (!p.category || typeof p.category !== "string" || !p.category.trim()) continue;
      const catKey = p.category.toLowerCase().trim();
      const pCat = p.category.trim();
      const pCatSlug = pCat.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

      // Ensure category is present in dbCategories
      let existingCat = dbCategories.find(
        (c: any) =>
          (c.name && c.name.toLowerCase().trim() === catKey) ||
          (c.slug && c.slug.toLowerCase().trim() === pCatSlug)
      );

      if (!existingCat) {
        existingCat = {
          id: `cat-${pCatSlug}`,
          name: pCat,
          slug: pCatSlug,
          image: p.coverImage || (p.images && p.images[0]) || "",
          description: "",
          subcategories: [],
          isActive: true,
          showOnHome: true,
          priority: 50,
          isCustom: true,
        };
        dbCategories.push(existingCat);
      } else {
        if (!existingCat.image || existingCat.image.includes("[object")) {
          existingCat.image = p.coverImage || (p.images && p.images[0]) || "";
        }
      }

      // Auto-register subcategory to category
      if (p.subcategory && typeof p.subcategory === "string" && p.subcategory.trim()) {
        let subName = p.subcategory.trim();
        let parentGroup = "";
        if (subName.includes(" - ")) {
          const parts = subName.split(" - ");
          parentGroup = parts[0].trim();
          subName = parts.slice(1).join(" - ").trim();
        }
        if (!Array.isArray(existingCat.subcategories)) existingCat.subcategories = [];
        const hasSub = existingCat.subcategories.some(
          (s: any) => (typeof s === "string" ? s : s?.name || "").toLowerCase().trim() === subName.toLowerCase()
        );
        if (!hasSub) {
          existingCat.subcategories.push({
            id: `sub-${subName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
            name: subName,
            parentGroup,
          });
        }
      }

      // Aggregate dynamic product types
      if (Array.isArray(p.productTypes)) {
        if (!typeMap[catKey]) typeMap[catKey] = [];
        for (const pt of p.productTypes) {
          if (pt && pt.name && pt.active !== false && !typeMap[catKey].includes(pt.name.trim())) {
            typeMap[catKey].push(pt.name.trim());
          }
        }
      }
    }
  } catch (err) {
    console.warn("Could not aggregate product categories/types:", err);
  }

  // Format DB categories directly without re-inserting deleted/stale records
  const formatted = (dbCategories || []).map((cat: any) => {
    const catNameKey = (cat.name || "").toLowerCase().trim();
    const catSlugKey = (cat.slug || "").toLowerCase().trim();
    const dynamicTypes = Array.from(new Set([
      ...(Array.isArray(cat.defaultProductTypes) ? cat.defaultProductTypes : []),
      ...(typeMap[catNameKey] || []),
      ...(typeMap[catSlugKey] || []),
    ]));

    return {
      id: cat.id || String(cat._id),
      name: cat.name,
      slug: cat.slug || cat.id,
      image: resolveCategoryImage(cat.name, cat.slug, cat.image),
      description: cat.description || "",
      isActive: cat.isActive !== false,
      showOnHome: cat.showOnHome !== false,
      showInNav: cat.showInNav !== false,
      priority: typeof cat.priority === "number" ? cat.priority : 0,
      defaultFabric: cat.defaultFabric || "",
      defaultCare: cat.defaultCare || "",
      defaultSizes: Array.isArray(cat.defaultSizes) ? cat.defaultSizes : [],
      defaultProductTypes: Array.isArray(cat.defaultProductTypes) ? cat.defaultProductTypes : [],
      filterAttributes: Array.isArray(cat.filterAttributes) ? cat.filterAttributes : [],
      taxRate: typeof cat.taxRate === "number" ? cat.taxRate : 5,
      subtitle: cat.subtitle || "",
      badge: cat.badge || "",
      ringHighlight: Boolean(cat.ringHighlight),
      codEligible: cat.codEligible !== false,
      subcategories: Array.isArray(cat.subcategories) ? cat.subcategories : [],
      productTypes: dynamicTypes,
    };
  });

  if (activeOnly) {
    return formatted.filter((c) => c.isActive !== false);
  }

  return formatted;
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const activeOnly = searchParams.get("activeOnly") === "true";
    const categories = await getSynchronizedCategories(activeOnly);
    return NextResponse.json({ success: true, data: categories });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: "Failed to fetch categories: " + (error as Error).message },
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
    const {
      id,
      name,
      slug,
      image,
      description,
      subcategories,
      isCustom,
      isActive,
      showOnHome,
      showInNav,
      priority,
      defaultFabric,
      defaultCare,
      defaultSizes,
      defaultProductTypes,
      filterAttributes,
      taxRate,
      subtitle,
      badge,
      ringHighlight,
      codEligible,
    } = body;

    if (!name || typeof name !== "string" || !name.trim()) {
      return NextResponse.json(
        { success: false, error: "Category name is required" },
        { status: 400 }
      );
    }

    const cleanName = name.trim().slice(0, 100).replace(/[<>]/g, "");
    const cleanDesc = typeof description === "string" ? description.slice(0, 500).replace(/[<>]/g, "") : "";

    const catId =
      (typeof id === "string" && id.trim())
        ? id.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "")
        : `cat-${cleanName
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/(^-|-$)/g, "")}`;

    const catSlug =
      (typeof slug === "string" && slug.trim())
        ? slug.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "")
        : cleanName
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/(^-|-$)/g, "");

    const safeSubcategories = Array.isArray(subcategories)
      ? subcategories
          .map((sub: any) => {
            const rawName = typeof sub === "string" ? sub : sub?.name || "";
            const cleanSubName = rawName.trim().slice(0, 100).replace(/[<>]/g, "");
            const subId =
              typeof sub === "object" && sub?.id
                ? String(sub.id).replace(/[^a-z0-9_-]/g, "")
                : `sub-${cleanSubName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
            return {
              id: subId,
              name: cleanSubName,
              parentGroup:
                typeof sub === "object" && typeof sub.parentGroup === "string"
                  ? sub.parentGroup.slice(0, 100)
                  : "",
              image:
                typeof sub === "object" && typeof sub.image === "string"
                  ? sub.image.slice(0, 500)
                  : "",
            };
          })
          .filter((s: any) => Boolean(s.name))
      : [];

    const query: any[] = [{ id: catId }, { slug: catSlug }];
    if (typeof id === "string" && mongoose.Types.ObjectId.isValid(id)) {
      query.push({ _id: id });
    }

    const updated = await Category.findOneAndUpdate(
      { $or: query },
      {
        $set: {
          id: catId,
          name: cleanName,
          slug: catSlug,
          image:
            typeof image === "string" && image.trim()
              ? image.trim()
              : resolveCategoryImage(cleanName, catSlug),
          description: cleanDesc,
          subcategories: safeSubcategories,
          isCustom: isCustom !== undefined ? Boolean(isCustom) : true,
          isActive: isActive !== undefined ? Boolean(isActive) : true,
          showOnHome: showOnHome !== undefined ? Boolean(showOnHome) : true,
          showInNav: showInNav !== undefined ? Boolean(showInNav) : true,
          priority: typeof priority === "number" ? priority : parseInt(String(priority)) || 0,
          defaultFabric: typeof defaultFabric === "string" ? defaultFabric.trim().slice(0, 120).replace(/[<>]/g, "") : "",
          defaultCare: typeof defaultCare === "string" ? defaultCare.trim().slice(0, 300).replace(/[<>]/g, "") : "",
          defaultSizes: Array.isArray(defaultSizes)
            ? defaultSizes.map((s: any) => String(s).trim().slice(0, 30)).filter(Boolean)
            : [],
          defaultProductTypes: Array.isArray(defaultProductTypes)
            ? defaultProductTypes.map((t: any) => String(t).trim().slice(0, 60)).filter(Boolean)
            : [],
          filterAttributes: Array.isArray(filterAttributes)
            ? filterAttributes.map((f: any) => String(f).trim().slice(0, 60)).filter(Boolean)
            : [],
          taxRate: typeof taxRate === "number" ? Math.max(0, Math.min(28, taxRate)) : 5,
          subtitle: typeof subtitle === "string" ? subtitle.trim().slice(0, 80).replace(/[<>]/g, "") : "",
          badge: typeof badge === "string" ? badge.trim().slice(0, 20).replace(/[<>]/g, "") : "",
          ringHighlight: Boolean(ringHighlight),
          codEligible: codEligible !== undefined ? Boolean(codEligible) : true,
          updatedAt: new Date(),
        },
      },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
    );

    return NextResponse.json({
      success: true,
      data: updated,
      message: "Category saved successfully",
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: "Failed to save category: " + (error as Error).message },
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
    const queryId = searchParams.get("id");
    const body = await request.json().catch(() => ({}));
    const id = (queryId || body.id || "").trim();

    const isAll = searchParams.get("all") === "true" || id === "all";
    if (isAll) {
      const res = await Category.deleteMany({});
      return NextResponse.json({
        success: true,
        message: `All ${res.deletedCount} categories deleted successfully`,
        data: { deletedCount: res.deletedCount },
      });
    }

    if (!id) {
      return NextResponse.json(
        { success: false, error: "Category ID is required" },
        { status: 400 }
      );
    }

    const safeId = escapeRegex(id);
    const orClauses: any[] = [
      { id: safeId },
      { slug: safeId },
      { id: new RegExp(`^${safeId}$`, "i") },
      { slug: new RegExp(`^${safeId}$`, "i") },
      { name: new RegExp(`^${safeId}$`, "i") },
    ];

    if (mongoose.Types.ObjectId.isValid(id)) {
      orClauses.push({ _id: id });
    }

    const deleted = await Category.findOneAndDelete({ $or: orClauses });

    if (!deleted) {
      return NextResponse.json(
        { success: false, error: "Category not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Category deleted successfully",
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: (error as Error).message },
      { status: 500 }
    );
  }
}
