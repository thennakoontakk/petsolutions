'use client';

import { useState, useMemo, useCallback } from 'react';
import Image from 'next/image';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Share2,
  ChevronDown,
  Minus,
  Plus,
  Package,
  AlertTriangle,
  XCircle,
  FlaskConical,
  Stethoscope,
  FileText,
  Pill,
  ShieldAlert,
  Info,
} from 'lucide-react';
import type { Product, ProductVariant } from '@/lib/types';
import { formatPrice, calcDiscount } from '@/lib/utils/formatPrice';
import SizeSelector from './SizeSelector';
import AddToCartButton from './AddToCartButton';
import WhatsAppOrderButton from './WhatsAppOrderButton';

/* --------------------------------------------------------------------------
   Paw SVG Placeholder (large)
   -------------------------------------------------------------------------- */
function PawPlaceholderLarge() {
  return (
    <div
      className="flex-center w-full h-full"
      style={{
        background: 'var(--color-dominant-alt)',
        borderRadius: 'var(--radius-xl)',
        minHeight: 200,
      }}
    >
      <svg
        width="64"
        height="64"
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        style={{ opacity: 0.25 }}
      >
        <ellipse cx="32" cy="42" rx="10" ry="8" fill="#F5A623" />
        <circle cx="20" cy="26" r="6" fill="#F5A623" />
        <circle cx="44" cy="26" r="6" fill="#F5A623" />
        <circle cx="14" cy="38" r="5" fill="#F5A623" />
        <circle cx="50" cy="38" r="5" fill="#F5A623" />
      </svg>
    </div>
  );
}

/* --------------------------------------------------------------------------
   Stock Indicator
   -------------------------------------------------------------------------- */
function StockIndicator({ stock }: { stock: number }) {
  if (stock <= 0) {
    return (
      <span className="flex items-center gap-1 text-sm font-semibold" style={{ color: 'var(--color-error)' }}>
        <XCircle size={16} />
        Out of Stock
      </span>
    );
  }
  if (stock <= 5) {
    return (
      <span className="flex items-center gap-1 text-sm font-semibold" style={{ color: 'var(--color-warning)' }}>
        <AlertTriangle size={16} />
        Low Stock — Only {stock} left
      </span>
    );
  }
  return (
    <span className="flex items-center gap-1 text-sm font-semibold" style={{ color: 'var(--color-success)' }}>
      <Package size={16} />
      In Stock
    </span>
  );
}

/* --------------------------------------------------------------------------
   Props
   -------------------------------------------------------------------------- */
interface ProductDetailProps {
  product: Product;
  /** If true, shows a login prompt modal when auth is required */
  onAuthRequired?: () => void;
}

/* --------------------------------------------------------------------------
   Component
   -------------------------------------------------------------------------- */
