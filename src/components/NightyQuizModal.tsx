import { useState, useMemo, useEffect } from "react";
import { useNavigate } from "react-router";
import type { Product } from "../types/store";
import { resolveProductPricing } from "../lib/pricing";

interface NightyQuizModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: Product[];
}

type UseAnswer = "daily" | "feeding" | "premium" | "";
type FabricAnswer = "cotton" | "soft" | "any" | "";
type SizeAnswer = "S" | "M" | "L" | "XL" | "XXL" | "3XL" | "Free Size" | "";

function productHasSize(p: Product, target: string): boolean {
  if (!target || target === "Free Size") return true;
  const sizes = [
    ...(Array.isArray(p.sizes) ? p.sizes : []),
    ...(Array.isArray(p.sizeOptions) ? p.sizeOptions.map((s) => s.size) : []),
  ].map((s) => String(s || "").toUpperCase().trim());

  const nameUpper = (p.name || "").toUpperCase();
  if (sizes.includes(target.toUpperCase())) return true;
  if (target === "XXL" && (sizes.includes("2XL") || nameUpper.includes("XXL") || nameUpper.includes("2XL"))) return true;
  if (target === "3XL" && (sizes.includes("XXXL") || sizes.includes("4XL") || nameUpper.includes("3XL") || nameUpper.includes("4XL"))) return true;
  return false;
}

