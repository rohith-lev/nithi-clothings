import React, { useState, useEffect, useRef } from "react";
import { adminApi } from "../../services/api";
import { PlusIcon, TrashIcon, SparklesIcon } from "../../components/admin/AdminIcons";

interface HeroBannerItem {
  id: string;
  title: string;
  subtitle?: string;
  badgeText?: string;
  imageUrl: string;
  mobileImageUrl?: string;
  placement: "homepage_hero" | "homepage_secondary" | "shop_top";
  linkTarget: string;
  ctaLabel?: string;
  startDate?: string;
  endDate?: string;
  status: "LIVE" | "DRAFT" | "SCHEDULED" | "INACTIVE";
  priority: number;
}

export default function AdminHeroBanners() {
  const [banners, setBanners] = useState<HeroBannerItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<HeroBannerItem | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [form, setForm] = useState<HeroBannerItem>({
    id: "",
    title: "",
    subtitle: "",
    badgeText: "100% Pure Combed Cotton & Everyday Wear",
    imageUrl: "",
    mobileImageUrl: "",
    placement: "homepage_hero",
    linkTarget: "/shop",
    ctaLabel: "Shop All Collections",
    startDate: "",
    endDate: "",
    status: "LIVE",
    priority: 1,
  });

  const loadBanners = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/hero-banners");
      const json = await res.json().catch(() => ({}));
      if (json.success && Array.isArray(json.data)) {
        setBanners(json.data);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBanners();
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const openNew = () => {
    setEditing(null);
    setForm({
      id: "",
      title: "",
      subtitle: "",
      badgeText: "100% Pure Combed Cotton & Everyday Wear",
      imageUrl: "https://images.unsplash.com/photo-1610030469983-98e550d6193c?w=1600&h=500&fit=crop&auto=format",
      mobileImageUrl: "",
      placement: "homepage_hero",
      linkTarget: "/shop",
      ctaLabel: "Shop All Collections",
      startDate: "",
      endDate: "",
      status: "LIVE",
      priority: banners.length + 1,
    });
    setModalOpen(true);
  };

  const openEdit = (b: HeroBannerItem) => {
    setEditing(b);
    setForm({ ...b });
    setModalOpen(true);
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const res = await adminApi.uploadSingleImage(file);
      if (res.success && res.url) {
        setForm((prev) => ({ ...prev, imageUrl: res.url! }));
        showToast("Banner image uploaded!");
      } else {
        alert(res.error || "Upload failed");
      }
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || !form.imageUrl.trim()) {
      alert("Title and Banner Image URL are required.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/hero-banners", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        alert(json.error || "Failed to save banner");
      } else {
        setModalOpen(false);
        showToast("Hero banner saved!");
        await loadBanners();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this hero banner?")) return;
    const res = await fetch(`/api/hero-banners?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    const json = await res.json().catch(() => ({}));
    if (json.success) {
      showToast("Banner deleted.");
      await loadBanners();
    }
  };

  return (
    <div className="space-y-6 font-body">
      {toast && (
        <div className="fixed top-6 right-6 z-50 bg-[#041D16] text-white border border-[#C9A227] px-5 py-3 rounded-2xl shadow-2xl text-xs font-bold">
          ✓ {toast}
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-stone-900 tracking-tight">
            Hero Banner Configuration
          </h1>
          <p className="text-xs text-stone-500 mt-1">
            Manage promotional storefront banners (recommended 1600×500), placement slots, campaign schedules, and live/draft status.
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="px-4 py-2.5 rounded-xl bg-[#064E3B] text-white text-xs font-bold hover:bg-[#0B3D2E] transition inline-flex items-center gap-2 shadow-sm cursor-pointer"
        >
          <PlusIcon size={15} />
          <span>Add Hero Banner</span>
        </button>
      </div>

      {loading ? (
        <div className="p-12 text-center text-xs text-stone-500">Loading banners...</div>
      ) : banners.length === 0 ? (
        <div className="bg-white rounded-3xl border border-stone-200 p-10 text-center space-y-3">
          <SparklesIcon size={24} className="mx-auto text-[#C9A227]" />
          <p className="font-bold text-stone-800 text-sm">No custom hero banners configured yet</p>
          <p className="text-xs text-stone-500 max-w-md mx-auto">
            The storefront currently displays the default Nithi Collections hero. Create a banner to customize the homepage hero, schedule sales, or link directly to a category.
          </p>
          <button
            type="button"
            onClick={openNew}
            className="px-4 py-2 rounded-xl bg-[#064E3B] text-white text-xs font-bold cursor-pointer"
          >
            + Create First Banner
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {banners.map((b) => (
            <div key={b.id} className="bg-white rounded-3xl border border-stone-200 overflow-hidden shadow-xs flex flex-col">
              <div className="relative h-44 bg-stone-100">
                <img src={b.imageUrl} alt={b.title} className="w-full h-full object-cover" />
                <div className="absolute top-3 left-3 flex gap-2">
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                    b.status === "LIVE"
                      ? "bg-emerald-600 text-white border-emerald-500"
                      : b.status === "SCHEDULED"
                      ? "bg-amber-500 text-white border-amber-400"
                      : "bg-stone-700 text-stone-200 border-stone-600"
                  }`}>
                    {b.status}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-black/60 text-white text-[10px] font-semibold">
                    {b.placement}
                  </span>
                </div>
              </div>
              <div className="p-5 space-y-3 flex-1 flex flex-col justify-between">
                <div>
                  <h3 className="font-bold text-base text-stone-900">{b.title}</h3>
                  {b.subtitle && <p className="text-xs text-stone-500 mt-0.5 line-clamp-2">{b.subtitle}</p>}
                  <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-stone-600 font-mono">
                    <span className="bg-stone-100 px-2 py-0.5 rounded">Target: {b.linkTarget}</span>
                    {(b.startDate || b.endDate) && (
                      <span className="bg-amber-50 text-amber-800 px-2 py-0.5 rounded">
                        {b.startDate ? b.startDate.slice(0, 10) : "Now"} → {b.endDate ? b.endDate.slice(0, 10) : "Ongoing"}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-3 border-t border-stone-100">
                  <button
                    type="button"
                    onClick={() => openEdit(b)}
                    className="px-3 py-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-xs font-bold text-stone-800 cursor-pointer"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(b.id)}
                    className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                    title="Delete banner"
                  >
                    <TrashIcon size={14} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 shadow-2xl border border-stone-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <h2 className="font-display text-lg font-bold text-stone-900">
                {editing ? "Edit Hero Banner" : "Create Hero Banner"}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} className="text-stone-400 hover:text-stone-700 font-bold cursor-pointer">
                ✕
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold uppercase text-stone-700 mb-1">Banner Title *</label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g. Everyday Comfort Crafted In Pure Cotton"
                  className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm font-semibold"
                />
              </div>

              <div>
                <label className="block font-bold uppercase text-stone-700 mb-1">Subtitle / Description</label>
                <input
                  type="text"
                  value={form.subtitle || ""}
                  onChange={(e) => setForm({ ...form, subtitle: e.target.value })}
                  placeholder="Promotional subtitle shown below headline"
                  className="w-full rounded-xl border border-stone-200 px-3.5 py-2"
                />
              </div>

              <div className="p-3.5 rounded-2xl bg-stone-50 border border-stone-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold uppercase text-stone-700">Banner Image (Recommended 1600×500) *</span>
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    disabled={uploading}
                    className="px-3 py-1.5 rounded-lg bg-[#064E3B] text-white font-bold cursor-pointer disabled:opacity-50"
                  >
                    {uploading ? "Uploading..." : "Upload Image"}
                  </button>
                  <input ref={fileRef} type="file" accept="image/*" onChange={handleUpload} className="hidden" />
                </div>
                {form.imageUrl && (
                  <img src={form.imageUrl} alt="Preview" className="w-full h-32 object-cover rounded-xl border border-stone-200" />
                )}
                <input
                  type="text"
                  required
                  value={form.imageUrl}
                  onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                  placeholder="https://... or /uploads/..."
                  className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 font-mono"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold uppercase text-stone-700 mb-1">Placement Slot</label>
                  <select
                    value={form.placement}
                    onChange={(e) => setForm({ ...form, placement: e.target.value as any })}
                    className="w-full rounded-xl border border-stone-200 px-3 py-2 bg-white font-semibold"
                  >
                    <option value="homepage_hero">Homepage Hero</option>
                    <option value="homepage_secondary">Homepage Secondary</option>
                    <option value="shop_top">Shop Top Banner</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold uppercase text-stone-700 mb-1">Status</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as any })}
                    className="w-full rounded-xl border border-stone-200 px-3 py-2 bg-white font-semibold"
                  >
                    <option value="LIVE">LIVE</option>
                    <option value="SCHEDULED">SCHEDULED</option>
                    <option value="DRAFT">DRAFT</option>
                    <option value="INACTIVE">INACTIVE</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold uppercase text-stone-700 mb-1">Link Target URL</label>
                  <input
                    type="text"
                    value={form.linkTarget}
                    onChange={(e) => setForm({ ...form, linkTarget: e.target.value })}
                    placeholder="/shop?category=nighty"
                    className="w-full rounded-xl border border-stone-200 px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase text-stone-700 mb-1">Button Label</label>
                  <input
                    type="text"
                    value={form.ctaLabel || ""}
                    onChange={(e) => setForm({ ...form, ctaLabel: e.target.value })}
                    placeholder="Shop All Collections"
                    className="w-full rounded-xl border border-stone-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase text-stone-700 mb-1">Start Schedule</label>
                  <input
                    type="datetime-local"
                    value={form.startDate || ""}
                    onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                    className="w-full rounded-xl border border-stone-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase text-stone-700 mb-1">End Schedule</label>
                  <input
                    type="datetime-local"
                    value={form.endDate || ""}
                    onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                    className="w-full rounded-xl border border-stone-200 px-3 py-2"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-stone-100">
                <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-xl border border-stone-200 font-bold cursor-pointer">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-[#064E3B] text-white font-bold cursor-pointer disabled:opacity-50">
                  {saving ? "Saving..." : "Save Hero Banner"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
