import { useState, useEffect } from "react";
import { Link } from "react-router";

interface LiveComboOffer {
  id: string;
  name?: string;
  description?: string;
  code?: string;
  discountType?: string;
  discountValue?: number;
  discountPercentage?: number;
  discountAmount?: number;
  status?: string;
}

/**
 * Only renders when at least one REAL active offer exists in `/api/combo-offers`.
 * Never invents discounts or first-order offers.
 */
export default function ComboOfferPopup() {
  const [offers, setOffers] = useState<LiveComboOffer[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const isDismissed = sessionStorage.getItem("nithi_combo_dismissed");
    if (isDismissed) setDismissed(true);

    fetch("/api/combo-offers")
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json?.success && Array.isArray(json.data)) {
          const active = json.data.filter(
            (o: LiveComboOffer) => o && String(o.status || "ACTIVE").toUpperCase() !== "INACTIVE"
          );
          setOffers(active);
        }
      })
      .catch(() => {
        // Silently render nothing when no live offers are available
      });
  }, []);

  // Show exit-intent modal once per session only when real offers exist
  useEffect(() => {
    if (offers.length === 0 || dismissed) return;
    const handleMouseLeave = (e: MouseEvent) => {
      if (e.clientY <= 0 && !sessionStorage.getItem("nithi_combo_exit_shown")) {
        sessionStorage.setItem("nithi_combo_exit_shown", "true");
        setIsOpen(true);
      }
    };
    document.addEventListener("mouseleave", handleMouseLeave);
    return () => document.removeEventListener("mouseleave", handleMouseLeave);
  }, [offers.length, dismissed]);

  // Do NOT render anything when no real offer exists in MongoDB
  if (offers.length === 0) return null;

  const handleDismiss = () => {
    setDismissed(true);
    setIsOpen(false);
    sessionStorage.setItem("nithi_combo_dismissed", "true");
  };

  return (
    <>
      {!isOpen && !dismissed && (
        <div className="fixed bottom-20 lg:bottom-6 left-4 z-40 animate-fade-in font-body">
          <div className="relative flex items-center bg-[#064E3B] text-white rounded-2xl shadow-xl border border-[#C9A227]/60 p-3 pr-8 text-xs">
            <button
              type="button"
              onClick={handleDismiss}
              className="absolute top-1.5 right-2 text-emerald-200 hover:text-white text-xs font-bold p-0.5 cursor-pointer"
              title="Close"
              aria-label="Close offer banner"
            >
              ✕
            </button>
            <button
              type="button"
              onClick={() => setIsOpen(true)}
              className="flex items-center gap-2.5 text-left cursor-pointer"
            >
              <div className="w-8 h-8 rounded-full bg-[#C9A227] text-[#041D16] flex items-center justify-center font-bold text-sm shrink-0">
                🎁
              </div>
              <div>
                <p className="font-bold text-xs text-[#DFC15E]">
                  {offers.length} Active Offer{offers.length === 1 ? "" : "s"}
                </p>
                <p className="text-[11px] text-emerald-100">Tap to view details →</p>
              </div>
            </button>
          </div>
        </div>
      )}

      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-4 font-body"
          onClick={() => setIsOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white rounded-3xl border border-stone-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#064E3B] text-white p-4 sm:p-5 flex items-center justify-between">
              <div>
                <h3 className="font-collection text-base font-medium text-white">Active Store Offers</h3>
                <p className="text-[11px] text-emerald-200">Live offers configured by Nithi Collections</p>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center text-xs font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-3 max-h-[65vh] overflow-y-auto">
              {offers.map((offer) => (
                <div
                  key={offer.id}
                  className="p-3.5 rounded-2xl bg-[#FAF8F1] border border-[#E8E2D5] space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#064E3B]">
                      {offer.name || offer.code || "Store Offer"}
                    </span>
                    {offer.code && (
                      <span className="text-[10px] font-mono bg-[#064E3B] text-[#DFC15E] px-2 py-0.5 rounded-md">
                        {offer.code}
                      </span>
                    )}
                  </div>
                  {offer.description && (
                    <p className="text-xs text-[#5C635E] leading-relaxed">{offer.description}</p>
                  )}
                </div>
              ))}
            </div>

            <div className="p-4 bg-stone-50 border-t border-stone-200 flex gap-2">
              <Link
                to="/shop"
                onClick={() => setIsOpen(false)}
                className="flex-1 py-2.5 rounded-xl bg-[#064E3B] hover:bg-[#0B3D2E] text-white text-xs font-bold uppercase tracking-wider text-center"
              >
                Shop Now
              </Link>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