export default function ProductDetail({
  product,
  onAuthRequired,
}: ProductDetailProps) {
  const variants = product.variants ?? [];
  const activeVariants = variants.filter((v) => v.is_active);

  // Selected variant
  const [selectedVariant, setSelectedVariant] = useState<ProductVariant | null>(
    activeVariants[0] ?? null,
  );

  // Collapsible Accordion section - compact single-open for optimal viewport rhythm
  const [openSection, setOpenSection] = useState<string | null>(null);

  const toggleSection = useCallback((section: string) => {
    setOpenSection((prev) => (prev === section ? null : section));
  }, []);

  // Quantity
  const [quantity, setQuantity] = useState(1);

  // Image gallery
  const allImages = useMemo(() => {
    const imgs: string[] = [];
    if (product.image_url) imgs.push(product.image_url);
    if (product.images?.length) {
      product.images.forEach((img) => {
        if (!imgs.includes(img)) imgs.push(img);
      });
    }
    return imgs;
  }, [product.image_url, product.images]);

  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const activeImage = allImages[activeImageIdx] ?? null;

  // Price info
  const price = selectedVariant?.price ?? 0;
  const compareAt = selectedVariant?.compare_at_price ?? null;
  const discount = compareAt ? calcDiscount(compareAt, price) : 0;
  const stock = selectedVariant?.stock ?? 0;

  const handleVariantChange = useCallback((v: ProductVariant) => {
    setSelectedVariant(v);
    setQuantity(1);
  }, []);

  const handleShare = useCallback(async () => {
    try {
      await navigator.share({
        title: product.name,
        url: window.location.href,
      });
    } catch {
      await navigator.clipboard.writeText(window.location.href);
    }
  }, [product.name]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 300, damping: 25 }}
    >
      {/* ── Main Content ── */}
      <div className="product-detail-layout">
        {/* ── Left Column: Image Gallery ── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)', width: '100%', maxWidth: 480, margin: '0 auto' }}>
          {/* Main Image */}
          <div
            className="glass overflow-hidden relative border border-secondary-alt/30 shadow-md bg-white/70 flex items-center justify-center p-4"
            style={{
              aspectRatio: '1/1',
              width: '100%',
              maxHeight: 460,
              borderRadius: 'var(--radius-xl)',
            }}
          >
            <AnimatePresence mode="wait">
              {activeImage ? (
                <motion.div
                  key={activeImage}
                  className="relative w-full h-full flex items-center justify-center"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.25 }}
                >
                  <Image
                    src={activeImage}
                    alt={product.name}
                    fill
                    className="object-contain p-2"
                    sizes="(max-width: 1024px) 100vw, 520px"
                    priority
                  />
                </motion.div>
              ) : (
                <PawPlaceholderLarge />
              )}
            </AnimatePresence>

            {/* Discount badge */}
            {discount > 0 && (
              <span
                className="badge absolute"
                style={{
                  top: 'var(--space-4)',
                  right: 'var(--space-4)',
                  background: 'var(--color-error)',
                  color: 'var(--white)',
                  fontWeight: 700,
                  fontSize: 'var(--text-sm)',
                  padding: 'var(--space-1) var(--space-3)',
                  zIndex: 2,
                }}
              >
                -{discount}% OFF
              </span>
            )}
          </div>

          {/* Thumbnails row directly below the image */}
          {allImages.length > 1 && (
            <div
              style={{
                display: 'flex',
                gap: 'var(--space-3)',
                overflowX: 'auto',
                padding: '6px 2px',
                justifyContent: 'flex-start',
                alignItems: 'center',
              }}
            >
              {allImages.map((img, i) => (
                <button
                  key={img}
                  onClick={() => setActiveImageIdx(i)}
                  className="relative overflow-hidden bg-white/90"
                  style={{
                    width: 72,
                    height: 72,
                    flexShrink: 0,
                    borderRadius: 'var(--radius-lg)',
                    border:
                      i === activeImageIdx
                        ? '2.5px solid var(--color-accent)'
                        : '1.5px solid var(--color-secondary-alt)',
                    transition: 'all 200ms ease',
                    cursor: 'pointer',
                    padding: 0,
                    boxShadow: i === activeImageIdx ? '0 0 10px rgba(255, 200, 0, 0.45)' : 'none',
                  }}
                >
                  <Image
                    src={img}
                    alt={`${product.name} - ${i + 1}`}
                    fill
                    className="object-contain p-1.5"
                    sizes="72px"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* ── Right Column: Product Info & Actions ── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)', width: '100%' }}>
          {/* Product Name */}
          <h1
            className="font-heading font-bold"
            style={{
              fontSize: 'clamp(1.5rem, 1.15rem + 1.8vw, var(--text-3xl))',
              lineHeight: 1.2,
              color: 'var(--color-text)',
            }}
          >
            {product.name}
          </h1>

          {/* Price & Stock */}
          <div className="flex items-center gap-3 flex-wrap">
            <span
              className="font-heading font-bold"
              style={{
                fontSize: 'var(--text-2xl)',
                color: 'var(--color-accent)',
              }}
            >
              {formatPrice(price)}
            </span>
            {compareAt && discount > 0 && (
              <span
                className="text-muted"
                style={{
                  textDecoration: 'line-through',
                  fontSize: 'var(--text-lg)',
                }}
              >
                {formatPrice(compareAt)}
              </span>
            )}
            {discount > 0 && (
              <span className="badge badge-error">
                Save {discount}%
              </span>
            )}
            {selectedVariant && <StockIndicator stock={stock} />}
          </div>

          <hr className="divider" style={{ margin: '4px 0' }} />

          {/* Size / Variant Selector */}
          {activeVariants.length > 0 && (
            <div>
              <h3
                className="font-heading font-semibold"
                style={{
                  fontSize: 'var(--text-sm)',
                  marginBottom: 'var(--space-2)',
                  color: 'var(--color-text-muted)',
                }}
              >
                {activeVariants.length > 1 ? 'Select Size' : 'Size'}
              </h3>
              <SizeSelector
                variants={activeVariants}
                selectedId={selectedVariant?.id ?? null}
                onChange={handleVariantChange}
              />
            </div>
          )}

          {/* Quantity & Add to Cart Action Row */}
          <div className="flex items-center gap-2.5 sm:gap-3 pt-1">
            <div
              className="flex items-center h-[48px] border border-secondary-alt/30"
              style={{
                background: 'var(--color-secondary)',
                borderRadius: 'var(--radius-lg)',
                overflow: 'hidden',
                flexShrink: 0,
              }}
            >
              <button
                className="btn btn-ghost btn-icon h-full px-3"
                onClick={() => setQuantity(Math.max(1, quantity - 1))}
                disabled={quantity <= 1}
                aria-label="Decrease quantity"
              >
                <Minus size={15} />
              </button>
              <motion.span
                key={quantity}
                initial={{ scale: 1.2, opacity: 0.5 }}
                animate={{ scale: 1, opacity: 1 }}
                className="font-semibold px-2"
                style={{
                  minWidth: 36,
                  textAlign: 'center',
                  fontSize: 'var(--text-base)',
                }}
              >
                {quantity}
              </motion.span>
              <button
                className="btn btn-ghost btn-icon h-full px-3"
                onClick={() => setQuantity(Math.min(stock, quantity + 1))}
                disabled={quantity >= stock}
                aria-label="Increase quantity"
              >
                <Plus size={15} />
              </button>
            </div>

            <div className="flex-1 min-w-0">
              <AddToCartButton
                variantId={selectedVariant?.id ?? ''}
                quantity={quantity}
                disabled={!selectedVariant || stock <= 0}
                fullWidth
                onAuthRequired={onAuthRequired}
              />
            </div>
          </div>

          {/* Order directly through WhatsApp with a ready message */}
          <div style={{ marginTop: 2 }}>
            <WhatsAppOrderButton
              productName={product.name}
              variantLabel={selectedVariant?.size_label ?? null}
              unitPrice={price}
              quantity={quantity}
              disabled={!selectedVariant || stock <= 0}
            />
          </div>

          <hr className="divider" style={{ margin: '8px 0 4px 0' }} />

          {/* ── Unified Product Details Disclosure Group (Area 2) ── */}
          <div className="rounded-2xl border border-secondary-alt/40 bg-white/80 shadow-xs divide-y divide-secondary-alt/25 overflow-hidden my-2">
            {/* 1. Product Overview */}
            <div className="transition-colors">
              <button
                type="button"
                onClick={() => toggleSection('overview')}
                className="w-full flex items-center justify-between px-4 py-3 text-left font-medium text-sm hover:bg-secondary/25 transition-colors cursor-pointer select-none"
                aria-expanded={openSection === 'overview'}
              >
                <div className="flex items-center gap-3 text-text font-semibold">
                  <span className="w-7 h-7 rounded-lg bg-secondary/70 flex items-center justify-center text-brand-blue flex-shrink-0">
                    <FileText size={15} />
                  </span>
                  <span className="text-[13.5px]">Product Overview</span>
                </div>
                <ChevronDown
                  size={16}
                  className={`text-text-muted transition-transform duration-200 ease-out flex-shrink-0 ${
                    openSection === 'overview' ? 'rotate-180 text-brand-blue' : ''
                  }`}
                />
              </button>
              <AnimatePresence initial={false}>
                {openSection === 'overview' && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  >
                    <div className="px-4 pb-3.5 pt-0.5 text-[13px] text-text-muted leading-relaxed whitespace-pre-line">
                      {product.description || 'No additional description provided for this product.'}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* 2. Directions & Dosage */}
            {product.directions && (
              <div className="transition-colors">
                <button
                  type="button"
                  onClick={() => toggleSection('directions')}
                  className="w-full flex items-center justify-between px-4 py-3 text-left font-medium text-sm hover:bg-secondary/25 transition-colors cursor-pointer select-none"
                  aria-expanded={openSection === 'directions'}
                >
                  <div className="flex items-center gap-3 text-text font-semibold">
                    <span className="w-7 h-7 rounded-lg bg-secondary/70 flex items-center justify-center text-brand-blue flex-shrink-0">
                      <Pill size={15} />
                    </span>
                    <span className="text-[13.5px]">Directions & Dosage</span>
                  </div>
                  <ChevronDown
                    size={16}
                    className={`text-text-muted transition-transform duration-200 ease-out flex-shrink-0 ${
                      openSection === 'directions' ? 'rotate-180 text-brand-blue' : ''
                    }`}
                  />
                </button>
                <AnimatePresence initial={false}>
                  {openSection === 'directions' && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                    >
                      <div className="px-4 pb-3.5 pt-0.5 space-y-2 text-[13px] leading-relaxed text-text">
                        <p className="whitespace-pre-line text-text-muted">{product.directions}</p>
                        <div className="flex items-start gap-2 text-[11.5px] text-amber-800 bg-amber-50/80 p-2.5 rounded-xl border border-amber-200/40">
                          <Info size={13} className="text-amber-600 flex-shrink-0 mt-0.5" />
                          <span>Always consult your veterinarian for customized dosage based on your pet&apos;s specific health condition and body weight.</span>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}

            {/* 3. Indications & Clinical Uses */}
            {product.indications && (
              <div className="transition-colors">
                <button
                  type="button"
                  onClick={() => toggleSection('indications')}
                  className="w-full flex items-center justify-between px-4 py-3 text-left font-medium text-sm hover:bg-secondary/25 transition-colors cursor-pointer select-none"
                  aria-expanded={openSection === 'indications'}
                >
                  <div className="flex items-center gap-3 text-text font-semibold">
                    <span className="w-7 h-7 rounded-lg bg-secondary/70 flex items-center justify-center text-brand-blue flex-shrink-0">
                      <Stethoscope size={15} />
                    </span>
                    <span className="text-[13.5px]">Indications & Uses</span>
                  </div>
                  <ChevronDown
                    size={16}
                    className={`text-text-muted transition-transform duration-200 ease-out flex-shrink-0 ${
                      openSection === 'indications' ? 'rotate-180 text-brand-blue' : ''
                    }`}
                  />
                </button>
                <AnimatePresence initial={false}>
                  {openSection === 'indications' && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                    >
                      <div className="px-4 pb-3.5 pt-0.5 text-[13px] text-text-muted leading-relaxed whitespace-pre-line">
                        {product.indications}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}

            {/* 4. Composition & Key Ingredients */}
            {product.ingredients && (
              <div className="transition-colors">
                <button
                  type="button"
                  onClick={() => toggleSection('ingredients')}
                  className="w-full flex items-center justify-between px-4 py-3 text-left font-medium text-sm hover:bg-secondary/25 transition-colors cursor-pointer select-none"
                  aria-expanded={openSection === 'ingredients'}
                >
                  <div className="flex items-center gap-3 text-text font-semibold">
                    <span className="w-7 h-7 rounded-lg bg-secondary/70 flex items-center justify-center text-brand-blue flex-shrink-0">
                      <FlaskConical size={15} />
                    </span>
                    <span className="text-[13.5px]">Ingredients & Formula</span>
                  </div>
                  <ChevronDown
                    size={16}
                    className={`text-text-muted transition-transform duration-200 ease-out flex-shrink-0 ${
                      openSection === 'ingredients' ? 'rotate-180 text-brand-blue' : ''
                    }`}
                  />
                </button>
                <AnimatePresence initial={false}>
                  {openSection === 'ingredients' && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                    >
                      <div className="px-4 pb-3.5 pt-0.5 text-[13px] text-text-muted leading-relaxed whitespace-pre-line">
                        {product.ingredients}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}

            {/* 5. Packaging & Safety */}
            {(product.packaging || product.storage_safety) && (
              <div className="transition-colors">
                <button
                  type="button"
                  onClick={() => toggleSection('safety')}
                  className="w-full flex items-center justify-between px-4 py-3 text-left font-medium text-sm hover:bg-secondary/25 transition-colors cursor-pointer select-none"
                  aria-expanded={openSection === 'safety'}
                >
                  <div className="flex items-center gap-3 text-text font-semibold">
                    <span className="w-7 h-7 rounded-lg bg-secondary/70 flex items-center justify-center text-brand-blue flex-shrink-0">
                      <ShieldAlert size={15} />
                    </span>
                    <span className="text-[13.5px]">Packaging & Safety</span>
                  </div>
                  <ChevronDown
                    size={16}
                    className={`text-text-muted transition-transform duration-200 ease-out flex-shrink-0 ${
                      openSection === 'safety' ? 'rotate-180 text-brand-blue' : ''
                    }`}
                  />
                </button>
                <AnimatePresence initial={false}>
                  {openSection === 'safety' && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                    >
                      <div className="px-4 pb-3.5 pt-0.5 space-y-2 text-[13px] text-text-muted leading-relaxed">
                        {product.packaging && (
                          <div>
                            <strong className="text-text font-medium block mb-0.5">Packaging:</strong>
                            <p>{product.packaging}</p>
                          </div>
                        )}
                        {product.storage_safety && (
                          <div>
                            <strong className="text-text font-medium block mb-0.5">Storage & Safety:</strong>
                            <p>{product.storage_safety}</p>
                          </div>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}
          </div>

          {/* Share */}
          <button
            className="btn btn-ghost text-sm"
            onClick={handleShare}
            style={{ alignSelf: 'flex-start' }}
          >
            <Share2 size={16} />
            Share Product
          </button>
        </div>
      </div>
    </motion.div>
  );
}
