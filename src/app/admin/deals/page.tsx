'use client';

import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  Flame,
  Plus,
  Trash2,
  Save,
  Search,
  ArrowUp,
  ArrowDown,
  Sparkles,
  CheckCircle2,
  ToggleLeft,
  ToggleRight,
  Package,
  Layers,
  Tag,
  Percent,
  Eye,
  ShoppingCart,
  ExternalLink,
} from 'lucide-react';
import { toast } from 'sonner';
import { createBrowserClient } from '@/lib/supabase/client';
import { formatPrice, formatPriceShort } from '@/lib/utils/formatPrice';
import '@/app/weekly-deals.css';
import type { Product, WeeklyDealItem, WeeklyDealsConfig } from '@/lib/types';

const PRESET_OFFER_LABELS = [
  'Buy 1 get 2 FREE',
  'Buy 1 get 1 FREE',
  '20% OFF',
  '30% OFF',
  'Save LKR 1,500',
  'Special Combo',
  'Deal of the Week',
];

/** Cheapest active variant price — mirrors the storefront pricing basis exactly */
function getCheapestVariantPrice(product: Product): number {
  const active = (product.variants ?? []).filter((v) => v.is_active);
  const pool = active.length > 0 ? active : product.variants ?? [];
  if (pool.length === 0) return 0;
  return Math.min(...pool.map((v) => Number(v.price)));
}

