import { useState, useEffect, useMemo } from "react";

interface SizeFinderModalProps {
  isOpen: boolean;
  onClose: () => void;
  availableSizes?: string[];
  onApplySize?: (size: string) => void;
}

const SIZE_CHART = [
  { size: "S", bust: '36"', waist: '32"', weight: "42 – 52 kg", height: "4'10\" – 5'4\"" },
  { size: "M", bust: '38"', waist: '34"', weight: "52 – 60 kg", height: "5'0\" – 5'6\"" },
  { size: "L", bust: '40"', waist: '36"', weight: "60 – 68 kg", height: "5'1\" – 5'7\"" },
  { size: "XL", bust: '42"', waist: '38"', weight: "68 – 76 kg", height: "5'2\" – 5'8\"" },
  { size: "XXL", bust: '44"', waist: '40"', weight: "76 – 85 kg", height: "5'2\" – 5'9\"" },
  { size: "3XL", bust: '46"', waist: '42"', weight: "85 – 95 kg", height: "5'2\" – 5'10\"" },
  { size: "4XL", bust: '48"', waist: '44"', weight: "95 – 108 kg", height: "5'2\" – 5'10\"" },
];

function recommendByHeightWeight(heightCm: number, weightKg: number): string {
  if (!heightCm && !weightKg) return "";
  let baseIdx = 1; // M
  if (weightKg > 0) {
    if (weightKg < 52) baseIdx = 0; // S
    else if (weightKg < 60) baseIdx = 1; // M
    else if (weightKg < 68) baseIdx = 2; // L
    else if (weightKg < 76) baseIdx = 3; // XL
    else if (weightKg < 85) baseIdx = 4; // XXL
    else if (weightKg < 95) baseIdx = 5; // 3XL
    else baseIdx = 6; // 4XL
  }
  // Gently bump down if tall & lighter build, or up if shorter & heavier
  if (heightCm >= 170 && weightKg > 0 && weightKg <= 62 && baseIdx > 0) baseIdx -= 1;
  if (heightCm > 0 && heightCm <= 152 && weightKg >= 65 && baseIdx < 6) baseIdx += 1;
  return SIZE_CHART[baseIdx].size;
}