export default function NightyQuizModal({ isOpen, onClose, products }: NightyQuizModalProps) {
  const navigate = useNavigate();
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [useChoice, setUseChoice] = useState<UseAnswer>("");
  const [fabricChoice, setFabricChoice] = useState<FabricAnswer>("");
  const [sizeChoice, setSizeChoice] = useState<SizeAnswer>("");

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  const activeProducts = useMemo(
    () => products.filter((p) => p && (p.status === "ACTIVE" || (!p.status && p.stock > 0))),
    [products]
  );

  const { matches, isExact } = useMemo(() => {
    if (step !== 4) return { matches: [] as Product[], isExact: true };

    const scored = activeProducts.map((p) => {
      const hay = `${p.name || ""} ${p.category || ""} ${p.subcategory || ""} ${p.description || ""} ${p.fabric || ""} ${p.material || ""}`.toLowerCase();
      let score = 0;
      let exact = true;

      if (useChoice === "feeding") {
        if (/feeding|maternity|nursing|zip/.test(hay)) score += 5;
        else exact = false;
      } else if (useChoice === "premium") {
        if (/elite|embroid|premium|silk|katan|queen|bridal|salwar|cord/.test(hay)) score += 5;
        else if (resolveProductPricing(p).sellingPrice >= 350) score += 2;
      } else if (useChoice === "daily") {
        if (/daily|budget|cotton|nighty|kurti|comfort/.test(hay)) score += 5;
      }

      if (fabricChoice === "cotton") {
        if (/cotton|mulmul|handloom/.test(hay)) score += 3;
        else exact = false;
      } else if (fabricChoice === "soft") {
        if (/rayon|soft|breathable|cotton|silk/.test(hay)) score += 3;
      }

      if (sizeChoice) {
        if (productHasSize(p, sizeChoice)) score += 4;
        else exact = false;
      }

      return { p, score, exact };
    });

    const exactMatches = scored.filter((s) => s.exact && s.score > 0).sort((a, b) => b.score - a.score);
    if (exactMatches.length > 0) {
      return { matches: exactMatches.slice(0, 6).map((s) => s.p), isExact: true };
    }

    const fallback = scored.sort((a, b) => b.score - a.score).slice(0, 6).map((s) => s.p);
    return { matches: fallback, isExact: false };
  }, [step, activeProducts, useChoice, fabricChoice, sizeChoice]);

  if (!isOpen) return null;

  const reset = () => {
    setStep(1);
    setUseChoice("");
    setFabricChoice("");
    setSizeChoice("");
  };

  const viewAllUrl = () => {
    const params = new URLSearchParams();
    if (useChoice === "feeding") params.set("q", "feeding");
    else if (useChoice === "premium") params.set("q", "elite");
    if (fabricChoice === "cotton") params.set("fabric", "Cotton");
    if (sizeChoice && sizeChoice !== "Free Size") params.set("size", sizeChoice);
    return `/shop${params.toString() ? `?${params.toString()}` : ""}`;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 font-body overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl rounded-3xl border border-[#E8E2D5] bg-[#FAF8F1] p-6 sm:p-8 shadow-2xl text-[#171A18]"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close quiz"
          className="absolute right-4 top-4 h-8 w-8 rounded-full bg-white border border-[#E8E2D5] text-sm font-bold hover:bg-[#064E3B] hover:text-white transition-colors cursor-pointer"
        >
          ✕
        </button>

        <div className="mb-5 pr-8">
          <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#C9A227]">
            3-Step Style Finder
          </span>
          <h2 className="font-collection text-2xl sm:text-3xl font-medium text-[#064E3B] mt-0.5">
            Find My Perfect Nighty
          </h2>
          {step < 4 && (
            <div className="mt-3 flex items-center gap-1.5">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className={`h-1.5 flex-1 rounded-full transition-colors ${
                    n <= step ? "bg-[#064E3B]" : "bg-[#E8E2D5]"
                  }`}
                />
              ))}
            </div>
          )}
        </div>

        {step === 1 && (
          <div className="space-y-3">
            <p className="text-sm font-semibold text-[#171A18]">1. What will you wear it for?</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { id: "daily" as UseAnswer, title: "Daily Wear", desc: "Light, easy everyday comfort" },
                { id: "feeding" as UseAnswer, title: "Feeding & Maternity", desc: "Nursing zip & loose fit" },
                { id: "premium" as UseAnswer, title: "Premium & Lounge", desc: "Elevated prints & finishing" },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setUseChoice(opt.id);
                    setStep(2);
                  }}
                  className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                    useChoice === opt.id
                      ? "border-[#064E3B] bg-[#064E3B] text-white"
                      : "border-[#E8E2D5] bg-white hover:border-[#C9A227]"
                  }`}
                >
                  <span className="block font-bold text-sm">{opt.title}</span>
                  <span className={`block text-xs mt-1 ${useChoice === opt.id ? "text-emerald-100" : "text-[#5C635E]"}`}>
                    {opt.desc}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-3">
            <p className="text-sm font-semibold text-[#171A18]">2. Which fabric feel do you prefer?</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { id: "cotton" as FabricAnswer, title: "Pure Soft Cotton", desc: "Classic breathable cotton" },
                { id: "soft" as FabricAnswer, title: "Light & Drapey", desc: "Rayon or airy soft blends" },
                { id: "any" as FabricAnswer, title: "Show All Fabrics", desc: "No preference" },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setFabricChoice(opt.id);
                    setStep(3);
                  }}
                  className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                    fabricChoice === opt.id
                      ? "border-[#064E3B] bg-[#064E3B] text-white"
                      : "border-[#E8E2D5] bg-white hover:border-[#C9A227]"
                  }`}
                >
                  <span className="block font-bold text-sm">{opt.title}</span>
                  <span className={`block text-xs mt-1 ${fabricChoice === opt.id ? "text-emerald-100" : "text-[#5C635E]"}`}>
                    {opt.desc}
                  </span>
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setStep(1)}
              className="text-xs font-semibold text-[#5C635E] hover:text-[#064E3B] cursor-pointer"
            >
              ← Back
            </button>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-3">
            <p className="text-sm font-semibold text-[#171A18]">3. What is your usual size?</p>
            <div className="flex flex-wrap gap-2">
              {(["S", "M", "L", "XL", "XXL", "3XL", "Free Size"] as SizeAnswer[]).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => {
                    setSizeChoice(sz);
                    setStep(4);
                  }}
                  className={`px-4 py-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                    sizeChoice === sz
                      ? "border-[#064E3B] bg-[#064E3B] text-white"
                      : "border-[#E8E2D5] bg-white hover:border-[#C9A227]"
                  }`}
                >
                  {sz === "XXL" ? "XXL / 2XL" : sz === "3XL" ? "3XL+" : sz}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setStep(2)}
              className="text-xs font-semibold text-[#5C635E] hover:text-[#064E3B] cursor-pointer"
            >
              ← Back
            </button>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <p className="text-[#5C635E]">
                {isExact
                  ? `Showing ${matches.length} live product(s) matching your preferences.`
                  : "No exact match for every selection — showing closest available items from our catalogue."}
              </p>
              <button
                type="button"
                onClick={reset}
                className="font-bold text-[#064E3B] underline cursor-pointer"
              >
                Retake Quiz
              </button>
            </div>

            {matches.length === 0 ? (
              <div className="rounded-2xl border border-[#E8E2D5] bg-white p-6 text-center text-xs text-[#5C635E]">
                No products are currently available. Please check back shortly.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-[50vh] overflow-y-auto pr-1">
                {matches.map((p) => {
                  const pr = resolveProductPricing(p);
                  const img = p.coverImage || p.images?.[0] || "https://images.unsplash.com/photo-1610030469983-98e550d6193c?w=400&fit=crop";
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        onClose();
                        navigate(`/product/${p.id}`);
                      }}
                      className="text-left rounded-2xl border border-[#E8E2D5] bg-white overflow-hidden hover:border-[#064E3B] transition-all cursor-pointer flex flex-col"
                    >
                      <div className="aspect-[3/4] bg-[#F3EFE3] overflow-hidden">
                        <img src={img} alt={p.name} className="w-full h-full object-cover object-top" />
                      </div>
                      <div className="p-2.5 flex-1 flex flex-col justify-between gap-1">
                        <p className="text-xs font-semibold text-[#171A18] line-clamp-2">{p.name}</p>
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-xs font-bold text-[#064E3B]">
                            ₹{pr.sellingPrice.toLocaleString("en-IN")}
                          </span>
                          {pr.hasDiscount && (
                            <span className="text-[10px] text-slate-400 line-through">
                              ₹{pr.mrp.toLocaleString("en-IN")}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-[#E8E2D5]">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-[#E8E2D5] bg-white text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  navigate(viewAllUrl());
                }}
                className="px-5 py-2 rounded-xl bg-[#064E3B] text-white text-xs font-bold hover:bg-[#0B3D2E] cursor-pointer"
              >
                View All Matches →
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
