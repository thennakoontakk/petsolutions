-- ============================================================================
-- PetSolutions.lk: Security (RLS Hardening) & Performance Indexes Migration
-- Safe to run multiple times (idempotent).
-- ============================================================================

-- ============================================================================
-- 1. PERFORMANCE INDEXES (IF NOT EXISTS)
-- ============================================================================

-- Products: active catalog listing, featured items, category + active filtering, brand lookup
CREATE INDEX IF NOT EXISTS idx_products_active_featured
  ON public.products (is_active, is_featured, created_at DESC)
  WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_products_category_active
  ON public.products (category_id, is_active)
  WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_products_brand
  ON public.products (brand)
  WHERE brand IS NOT NULL;

-- Product Variants: active variant lookups per product & SKU lookups
CREATE INDEX IF NOT EXISTS idx_product_variants_product_active
  ON public.product_variants (product_id, is_active)
  WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_product_variants_sku
  ON public.product_variants (sku)
  WHERE sku IS NOT NULL;

-- Offers: active promotional window lookups and target lookups
CREATE INDEX IF NOT EXISTS idx_offers_active_window
  ON public.offers (is_active, start_date, end_date)
  WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_offers_applies_target
  ON public.offers (applies_to, target_id)
  WHERE is_active = true;

-- Cart Items: variant FK lookups & cascade delete performance
CREATE INDEX IF NOT EXISTS idx_cart_items_variant
  ON public.cart_items (variant_id);

-- Categories: storefront ordering
CREATE INDEX IF NOT EXISTS idx_categories_display_order
  ON public.categories (display_order, name);

-- ============================================================================
-- 2. RLS HARDENING
-- ============================================================================

-- 2a. Prevent privilege escalation on public.profiles
-- Previously, "Users can update own profile" had no WITH CHECK restricting
-- is_admin or role, and "Users can insert own profile" allowed setting any role.
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
CREATE POLICY "Users can insert own profile"
  ON public.profiles FOR INSERT
  WITH CHECK (
    auth.uid() = id
    AND COALESCE(is_admin, false) = false
    AND COALESCE(role, 'customer') = 'customer'
  );

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND (
      public.is_admin(auth.uid())
      OR (
        is_admin IS NOT DISTINCT FROM (SELECT p.is_admin FROM public.profiles p WHERE p.id = auth.uid())
        AND role IS NOT DISTINCT FROM (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
      )
    )
  );

-- 2b. Prevent client-side order status / payment_status spoofing on INSERT
-- Server-side OnePay routes use the service_role key (bypasses RLS).
-- Direct client inserts (e.g. COD) must start as pending/pending.
DROP POLICY IF EXISTS "Users can insert own orders" ON public.orders;
CREATE POLICY "Users can insert own orders"
  ON public.orders FOR INSERT
  WITH CHECK (
    auth.uid() = user_id
    AND COALESCE(status, 'pending') = 'pending'
    AND COALESCE(payment_status, 'pending') = 'pending'
  );

-- 2c. Harden Storage RLS on 'product-images' bucket
-- Keep public read access, but restrict INSERT / UPDATE / DELETE to admins only.
DROP POLICY IF EXISTS "Public Access product-images" ON storage.objects;
CREATE POLICY "Public Access product-images"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'product-images');

DROP POLICY IF EXISTS "Allow Uploads product-images" ON storage.objects;
CREATE POLICY "Allow Uploads product-images"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'product-images'
    AND public.is_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Allow Updates product-images" ON storage.objects;
CREATE POLICY "Allow Updates product-images"
  ON storage.objects FOR UPDATE
  USING (
    bucket_id = 'product-images'
    AND public.is_admin(auth.uid())
  )
  WITH CHECK (
    bucket_id = 'product-images'
    AND public.is_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Allow Deletes product-images" ON storage.objects;
CREATE POLICY "Allow Deletes product-images"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'product-images'
    AND public.is_admin(auth.uid())
  );