export default function SizeFinderModal({
  isOpen,
  onClose,
  availableSizes = [],
  onApplySize,
}: SizeFinderModalProps) {
  const [mode, setMode] = useState<"measurements" | "usual">("measurements");
  const [heightCm, setHeightCm] = useState<string>("160");
  const [weightKg, setWeightKg] = useState<string>("62");
  const [usualSize, setUsualSize] = useState<string>("L");

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  const recommended = useMemo(() => {
    if (mode === "usual") return usualSize;
    return recommendByHeightWeight(Number(heightCm) || 0, Number(weightKg) || 0);
  }, [mode, heightCm, weightKg, usualSize]);

  const matchingAvailableSize = useMemo(() => {
    if (!recommended || availableSizes.length === 0) return "";
    const recUpper = recommended.toUpperCase();
    return (
      availableSizes.find((s) => {
        const u = s.toUpperCase().trim();
        if (u === recUpper) return true;
        if (recUpper === "XXL" && u === "2XL") return true;
        if (recUpper === "2XL" && u === "XXL") return true;
        if (recUpper === "3XL" && u === "XXXL") return true;
        return false;
      }) || ""
    );
  }, [recommended, availableSizes]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 font-body overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-xl rounded-3xl border border-[#E8E2D5] bg-[#FAF8F1] p-6 sm:p-7 shadow-2xl text-[#171A18] space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close size finder"
          className="absolute right-4 top-4 h-8 w-8 rounded-full bg-white border border-[#E8E2D5] text-sm font-bold hover:bg-[#064E3B] hover:text-white transition-colors cursor-pointer"
        >
          ✕
        </button>

        <div className="pr-8">
          <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#C9A227]">
            Indian Regular Fit Guide
          </span>
          <h2 className="font-collection text-2xl font-medium text-[#064E3B] mt-0.5">
            Size Finder & Chart
          </h2>
        </div>

        <div className="inline-flex rounded-xl bg-white border border-[#E8E2D5] p-1 gap-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setMode("measurements")}
            className={`px-3.5 py-1.5 rounded-lg transition-colors cursor-pointer ${
              mode === "measurements" ? "bg-[#064E3B] text-white" : "text-[#5C635E]"
            }`}
          >
            By Height & Weight
          </button>
          <button
            type="button"
            onClick={() => setMode("usual")}
            className={`px-3.5 py-1.5 rounded-lg transition-colors cursor-pointer ${
              mode === "usual" ? "bg-[#064E3B] text-white" : "text-[#5C635E]"
            }`}
          >
            By Usual Size
          </button>
        </div>

        {mode === "measurements" ? (
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-bold text-[#171A18] mb-1">Height (cm)</label>
              <input
                type="number"
                min={130}
                max={200}
                value={heightCm}
                onChange={(e) => setHeightCm(e.target.value)}
                placeholder="160"
                className="w-full rounded-xl border border-[#E8E2D5] bg-white px-3.5 py-2.5 font-semibold focus:border-[#064E3B] focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-bold text-[#171A18] mb-1">Weight (kg)</label>
              <input
                type="number"
                min={35}
                max={130}
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                placeholder="62"
                className="w-full rounded-xl border border-[#E8E2D5] bg-white px-3.5 py-2.5 font-semibold focus:border-[#064E3B] focus:outline-none"
              />
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {SIZE_CHART.map((row) => (
              <button
                key={row.size}
                type="button"
                onClick={() => setUsualSize(row.size)}
                className={`px-4 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                  usualSize === row.size
                    ? "border-[#064E3B] bg-[#064E3B] text-white"
                    : "border-[#E8E2D5] bg-white hover:border-[#C9A227]"
                }`}
              >
                {row.size === "XXL" ? "XXL / 2XL" : row.size}
              </button>
            ))}
          </div>
        )}

        {recommended && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 block">
                Recommended Size
              </span>
              <p className="text-xl font-bold text-[#064E3B]">
                {recommended === "XXL" ? "XXL / 2XL" : recommended}
              </p>
              <p className="text-[11px] text-emerald-800">
                {availableSizes.length > 0 && !matchingAvailableSize
                  ? "This exact size is not configured on this item — check available sizes on the product page."
                  : "Prefer a relaxed loose fit? Consider sizing up one size."}
              </p>
            </div>
            {onApplySize && matchingAvailableSize && (
              <button
                type="button"
                onClick={() => {
                  onApplySize(matchingAvailableSize);
                  onClose();
                }}
                className="px-4 py-2 rounded-xl bg-[#064E3B] text-white text-xs font-bold hover:bg-[#0B3D2E] shrink-0 cursor-pointer"
              >
                Select {matchingAvailableSize}
              </button>
            )}
          </div>
        )}

        {/* Standard Size Chart */}
        <div className="overflow-x-auto rounded-2xl border border-[#E8E2D5] bg-white">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F3EFE3] text-[#064E3B] font-bold uppercase text-[10px]">
              <tr>
                <th className="px-3 py-2.5">Size</th>
                <th className="px-3 py-2.5">Bust</th>
                <th className="px-3 py-2.5">Waist</th>
                <th className="px-3 py-2.5">Weight Guide</th>
                <th className="px-3 py-2.5">Height</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8E2D5]/60">
              {SIZE_CHART.map((row) => {
                const isRec = row.size === recommended;
                return (
                  <tr key={row.size} className={isRec ? "bg-emerald-50 font-bold text-[#064E3B]" : ""}>
                    <td className="px-3 py-2">{row.size === "XXL" ? "XXL / 2XL" : row.size}</td>
                    <td className="px-3 py-2">{row.bust}</td>
                    <td className="px-3 py-2">{row.waist}</td>
                    <td className="px-3 py-2">{row.weight}</td>
                    <td className="px-3 py-2">{row.height}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="text-[10px] text-[#5C635E]">
          Standard Indian regular sizing guide (approximate). Individual product lengths are listed in each product&apos;s description.
        </p>
      </div>
    </div>
  );
}