export default function AdminDealsPage() {
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  // Deals Settings State
  const [isEnabled, setIsEnabled] = useState(true);
  const [bannerTitle, setBannerTitle] = useState('DEALS OF THE WEEK');
  const [bannerSubtitle, setBannerSubtitle] = useState(
    'While supplies last. Limited quantities on top veterinary care & pet food essentials.'
  );
  const [badgeText, setBadgeText] = useState('Deal of the Week');

  // Curated Deal Items with Offer Customization
  const [deals, setDeals] = useState<WeeklyDealItem[]>([]);

  // Search in product catalog
  const [searchQuery, setSearchQuery] = useState('');

  // Active expanded deal item for editing
  const [activeEditIndex, setActiveEditIndex] = useState<number | null>(0);

  useEffect(() => {
    async function loadData() {
      setLoading(true);
      try {
        const supabase = createBrowserClient();

        // 1. Fetch all active products
        const { data: prodsData, error: prodsError } = await supabase
          .from('products')
          .select('*, categories(*), product_variants(*)')
          .eq('is_active', true)
          .order('name');

        if (prodsError) throw prodsError;

        if (prodsData) {
          const formatted = prodsData.map((p: any) => ({
            ...p,
            category: p.categories,
            variants: p.product_variants || [],
          }));
          setAllProducts(formatted);
        }

        // 2. Fetch weekly deals configuration
        const { data: settingData } = await supabase
          .from('store_settings')
          .select('value, is_enabled')
          .eq('key', 'weekly_deals')
          .maybeSingle();

        if (settingData) {
          setIsEnabled(settingData.is_enabled !== false);

          if (settingData.value) {
            try {
              const config: any =
                typeof settingData.value === 'string'
                  ? JSON.parse(settingData.value)
                  : settingData.value;

              setIsEnabled(settingData.is_enabled !== false && config.is_enabled !== false);
              if (config.banner_title) setBannerTitle(config.banner_title);
              if (config.banner_subtitle !== undefined) setBannerSubtitle(config.banner_subtitle);
              if (config.badge_text) setBadgeText(config.badge_text);

              if (Array.isArray(config.deals) && config.deals.length > 0) {
                setDeals(config.deals);
              } else if (Array.isArray(config.deal_product_ids) && config.deal_product_ids.length > 0) {
                setDeals(
                  config.deal_product_ids.map((id: string) => ({
                    product_id: id,
                    offer_label: 'Deal of the Week',
                    deal_price: null,
                    promo_subtext: 'While supplies last',
                  }))
                );
              }
            } catch {
              // fallback
            }
          }
        }
      } catch (err) {
        console.error('Error loading deals manager data:', err);
        toast.error('Failed to load deals data.');
      } finally {
        setLoading(false);
      }
    }

    loadData();
  }, []);

  // Handlers for managing selected deal products
  const handleAddProduct = (productId: string) => {
    if (!deals.some((d) => d.product_id === productId)) {
      const newDeal: WeeklyDealItem = {
        product_id: productId,
        offer_label: 'Buy 1 get 2 FREE',
        deal_price: null,
        promo_subtext: 'While supplies last',
      };
      const updated = [...deals, newDeal];
      setDeals(updated);
      setActiveEditIndex(updated.length - 1);
      setHasUnsavedChanges(true);
      toast.success('Product added! Click "Save & Publish" to update storefront.');
    }
  };

  const handleRemoveProduct = (productId: string) => {
    const updated = deals.filter((d) => d.product_id !== productId);
    setDeals(updated);
    setHasUnsavedChanges(true);
    if (activeEditIndex !== null && activeEditIndex >= updated.length) {
      setActiveEditIndex(updated.length > 0 ? updated.length - 1 : null);
    }
  };

  /** Drop saved deals whose product is inactive or deleted (they can't render or reorder) */
  const handleCleanOrphans = () => {
    const validIds = new Set(allProducts.map((p) => p.id));
    const updated = deals.filter((d) => validIds.has(d.product_id));
    setDeals(updated);
    setActiveEditIndex(updated.length > 0 ? 0 : null);
    setHasUnsavedChanges(true);
    toast.success('Removed deals pointing to unavailable products.');
  };

  const handleMoveUp = (index: number) => {
    if (index === 0) return;
    const newDeals = [...deals];
    const temp = newDeals[index - 1];
    newDeals[index - 1] = newDeals[index];
    newDeals[index] = temp;
    setDeals(newDeals);
    setActiveEditIndex(index - 1);
    setHasUnsavedChanges(true);
  };

  const handleMoveDown = (index: number) => {
    if (index === deals.length - 1) return;
    const newDeals = [...deals];
    const temp = newDeals[index + 1];
    newDeals[index + 1] = newDeals[index];
    newDeals[index] = temp;
    setDeals(newDeals);
    setActiveEditIndex(index + 1);
    setHasUnsavedChanges(true);
  };

  const updateDealItem = (index: number, patch: Partial<WeeklyDealItem>) => {
    const newDeals = [...deals];
    newDeals[index] = { ...newDeals[index], ...patch };
    setDeals(newDeals);
    setHasUnsavedChanges(true);
  };

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSaving(true);

    try {
      const supabase = createBrowserClient();
      const payload: WeeklyDealsConfig = {
        is_enabled: isEnabled,
        banner_title: bannerTitle.trim() || 'DEALS OF THE WEEK',
        banner_subtitle: bannerSubtitle.trim(),
        badge_text: badgeText.trim() || 'Deal of the Week',
        deal_product_ids: deals.map((d) => d.product_id),
        deals: deals,
      };

      const { error } = await supabase
        .from('store_settings')
        .upsert(
          {
            key: 'weekly_deals',
            value: JSON.stringify(payload),
            is_enabled: isEnabled,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'key' }
        );

      if (error) throw error;
      setHasUnsavedChanges(false);
      toast.success('Weekly Deals updated & published live to homepage!');
    } catch (err: any) {
      console.error('Error saving deals settings:', err);
      toast.error(err.message || 'Error saving weekly deals.');
    } finally {
      setSaving(false);
    }
  };

  // Selected product objects mapping — keeps each deal's ORIGINAL index in `deals`
  // so reordering/editing stays correct even when some products are unavailable.
  const dealProductsWithMeta = deals
    .map((deal, dealIndex) => {
      const prod = allProducts.find((p) => p.id === deal.product_id);
      return prod ? { product: prod, deal, dealIndex } : null;
    })
    .filter(Boolean) as { product: Product; deal: WeeklyDealItem; dealIndex: number }[];

  const orphanCount = deals.length - dealProductsWithMeta.length;

  const selectedProductIds = deals.map((d) => d.product_id);

  // Filter available products for the catalog picker
  const filteredCatalog = allProducts.filter((p) => {
    if (selectedProductIds.includes(p.id)) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      p.name.toLowerCase().includes(q) ||
      (p.brand && p.brand.toLowerCase().includes(q)) ||
      (p.category && p.category.name.toLowerCase().includes(q))
    );
  });

  const customPriceCount = dealProductsWithMeta.filter(
    ({ deal }) => deal.deal_price && deal.deal_price > 0
  ).length;

  return (
    <div className="space-y-6 pb-20">
      {/* 1. Executive Top Header Banner (matches Admin Categories / Products) */}
      <div className="admin-hero-banner">
        <div className="admin-hero-content">
          <div className="admin-hero-icon" style={{ background: '#FFF1F2', color: '#E11D48', borderColor: '#FECDD3' }}>
            <Flame size={24} />
          </div>
          <div>
            <div className="admin-hero-title-row">
              <h1 className="admin-hero-title">Weekly Deals &amp; Offers</h1>
              <span className="admin-hero-badge">
                {dealProductsWithMeta.length} Curated
              </span>
            </div>
            <p className="admin-hero-subtitle">
              Curate products, customize promotional badges (e.g. &ldquo;Buy 1 get 2 FREE&rdquo;), set deal prices, and reorder the homepage carousel.
            </p>
          </div>
        </div>

        <div className="admin-hero-actions">
          <Link
            href="/#weekly-deals"
            target="_blank"
            className="btn btn-outline btn-sm"
            style={{
              height: '38px',
              padding: '0 14px',
              borderRadius: '12px',
              fontSize: '12px',
              fontWeight: 600,
              gap: '6px',
            }}
          >
            <span>Live Storefront</span>
            <ExternalLink size={13} />
          </Link>

          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="btn btn-primary btn-sm cursor-pointer"
            style={{
              height: '38px',
              padding: '0 16px',
              borderRadius: '12px',
              fontSize: '12px',
              fontWeight: 700,
              backgroundColor: hasUnsavedChanges ? '#FFC800' : '#1A1A2E',
              color: hasUnsavedChanges ? '#1A1A2E' : '#FFFFFF',
              border: '1.5px solid rgba(255, 200, 0, 0.45)',
              boxShadow: '0 2px 8px rgba(26, 26, 46, 0.15)',
              gap: '6px',
            }}
          >
            {saving ? (
              <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-current" />
            ) : (
              <>
                <Save size={15} />
                <span>{hasUnsavedChanges ? 'Save & Publish Changes' : 'Save & Publish Deals'}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* 2. Interactive KPI Metric Cards */}
      <div className="admin-kpi-grid">
        <div className="admin-kpi-card active">
          <div className="admin-kpi-header">
            <span>Curated Deals</span>
            <Flame size={15} className="text-text-muted" />
          </div>
          <div className="admin-kpi-value">{dealProductsWithMeta.length}</div>
          <div className="admin-kpi-footer">Active in homepage carousel</div>
        </div>

        <div
          onClick={() => {
            setIsEnabled(!isEnabled);
            setHasUnsavedChanges(true);
          }}
          className="admin-kpi-card"
        >
          <div className="admin-kpi-header">
            <span>Section Visibility</span>
            <span
              className={`status-dot ${isEnabled ? 'status-dot-emerald' : 'status-dot-rose'}`}
            ></span>
          </div>
          <div
            className="admin-kpi-value"
            style={{ color: isEnabled ? '#059669' : '#64748B' }}
          >
            {isEnabled ? 'Live' : 'Hidden'}
          </div>
          <div className="admin-kpi-footer">Click to toggle on storefront</div>
        </div>

        <div className="admin-kpi-card">
          <div className="admin-kpi-header">
            <span>Discounted Items</span>
            <Percent size={15} className="text-text-muted" />
          </div>
          <div className="admin-kpi-value" style={{ color: '#E11D48' }}>
            {customPriceCount}
          </div>
          <div className="admin-kpi-footer">With custom deal price</div>
        </div>

        <div className="admin-kpi-card">
          <div className="admin-kpi-header">
            <span>Available Catalog</span>
            <Package size={15} className="text-text-muted" />
          </div>
          <div className="admin-kpi-value text-accent">{filteredCatalog.length}</div>
          <div className="admin-kpi-footer">Products ready to feature</div>
        </div>
      </div>

      {loading ? (
        <div className="admin-table-container p-12 text-center text-xs text-text-muted">
          Loading Weekly Deals Configuration...
        </div>
      ) : (
        <div className="space-y-6">
          {/* ================================================================
              1. PROMOTIONAL BANNER SETTINGS CARD
              ================================================================ */}
          <div className="admin-table-container p-6 space-y-5">
            <div
              className="flex flex-wrap items-center justify-between gap-3 pb-4"
              style={{ borderBottom: '1px solid #F1F5F9' }}
            >
              <div className="flex items-center gap-2.5">
                <div
                  className="flex items-center justify-center rounded-xl flex-shrink-0"
                  style={{
                    width: '34px',
                    height: '34px',
                    background: '#FFF8D6',
                    border: '1px solid rgba(255, 200, 0, 0.35)',
                    color: '#B45309',
                  }}
                >
                  <Sparkles size={16} />
                </div>
                <div>
                  <h3 className="font-heading font-bold text-sm text-text">
                    Promotional Banner Settings
                  </h3>
                  <p className="text-[11px] text-text-muted">
                    Configure the headline, badge, and visibility on the storefront homepage.
                  </p>
                </div>
              </div>

              {/* Enable / Disable Toggle */}
              <button
                type="button"
                onClick={() => {
                  setIsEnabled(!isEnabled);
                  setHasUnsavedChanges(true);
                }}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer border transition-colors"
                style={{
                  background: isEnabled ? '#ECFDF5' : '#F8FAFC',
                  borderColor: isEnabled ? '#A7F3D0' : '#E2E8F0',
                  color: isEnabled ? '#065F46' : '#64748B',
                }}
              >
                <span>{isEnabled ? 'Section Enabled' : 'Section Hidden'}</span>
                {isEnabled ? (
                  <ToggleRight size={22} className="text-success" />
                ) : (
                  <ToggleLeft size={22} className="text-text-light" />
                )}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="label text-xs font-bold" style={{ display: 'block', marginBottom: '6px' }}>
                  Badge Text
                </label>
                <input
                  type="text"
                  value={badgeText}
                  onChange={(e) => {
                    setBadgeText(e.target.value);
                    setHasUnsavedChanges(true);
                  }}
                  placeholder="e.g. Deal of the Week"
                  className="input w-full text-xs font-semibold"
                />
              </div>

              <div className="md:col-span-2">
                <label className="label text-xs font-bold" style={{ display: 'block', marginBottom: '6px' }}>
                  Banner Heading Title
                </label>
                <input
                  type="text"
                  value={bannerTitle}
                  onChange={(e) => {
                    setBannerTitle(e.target.value);
                    setHasUnsavedChanges(true);
                  }}
                  placeholder="e.g. DEALS OF THE WEEK"
                  className="input w-full text-xs font-black"
                />
              </div>

              <div className="md:col-span-3">
                <label className="label text-xs font-bold" style={{ display: 'block', marginBottom: '6px' }}>
                  Banner Subtitle / Promotional Subline
                </label>
                <input
                  type="text"
                  value={bannerSubtitle}
                  onChange={(e) => {
                    setBannerSubtitle(e.target.value);
                    setHasUnsavedChanges(true);
                  }}
                  placeholder="e.g. While supplies last. Limited quantities on top veterinary care & pet food essentials."
                  className="input w-full text-xs"
                />
              </div>
            </div>
          </div>

          {/* ================================================================
              2. CURATED DEALS & CUSTOM OFFER SPECIFICATIONS
              ================================================================ */}
          <div className="admin-table-container p-6 space-y-5">
            <div
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4"
              style={{ borderBottom: '1px solid #F1F5F9' }}
            >
              <div className="flex items-center gap-2.5">
                <div
                  className="flex items-center justify-center rounded-xl flex-shrink-0"
                  style={{
                    width: '34px',
                    height: '34px',
                    background: '#FFF1F2',
                    border: '1px solid #FECDD3',
                    color: '#E11D48',
                  }}
                >
                  <Flame size={16} />
                </div>
                <div>
                  <h3 className="font-heading font-bold text-sm text-text">
                    Curated Deal Products ({dealProductsWithMeta.length})
                  </h3>
                  <p className="text-[11px] text-text-muted">
                    Customize the offer tag, promotional price, and sequence for each product in the carousel.
                  </p>
                </div>
              </div>

              {dealProductsWithMeta.length > 0 && (
                <span
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold self-start sm:self-auto whitespace-nowrap"
                  style={{
                    background: '#E6F4F8',
                    color: '#0369A1',
                    border: '1px solid #BDDFEA',
                  }}
                >
                  <CheckCircle2 size={12} />
                  {dealProductsWithMeta.length} active in carousel
                </span>
              )}
            </div>

            {orphanCount > 0 && (
              <div className="flex flex-col gap-2 rounded-xl border border-amber-300/70 bg-amber-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-[11px] font-semibold leading-snug text-amber-800">
                  {orphanCount} saved deal{orphanCount > 1 ? 's' : ''} point to products that are inactive or deleted.
                  They are hidden on the storefront and cannot be reordered.
                </p>
                <button
                  type="button"
                  onClick={handleCleanOrphans}
                  className="shrink-0 rounded-lg border border-amber-400/70 bg-white px-3 py-1.5 text-[10.5px] font-bold text-amber-800 transition-colors hover:bg-amber-100 cursor-pointer"
                >
                  Remove them
                </button>
              </div>
            )}

            {dealProductsWithMeta.length === 0 ? (
              <div
                className="py-12 text-center rounded-2xl border border-dashed"
                style={{ background: '#F8FAFC', borderColor: '#CBD5E1' }}
              >
                <Package size={32} className="mx-auto text-text-light mb-2" />
                <p className="text-xs font-bold text-text">No products added to Weekly Deals yet.</p>
                <p className="text-[11px] text-text-muted mt-1">
                  Use the product picker below to select products and attach special offers.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {dealProductsWithMeta.map(({ product, deal, dealIndex }, idx) => {
                  const minPrice = getCheapestVariantPrice(product);

                  const isExpanded = activeEditIndex === dealIndex;

                  // Calculate discount percentage if deal_price set
                  const hasCustomPrice = deal.deal_price && deal.deal_price > 0;
                  const discountPercent =
                    hasCustomPrice && minPrice > (deal.deal_price || 0)
                      ? Math.round(((minPrice - (deal.deal_price || 0)) / minPrice) * 100)
                      : null;

                  return (
                    <div
                      key={`deal-item-${product.id}`}
                      className="rounded-2xl transition-all"
                      style={{
                        background: '#FFFFFF',
                        border: isExpanded ? '1.5px solid #00ACDF' : '1px solid #E2E8F0',
                        boxShadow: isExpanded
                          ? '0 4px 16px rgba(0, 172, 223, 0.08)'
                          : '0 1px 3px rgba(15, 23, 42, 0.03)',
                      }}
                    >
                      {/* Deal Header Row */}
                      <div
                        className="flex items-center justify-between gap-3"
                        style={{ padding: '14px 16px' }}
                      >
                        <div
                          className="flex items-center gap-3 overflow-hidden cursor-pointer flex-1"
                          onClick={() => setActiveEditIndex(isExpanded ? null : dealIndex)}
                        >
                          <span
                            className="rounded-full font-black text-xs flex items-center justify-center flex-shrink-0"
                            style={{
                              width: '26px',
                              height: '26px',
                              background: '#16335B',
                              color: '#FFD800',
                            }}
                          >
                            {idx + 1}
                          </span>

                          <div
                            className="bg-[#FEFCF3] rounded-xl border border-secondary-alt/40 p-1 flex-shrink-0 overflow-hidden flex items-center justify-center relative"
                            style={{ width: '48px', height: '48px' }}
                          >
                            <Image
                              src={product.image_url || '/placeholder.png'}
                              alt={product.name}
                              width={44}
                              height={44}
                              className="object-contain w-full h-full"
                            />
                          </div>

                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="text-xs font-bold text-text truncate">{product.name}</p>
                              {deal.offer_label && (
                                <span
                                  className="text-[10px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-wider flex-shrink-0"
                                  style={{ background: '#16335B', color: '#FFD800' }}
                                >
                                  {deal.offer_label}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 mt-1 text-[11px] text-text-muted">
                              <span>Regular: {formatPrice(minPrice)}</span>
                              {hasCustomPrice && (
                                <>
                                  <span>·</span>
                                  <span className="font-bold text-rose-600">
                                    Deal: {formatPrice(deal.deal_price!)}
                                    {discountPercent ? ` (${discountPercent}% OFF)` : ''}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Controls: Reorder, Expand/Collapse & Delete */}
                        <div className="flex items-center gap-1.5 flex-shrink-0">
                          <button
                            type="button"
                            onClick={() => handleMoveUp(dealIndex)}
                            disabled={idx === 0}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-text hover:bg-slate-100 disabled:opacity-20 cursor-pointer transition-colors"
                            title="Move Up in Carousel"
                          >
                            <ArrowUp size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveDown(dealIndex)}
                            disabled={idx === dealProductsWithMeta.length - 1}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-text hover:bg-slate-100 disabled:opacity-20 cursor-pointer transition-colors"
                            title="Move Down in Carousel"
                          >
                            <ArrowDown size={15} />
                          </button>

                          <button
                            type="button"
                            onClick={() => setActiveEditIndex(isExpanded ? null : dealIndex)}
                            className="px-3 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer"
                            style={{
                              background: isExpanded ? '#E6F4F8' : '#F8FAFC',
                              color: '#0090BB',
                              border: '1px solid #BDDFEA',
                            }}
                          >
                            {isExpanded ? 'Done' : 'Edit Offer'}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleRemoveProduct(product.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                            title="Remove from Deals"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>

                      {/* Expanded Offer Customization Panel */}
                      {isExpanded && (
                        <div
                          className="rounded-b-2xl space-y-4"
                          style={{
                            padding: '16px',
                            borderTop: '1px solid #E2E8F0',
                            background: '#F8FAFC',
                          }}
                        >
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            {/* Offer Label Input & Preset Chips */}
                            <div className="md:col-span-2 space-y-2">
                              <label className="label text-xs font-bold flex items-center gap-1.5">
                                <Tag size={13} className="text-accent" /> Offer Callout Tag
                              </label>
                              <input
                                type="text"
                                value={deal.offer_label || ''}
                                onChange={(e) =>
                                  updateDealItem(dealIndex, { offer_label: e.target.value })
                                }
                                placeholder="e.g. Buy 1 get 2 FREE, 25% OFF, Save LKR 1,500"
                                className="input w-full text-xs font-black uppercase"
                              />

                              {/* Preset Chips */}
                              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                <span
                                  className="text-text-muted font-semibold"
                                  style={{ fontSize: '11px', marginRight: '2px' }}
                                >
                                  Presets:
                                </span>
                                {PRESET_OFFER_LABELS.map((preset) => (
                                  <button
                                    key={preset}
                                    type="button"
                                    onClick={() => updateDealItem(dealIndex, { offer_label: preset })}
                                    className="font-bold rounded-full border transition-all cursor-pointer"
                                    style={
                                      deal.offer_label === preset
                                        ? {
                                            fontSize: '11px',
                                            lineHeight: 1.3,
                                            padding: '3px 10px',
                                            background: '#16335B',
                                            color: '#FFD800',
                                            borderColor: '#16335B',
                                          }
                                        : {
                                            fontSize: '11px',
                                            lineHeight: 1.3,
                                            padding: '3px 10px',
                                            background: '#FFFFFF',
                                            color: '#6B6B7B',
                                            borderColor: '#CBD5E1',
                                          }
                                    }
                                  >
                                    {preset}
                                  </button>
                                ))}
                              </div>
                            </div>

                            {/* Promotional Deal Price Override */}
                            <div className="space-y-2">
                              <label className="label text-xs font-bold flex items-center gap-1.5">
                                <Percent size={13} className="text-rose-600" /> Deal Price (LKR)
                              </label>
                              <input
                                type="number"
                                value={deal.deal_price ?? ''}
                                onChange={(e) =>
                                  updateDealItem(dealIndex, {
                                    deal_price: e.target.value ? parseFloat(e.target.value) : null,
                                  })
                                }
                                placeholder={`Regular: ${minPrice}`}
                                className="input w-full text-xs font-bold"
                              />
                              <p className="text-text-muted" style={{ fontSize: '11px', lineHeight: 1.4 }}>
                                {hasCustomPrice
                                  ? `Overrides price to ${formatPrice(deal.deal_price!)} (Regular: ${formatPrice(minPrice)})`
                                  : `Leave blank to use catalog regular price (${formatPrice(minPrice)})`}
                              </p>
                            </div>

                            {/* Promotional Subtext */}
                            <div className="md:col-span-3">
                              <label
                                className="label text-xs font-bold"
                                style={{ display: 'block', marginBottom: '6px' }}
                              >
                                Promotional Subtext (Optional)
                              </label>
                              <input
                                type="text"
                                value={deal.promo_subtext || ''}
                                onChange={(e) =>
                                  updateDealItem(dealIndex, { promo_subtext: e.target.value })
                                }
                                placeholder="e.g. Earn 2x loyalty points · Limited stock available"
                                className="input w-full text-xs"
                              />
                            </div>
                          </div>

                          {/* Storefront Card Preview — exact Desktop homepage card */}
                          <div
                            className="mt-3 rounded-2xl border"
                            style={{
                              padding: '16px',
                              background: '#FFFCF3',
                              borderColor: 'rgba(189, 223, 234, 0.7)',
                            }}
                          >
                            <div className="mb-3 flex items-center gap-1.5">
                              <Eye size={14} className="text-accent shrink-0" />
                              <span className="font-bold text-text" style={{ fontSize: '12px' }}>
                                Storefront Card Preview
                              </span>
                              <span className="text-text-muted" style={{ fontSize: '11px' }}>
                                · exact desktop homepage card
                              </span>
                            </div>

                            <div className="flex justify-center sm:justify-start">
                              <article
                                className="wd-card"
                                style={{ width: '250px', maxWidth: '100%' }}
                              >
                                {/* Image stage */}
                                <div className="wd-stage">
                                  <div className="wd-stage-link">
                                    <Image
                                      src={product.image_url || '/placeholder.png'}
                                      alt={product.name}
                                      fill
                                      unoptimized
                                      sizes="250px"
                                      className="wd-img"
                                    />
                                  </div>

                                  {deal.offer_label && (
                                    <span
                                      className={`wd-offer${discountPercent === null ? ' wd-offer--wide' : ''}`}
                                    >
                                      <Flame size={9} style={{ fill: '#FFD84D', flexShrink: 0 }} />
                                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                        {deal.offer_label}
                                      </span>
                                    </span>
                                  )}

                                  {discountPercent !== null && (
                                    <span className="wd-stamp">
                                      <b>-{discountPercent}%</b>
                                      <i>off</i>
                                    </span>
                                  )}
                                </div>

                                {/* Details */}
                                <div className="wd-body">
                                  <span className="wd-brand">{product.brand || 'PetSolutions'}</span>
                                  <span className="wd-name">{product.name}</span>

                                  {deal.promo_subtext && (
                                    <p className="wd-promo">
                                      <Sparkles size={9} style={{ flexShrink: 0 }} />
                                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                        {deal.promo_subtext}
                                      </span>
                                    </p>
                                  )}

                                  <div className="wd-buy">
                                    <div className="wd-price-row">
                                      <span className="wd-price">
                                        {formatPriceShort(hasCustomPrice ? deal.deal_price! : minPrice)}
                                      </span>
                                      {hasCustomPrice && minPrice > (deal.deal_price || 0) && (
                                        <span className="wd-was">{formatPriceShort(minPrice)}</span>
                                      )}
                                    </div>

                                    {hasCustomPrice && minPrice > (deal.deal_price || 0) ? (
                                      <span className="wd-save">
                                        Save {formatPriceShort(minPrice - (deal.deal_price || 0))}
                                      </span>
                                    ) : (
                                      <span className="wd-stock-indicator">
                                        <span className="wd-stock-dot" />
                                        <span>In Stock</span>
                                      </span>
                                    )}

                                    <div className="wd-cta" style={{ pointerEvents: 'none' }}>
                                      <ShoppingCart size={13} />
                                      <span>Claim Deal</span>
                                    </div>
                                  </div>
                                </div>
                              </article>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* ================================================================
              3. CATALOG PRODUCT PICKER
              ================================================================ */}
          <div className="admin-table-container p-6 space-y-5">
            <div
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4"
              style={{ borderBottom: '1px solid #F1F5F9' }}
            >
              <div className="flex items-center gap-2.5">
                <div
                  className="flex items-center justify-center rounded-xl flex-shrink-0"
                  style={{
                    width: '34px',
                    height: '34px',
                    background: '#E6F4F8',
                    border: '1px solid #BDDFEA',
                    color: '#0090BB',
                  }}
                >
                  <Layers size={16} />
                </div>
                <div>
                  <h3 className="font-heading font-bold text-sm text-text">
                    Add Products from Store Catalog
                  </h3>
                  <p className="text-[11px] text-text-muted">
                    Select products to feature in the Weekly Deals section.
                  </p>
                </div>
              </div>

              {/* Search Bar (matches Admin Categories / Products toolbar) */}
              <div className="admin-search-wrap" style={{ maxWidth: '300px' }}>
                <Search size={15} className="admin-search-icon" />
                <input
                  type="text"
                  placeholder="Search products by name or brand..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="admin-search-input"
                />
              </div>
            </div>

            {/* Available Products Grid */}
            <div
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 overflow-y-auto pr-1"
              style={{ maxHeight: '440px' }}
            >
              {filteredCatalog.length === 0 ? (
                <div className="col-span-full py-10 text-center text-xs text-text-muted">
                  No matching products found.
                </div>
              ) : (
                filteredCatalog.map((product) => {
                  const minPrice =
                    product.variants && product.variants.length > 0
                      ? Math.min(...product.variants.map((v) => Number(v.price)))
                      : 0;

                  return (
                    <div
                      key={`available-${product.id}`}
                      className="rounded-2xl flex items-center justify-between gap-3 transition-colors"
                      style={{
                        padding: '12px',
                        background: '#F8FAFC',
                        border: '1px solid #E2E8F0',
                      }}
                    >
                      <div className="flex items-center gap-2.5 overflow-hidden">
                        <div
                          className="bg-[#FEFCF3] rounded-xl border border-secondary-alt/40 p-1 flex-shrink-0 flex items-center justify-center"
                          style={{ width: '44px', height: '44px' }}
                        >
                          <Image
                            src={product.image_url || '/placeholder.png'}
                            alt={product.name}
                            width={38}
                            height={38}
                            className="object-contain w-full h-full"
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-text truncate">{product.name}</p>
                          <p className="text-[11px] text-accent font-black mt-0.5">
                            {formatPrice(minPrice)}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleAddProduct(product.id)}
                        className="btn btn-outline btn-sm text-[11px] py-1.5 px-3 flex items-center gap-1 font-bold flex-shrink-0 cursor-pointer"
                      >
                        <Plus size={13} /> Add
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================
          4. STICKY FLOATING SAVE & PUBLISH ACTION BAR
          ================================================================ */}
      <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 w-[94%] max-w-2xl bg-[#1A1A2E]/95 backdrop-blur-md text-white p-3.5 sm:p-4 rounded-2xl shadow-[0_12px_40px_rgba(0,0,0,0.35)] border border-white/15 flex items-center justify-between gap-3 sm:gap-4 transition-all">
        <div className="flex items-center gap-3 min-w-0">
          <span
            className={`w-3.5 h-3.5 rounded-full shrink-0 ${
              hasUnsavedChanges
                ? 'bg-[#FFC800] ring-4 ring-[#FFC800]/30 animate-pulse'
                : 'bg-emerald-400'
            }`}
          />
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-bold truncate">
              {hasUnsavedChanges ? (
                <span className="text-[#FFC800]">⚠️ You have unsaved changes!</span>
              ) : (
                <span className="text-emerald-300">✓ Up to date on storefront</span>
              )}
            </p>
            <p className="text-[11px] text-slate-400 hidden sm:block truncate">
              {hasUnsavedChanges
                ? 'Remember to click Save & Publish to push deals to homepage.'
                : `${deals.length} active deal products curated.`}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className={`px-5 py-2.5 rounded-xl font-black text-xs flex items-center gap-2 shadow-lg transition-all cursor-pointer shrink-0 disabled:opacity-50 ${
            hasUnsavedChanges
              ? 'bg-[#FFC800] text-[#1A1A2E] hover:bg-[#E6B400] ring-2 ring-[#FFC800]/50 scale-105'
              : 'bg-white/10 hover:bg-white/20 text-white'
          }`}
        >
          {saving ? (
            <>
              <div className="animate-spin rounded-full h-3.5 w-3.5 border-b-2 border-current" />
              <span>Publishing...</span>
            </>
          ) : (
            <>
              <Save size={15} />
              <span>Save & Publish Deals</span>
            </>
          )}
        </button>
      </div>

    </div>
  );
}
