import { useState, useEffect, useRef, useMemo } from "react";
import { Link, useNavigate } from "react-router";
import { useStoreProducts, useStoreCategories } from "../services/storefront";
import ProductCard from "../components/ProductCard";
import CircularCategoryBrowser from "../components/CircularCategoryBrowser";
import RecentlyViewedSection from "../components/RecentlyViewedSection";
import NightyQuizModal from "../components/NightyQuizModal";
import SizeFinderModal from "../components/SizeFinderModal";
import SEO from "../components/SEO";
import { resolveProductPricing } from "../lib/pricing";
import { useRecentlyViewed } from "../utils/recentlyViewed";

export default function Home() {
  const navigate = useNavigate();
  const categories = useStoreCategories();
  const [activeHeroBanner, setActiveHeroBanner] = useState<{
    title: string;
    subtitle?: string;
    badgeText?: string;
    imageUrl: string;
    linkTarget: string;
    ctaLabel?: string;
  } | null>(null);

  useEffect(() => {
    fetch("/api/hero-banners?activeOnly=true")
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json?.success && Array.isArray(json.data)) {
          const hero = json.data.find((b: any) => b.placement === "homepage_hero") || json.data[0];
          if (hero) setActiveHeroBanner(hero);
        }
      })
      .catch(() => {});
  }, []);
  const products = useStoreProducts();
  const activeProducts = products.filter((p) => p.status === "ACTIVE" || (!p.status && p.stock > 0));

  const [activeTab, setActiveTab] = useState<"featured" | "bestseller" | "new">("featured");
  const [quizOpen, setQuizOpen] = useState(false);
  const [sizeFinderOpen, setSizeFinderOpen] = useState(false);
  const recentProducts = useRecentlyViewed(products);

  // Real aggregate review stats ONLY from actual product documents (never invent reviews)
  const reviewStats = useMemo(() => {
    const withReviews = activeProducts.filter((p) => Number(p.reviews || 0) > 0);
    const totalReviews = withReviews.reduce((sum, p) => sum + Number(p.reviews || 0), 0);
    const weightedRating =
      totalReviews > 0
        ? withReviews.reduce((sum, p) => sum + Number(p.rating || 0) * Number(p.reviews || 0), 0) /
          totalReviews
        : 0;
    return { totalReviews, weightedRating };
  }, [activeProducts]);

  // Scroll Reveal Intersection Observer
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
          }
        });
      },
      {
        threshold: 0.12,
        rootMargin: "0px 0px -40px 0px",
      }
    );

    const elements = root.querySelectorAll(
      ".reveal-on-scroll, .reveal-on-scroll-scale, .reveal-up, .reveal-down, .reveal-left, .reveal-right, .reveal-scale"
    );
    elements.forEach((el) => observer.observe(el));

    return () => {
      elements.forEach((el) => observer.unobserve(el));
    };
  }, []);

  // Filter categories enabled for Home Page and sort by priority order
  const homeCategories = useMemo(() => {
    return categories
      .filter((cat) => cat && cat.isActive !== false && cat.showOnHome !== false)
      .sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0));
  }, [categories]);

  // Total products belonging to currently enabled Home Page categories
  const homeCategoryProducts = useMemo(() => {
    if (homeCategories.length === 0) return activeProducts;
    const activeNames = homeCategories.map((c) => (c.name || "").toLowerCase().trim());
    const activeSlugs = homeCategories.map((c) => (c.slug || "").toLowerCase().trim());
    const activeIds = homeCategories.map((c) => (c.id || "").toLowerCase().trim());

    return activeProducts.filter((p) => {
      if (!p || !p.category) return false;
      const pCat = p.category.toLowerCase().trim();
      const pCatSlug = pCat.replace(/[^a-z0-9]+/g, "-");
      return (
        activeNames.includes(pCat) ||
        activeSlugs.includes(pCat) ||
        activeIds.includes(pCat) ||
        activeSlugs.includes(pCatSlug)
      );
    });
  }, [activeProducts, homeCategories]);

  // Specific curated product subsets for non-filtered default home view
  const newArrivals = activeProducts.filter((p) => p.newArrival || p.isNew).slice(0, 8);
  const bestsellers = activeProducts.filter((p) => p.isBestSeller).slice(0, 8);
  const trendingProducts = activeProducts
    .filter((p) => resolveProductPricing(p).discountPercent >= 15 || p.isBestSeller || p.rating >= 4.7)
    .slice(0, 8);

  const displayedProducts = (() => {
    if (activeTab === "bestseller") {
      return bestsellers.length > 0 ? bestsellers : activeProducts.slice(0, 8);
    }
    if (activeTab === "new") {
      return newArrivals.length > 0 ? newArrivals : activeProducts.slice(0, 8);
    }
    return activeProducts.slice(0, 8);
  })();

  const whyChooseUs = [
    {
      icon: (
        <svg className="w-5 h-5 text-[#064E3B]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
      ),
      title: "Fabric Quality",
      desc: "Each product lists its exact fabric, length, sleeve style, and wash care inside the description.",
    },
    {
      icon: (
        <svg className="w-5 h-5 text-[#2563EB]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
        </svg>
      ),
      title: "Easy 7-Day Exchange",
      desc: "Unused, unwashed items with tags and original packaging qualify for exchange or return within 7 days of delivery.",
    },
    {
      icon: (
        <svg className="w-5 h-5 text-[#C9A227]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13 10V3L4 14h7v7l9-11h-7z" />
        </svg>
      ),
      title: "Delivery & COD Info",
      desc: "Pan-India dispatch via ST Courier with Cash on Delivery (COD) only.",
    },
    {
      icon: (
        <svg className="w-5 h-5 text-[#064E3B]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
        </svg>
      ),
      title: "Customer Reviews",
      desc:
        reviewStats.totalReviews > 0
          ? `${reviewStats.weightedRating.toFixed(1)} / 5 average from ${reviewStats.totalReviews} verified product review(s).`
          : "No published customer reviews yet. Verified reviews will appear here as shoppers rate their orders.",
    },
  ];

  return (
    <div ref={containerRef} className="bg-slate-50 text-slate-800 font-body relative overflow-x-hidden">
      <SEO
        title="Pure Cotton Nighties, Feeding Nighties & Ethnic Loungewear"
        description="Shop online at Nithi Collections for 100% pure cotton nighties, nursing zip nighties, and daily ethnic wear. Breathable quality fabrics with all-India cash on delivery."
        canonical="/"
      />

      {/* 1. HERO SECTION (Clean Retail Design, Admin-Configurable via /admin/banners) */}
      <section className="relative min-h-[540px] lg:min-h-[640px] flex items-center overflow-hidden bg-[#041D16]">
        <div className="absolute inset-0 z-0">
          <img
            src={activeHeroBanner?.imageUrl || "https://images.unsplash.com/photo-1610030469983-98e550d6193c?w=1600&h=900&fit=crop&auto=format"}
            alt={activeHeroBanner?.title || "Nithi Collections Everyday Pure Cotton Wear"}
            className="w-full h-full object-cover object-center scale-105 transition-transform duration-1000 ease-out"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#041D16]/95 via-[#041D16]/85 to-[#064E3B]/50" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(201,162,39,0.18),transparent_60%)]" />

          {/* Ambient Decorative Glowing Orbs */}
          <div className="pointer-events-none absolute -top-24 -left-24 w-96 h-96 rounded-full bg-emerald-500/10 blur-3xl animate-hero-glow" />
          <div className="pointer-events-none absolute -bottom-24 right-1/4 w-80 h-80 rounded-full bg-[#064E3B]/30 blur-2xl animate-hero-glow [animation-delay:3s]" />
        </div>

        {/* Hero Text & CTA Content */}
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-24 w-full animate-fade-in-up">
          <div className="max-w-2xl text-white space-y-6">
            {/* Top retail badge */}
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/20 backdrop-blur-sm shadow-sm transition-transform duration-500 hover:scale-105">
              <span className="w-1.5 h-1.5 rounded-full bg-[#C9A227] animate-pulse" />
              <span className="font-nav text-[10px] sm:text-[11px] font-medium uppercase tracking-[0.16em] text-amber-200">
                {activeHeroBanner?.badgeText || "100% Pure Combed Cotton & Everyday Wear"}
              </span>
            </div>

            {/* Headline */}
            <h1 className="font-hero text-4xl sm:text-5xl lg:text-6xl xl:text-7xl font-semibold leading-[1.12] text-white tracking-[-0.025em]">
              {activeHeroBanner?.title ? (
                activeHeroBanner.title
              ) : (
                <>
                  Everyday Comfort <br />
                  <span className="font-editorial text-[#DFC15E] italic font-normal">Crafted In Pure Cotton</span>
                </>
              )}
            </h1>

            {/* Supporting Copy */}
            <p className="font-body text-sm sm:text-base text-slate-200 max-w-lg leading-relaxed font-normal">
              {activeHeroBanner?.subtitle ||
                "Shop online for premium pure cotton nighties, nursing zip nighties, cord sets, and daily ethnic wear designed for soft, breathable comfort."}
            </p>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                to={activeHeroBanner?.linkTarget || "/shop"}
                className="inline-flex items-center justify-center px-7 py-3.5 rounded-full bg-[#064E3B] text-white font-button font-semibold text-xs sm:text-[13px] tracking-[0.02em] shadow-lg hover:bg-[#0B3D2E] hover:shadow-xl transition-all duration-300 transform hover:-translate-y-0.5 active:translate-y-0 border border-emerald-600/30"
              >
                <span>{activeHeroBanner?.ctaLabel || "Shop All Collections"}</span>
                <span className="ml-2">→</span>
              </Link>
              <button
                type="button"
                onClick={() => setQuizOpen(true)}
                className="inline-flex items-center justify-center px-6 py-3.5 rounded-full bg-[#C9A227] text-[#041D16] font-button font-bold text-xs sm:text-[13px] tracking-[0.02em] shadow-lg hover:brightness-110 transition-all cursor-pointer"
              >
                <span>Find My Perfect Nighty</span>
              </button>
              <button
                type="button"
                onClick={() => setSizeFinderOpen(true)}
                className="inline-flex items-center justify-center px-6 py-3.5 rounded-full bg-white/10 text-white border border-white/30 font-button font-semibold text-xs sm:text-[13px] tracking-[0.02em] backdrop-blur-sm hover:bg-white hover:text-[#064E3B] transition-all cursor-pointer"
              >
                <span>Size Finder</span>
              </button>
            </div>

            {/* Trust Badges in Hero */}
            <div className="pt-8 border-t border-white/15 grid grid-cols-3 gap-4 max-w-md">
              <div className="transition-transform duration-300 hover:-translate-y-1">
                <span className="font-hero text-2xl lg:text-3xl font-semibold text-[#DFC15E] tracking-tight">100%</span>
                <p className="font-nav text-[10px] text-slate-300 uppercase tracking-[0.14em] mt-1 font-medium">Pure Cotton</p>
              </div>
              <div className="transition-transform duration-300 hover:-translate-y-1">
                <span className="font-hero text-2xl lg:text-3xl font-semibold text-amber-300 tracking-tight">50k+</span>
                <p className="font-nav text-[10px] text-slate-300 uppercase tracking-[0.14em] mt-1 font-medium">Happy Shoppers</p>
              </div>
              <div className="transition-transform duration-300 hover:-translate-y-1">
                <span className="font-hero text-2xl lg:text-3xl font-semibold text-amber-300 tracking-tight">Pan-India</span>
                <p className="font-nav text-[10px] text-slate-300 uppercase tracking-[0.14em] mt-1 font-medium">COD Delivery</p>
              </div>
            </div>
          </div>
        </div>

        {/* Floating Feature Card on Desktop */}
        <div className="hidden lg:block absolute right-12 xl:right-20 top-1/2 -translate-y-1/2 z-20 pointer-events-none animate-hero-float">
          <div className="bg-white/10 backdrop-blur-md border border-white/20 p-5 rounded-2xl shadow-2xl max-w-xs text-white space-y-3">
            <div className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-[#C9A227] animate-pulse" />
              <span className="font-sans text-[10px] font-medium uppercase tracking-[0.22em] text-amber-300">Special Focus</span>
            </div>
            <p className="font-display text-lg font-normal leading-snug">
              Combed Cotton Nighties & Daily Wear
            </p>
            <div className="flex items-center justify-between text-[11px] text-white/80 pt-2 border-t border-white/15 font-sans">
              <span>Standard Retail Quality</span>
              <span className="text-amber-300 font-medium">100% Cotton</span>
            </div>
          </div>
        </div>
      </section>

      {/* 2. DYNAMIC "SELECT CATEGORY" DISCOVERY SHOWCASE (Navigation Only) */}
      <section className="py-4 sm:py-6 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto mb-2 sm:mb-3 reveal-up">
          <div className="flex items-center justify-center gap-2 mb-1">
            <span className="w-8 h-[1px] bg-[#C9A227]" />
            <span className="font-nav text-[10px] sm:text-[11px] uppercase tracking-[0.16em] text-[#C9A227] font-medium">
              Storefront Categories
            </span>
            <span className="w-8 h-[1px] bg-[#C9A227]" />
          </div>
          <h2 className="font-collection text-2xl sm:text-3xl lg:text-4xl font-medium text-[#064E3B] tracking-[-0.015em]">
            Select Category
          </h2>
        </div>

        {/* Category Cards - Only Category Discovery, Click to Navigate to Separate Category Page */}
        <CircularCategoryBrowser
          categories={homeCategories}
          products={homeCategoryProducts}
          showSubcategories={false}
          onSelectCategory={(targetIdentifier) => {
            if (!targetIdentifier) {
              navigate("/shop");
            } else {
              navigate(`/shop?category=${encodeURIComponent(targetIdentifier)}`);
            }
          }}
          title="Collections"
          subtitle="Explore our retail collections designed for daily comfort"
        />
      </section>

      {/* 3. NEW ARRIVALS SECTION */}
      <section className="py-16 bg-white border-y border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-end justify-between gap-4 mb-10">
            <div className="reveal-left">
              <div className="flex items-center gap-2 mb-1.5">
                <span className="w-6 h-[1px] bg-[#C9A227]" />
                <span className="font-nav text-xs uppercase tracking-[0.16em] text-[#C9A227] font-medium">
                  Latest Drops
                </span>
              </div>
              <h2 className="font-collection text-2xl sm:text-3xl lg:text-4xl font-medium text-[#064E3B] tracking-[-0.015em]">
                New Arrivals
              </h2>
            </div>
            <Link
              to="/shop?filter=new"
              className="inline-flex items-center gap-1.5 font-button text-xs font-semibold tracking-[0.04em] text-[#064E3B] hover:text-[#0B3D2E] transition-colors pb-1 border-b border-[#064E3B] reveal-right"
            >
              <span>View All</span>
              <span className="font-sans">→</span>
            </Link>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
            {(newArrivals.length > 0 ? newArrivals : activeProducts.slice(0, 4)).map((product, idx) => (
              <div key={product.id} className={`reveal-up reveal-delay-${(idx % 4) + 1}`}>
                <ProductCard product={product} />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. TRENDING NOW SECTION */}
      <section className="py-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-end justify-between gap-4 mb-10">
          <div className="reveal-left">
            <div className="flex items-center gap-2 mb-1.5">
              <span className="w-6 h-[1px] bg-[#C9A227]" />
              <span className="font-nav text-xs uppercase tracking-[0.16em] text-[#C9A227] font-medium">
                Customer Favorites
              </span>
            </div>
            <h2 className="font-collection text-2xl sm:text-3xl lg:text-4xl font-medium text-[#064E3B] tracking-[-0.015em]">
              Trending Now
            </h2>
          </div>
          <Link
            to="/shop?filter=sale"
            className="inline-flex items-center gap-1.5 font-button text-xs font-semibold tracking-[0.04em] text-[#064E3B] hover:text-[#0B3D2E] transition-colors pb-1 border-b border-[#064E3B] reveal-right"
          >
            <span>Explore Offers</span>
            <span className="font-sans">→</span>
          </Link>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
          {(trendingProducts.length > 0 ? trendingProducts : activeProducts.slice(0, 4)).map((product, idx) => (
            <div key={product.id} className={`reveal-up reveal-delay-${(idx % 4) + 1}`}>
              <ProductCard product={product} />
            </div>
          ))}
        </div>
      </section>

      {/* 5. BESTSELLERS & FEATURED SECTION TABS */}
      <section className="py-16 bg-slate-100/60 border-y border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
            <div className="reveal-left">
              <div className="flex items-center gap-2 mb-1.5">
                <span className="w-6 h-[1px] bg-[#C9A227]" />
                <span className="font-nav text-xs uppercase tracking-[0.16em] text-[#C9A227] font-medium">
                  Popular Picks
                </span>
              </div>
              <h2 className="font-collection text-2xl sm:text-3xl lg:text-4xl font-medium text-[#064E3B] tracking-[-0.015em]">
                Featured Collections
              </h2>
            </div>

            {/* Filter Tabs */}
            <div className="flex items-center gap-2 bg-white p-1.5 rounded-xl border border-slate-200 font-button text-xs font-semibold tracking-[0.02em] shadow-2xs reveal-right">
              <button
                type="button"
                onClick={() => setActiveTab("featured")}
                className={`px-4 py-2 rounded-lg transition-all cursor-pointer ${activeTab === "featured"
                  ? "bg-[#064E3B] text-white shadow-xs"
                  : "text-slate-600 hover:text-[#064E3B]"
                  }`}
              >
                Featured
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("bestseller")}
                className={`px-4 py-2 rounded-lg transition-all cursor-pointer ${activeTab === "bestseller"
                  ? "bg-[#064E3B] text-white shadow-xs"
                  : "text-slate-600 hover:text-[#064E3B]"
                  }`}
              >
                Best Sellers
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("new")}
                className={`px-4 py-2 rounded-lg transition-all cursor-pointer ${activeTab === "new"
                  ? "bg-[#064E3B] text-white shadow-xs"
                  : "text-slate-600 hover:text-[#064E3B]"
                  }`}
              >
                New Arrivals
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
            {displayedProducts.map((product, idx) => (
              <div key={product.id} className={`reveal-up reveal-delay-${(idx % 4) + 1}`}>
                <ProductCard product={product} />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 6. TRUST SECTION (Real data only — no invented reviews) */}
      <section className="py-16 sm:py-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <span className="font-nav text-[11px] uppercase tracking-[0.16em] text-[#C9A227] font-medium block mb-1">
            Why Shop With Us
          </span>
          <h2 className="font-collection text-2xl sm:text-3xl font-medium text-[#064E3B] tracking-[-0.015em]">
            Quality, Transparency & Care
          </h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 sm:gap-8">
          {whyChooseUs.map((pillar, idx) => (
            <div
              key={pillar.title}
              className={`p-6 rounded-2xl bg-white border border-slate-200 shadow-xs hover:border-[#064E3B] hover:shadow-md transition-all duration-300 reveal-up reveal-delay-${idx + 1}`}
            >
              <div className="w-12 h-12 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center mb-4">
                {pillar.icon}
              </div>
              <h3 className="font-hero text-base sm:text-lg font-semibold text-[#064E3B] mb-2 tracking-tight">
                {pillar.title}
              </h3>
              <p className="font-body text-xs sm:text-[13px] text-slate-600 leading-relaxed font-normal">
                {pillar.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Recently Viewed (only rendered when user has viewed items) */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-12">
        <RecentlyViewedSection products={recentProducts} />
      </div>

      {/* Interactive Modals */}
      <NightyQuizModal isOpen={quizOpen} onClose={() => setQuizOpen(false)} products={products} />
      <SizeFinderModal isOpen={sizeFinderOpen} onClose={() => setSizeFinderOpen(false)} />
    </div>
  );
}
