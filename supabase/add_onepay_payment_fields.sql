-- Add OnePay payment tracking columns to orders table
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS payment_status TEXT DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS payment_reference TEXT,
  ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ;

-- Index for fast webhook & verification lookups by OnePay transaction ID
CREATE INDEX IF NOT EXISTS idx_orders_payment_reference
  ON public.orders(payment_reference)
  WHERE payment_reference IS NOT NULL;

-- Index for user order history lookups
CREATE INDEX IF NOT EXISTS idx_orders_user_created
  ON public.orders(user_id, created_at DESC);
