import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { createOnePayCheckoutLink } from '@/lib/onepay';
import { calculateLineItemPricing } from '@/lib/utils/dealPricing';
import type { CartItem } from '@/lib/types';

interface CreatePaymentBody {
  name: string;
  email?: string;
  phone: string;
  address: string;
  notes?: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function resolveSafeOrigin(request: NextRequest): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) {
    try {
      const parsed = new URL(configured);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.origin;
      }
    } catch {
      // Ignore invalid env URL and fall through
    }
  }

  const reqOrigin = request.nextUrl.origin;
  try {
    const parsed = new URL(reqOrigin);
    const host = parsed.hostname.toLowerCase();
    const isAllowed =
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === 'petsolutions.lk' ||
      host.endsWith('.petsolutions.lk') ||
      host.endsWith('.vercel.app');
    if (isAllowed && (parsed.protocol === 'https:' || parsed.protocol === 'http:')) {
      return parsed.origin;
    }
  } catch {
    // Fall through to canonical domain
  }

  return 'https://www.petsolutions.lk';
}

export async function POST(request: NextRequest) {
  try {
    const { user, error: authError } = await getAuthenticatedUser(request);

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Please sign in to place an online payment order.' },
        { status: 401 }
      );
    }

    const rawBody = await request.json().catch(() => null);
    if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
      return NextResponse.json(
        { error: 'Invalid request body.' },
        { status: 400 }
      );
    }

    const body = rawBody as Partial<CreatePaymentBody>;
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
    const address = typeof body.address === 'string' ? body.address.trim() : '';
    const rawEmail = typeof body.email === 'string' ? body.email.trim() : '';
    const email = rawEmail || (user.email || '').trim();
    const notes = typeof body.notes === 'string' ? body.notes.trim() : '';

    const phoneDigits = phone.replace(/[^\d]/g, '');
    if (
      name.length < 3 ||
      name.length > 120 ||
      phoneDigits.length < 9 ||
      phoneDigits.length > 15 ||
      address.length < 8 ||
      address.length > 500 ||
      notes.length > 1000
    ) {
      return NextResponse.json(
        { error: 'Invalid shipping details provided.' },
        { status: 400 }
      );
    }

    if (email && (email.length > 254 || !EMAIL_REGEX.test(email))) {
      return NextResponse.json(
        { error: 'Invalid email address provided.' },
        { status: 400 }
      );
    }

    const admin = createAdminSupabaseClient();

    // Fetch authoritative cart items and current DB prices
    const { data: cartRows, error: cartError } = await admin
      .from('cart_items')
      .select(
        `
        id,
        user_id,
        variant_id,
        quantity,
        created_at,
        variant:product_variants (
          id,
          product_id,
          size_label,
          price,
          stock,
          product:products (
            id,
            name
          )
        )
      `
      )
      .eq('user_id', user.id);

    if (cartError) {
      throw cartError;
    }

    if (!cartRows || cartRows.length === 0) {
      return NextResponse.json(
        { error: 'Your cart is empty.' },
        { status: 400 }
      );
    }

    // Fetch active offers from DB so deal pricing is verified server-side
    const { data: activeOffers } = await admin
      .from('offers')
      .select('product_id, offer_label, deal_price, is_active')
      .eq('is_active', true);

    const offerByProduct = new Map<
      string,
      { offer_label?: string | null; deal_price?: number | null }
    >();
    for (const offer of activeOffers || []) {
      if (offer.product_id) {
        offerByProduct.set(offer.product_id, offer);
      }
    }

    let subtotal = 0;
    let promotionalDiscount = 0;

    const typedCartRows = cartRows as unknown as CartItem[];
    for (const row of typedCartRows) {
      if (!row.variant || !Number.isInteger(row.quantity) || row.quantity <= 0) {
        return NextResponse.json(
          { error: 'Cart contains an invalid item or quantity.' },
          { status: 400 }
        );
      }
      if (typeof row.variant.stock === 'number' && row.variant.stock < row.quantity) {
        return NextResponse.json(
          {
            error: `Insufficient stock for ${row.variant.product?.name || 'selected item'}.`,
          },
          { status: 400 }
        );
      }
    }

    const preparedItems = typedCartRows.map((row) => {
      const productId = row.variant?.product?.id;
      const activeOffer = productId ? offerByProduct.get(productId) : undefined;

      const hydratedItem: CartItem = {
        ...row,
        applied_deal_price: activeOffer?.deal_price ?? undefined,
        deal_label: activeOffer?.offer_label ?? undefined,
      };

      const pricing = calculateLineItemPricing(hydratedItem);
      subtotal += pricing.grossLineTotal;
      promotionalDiscount += pricing.lineDiscount;

      return {
        product_id: productId || null,
        variant_id: row.variant_id,
        product_name: row.variant?.product?.name || 'Product',
        variant_label: row.variant?.size_label || 'Default Size',
        quantity: row.quantity,
        unit_price: pricing.unitEffectivePrice,
        deal_label: pricing.dealTag || null,
      };
    });

    const finalSubtotal = Math.max(0, subtotal - promotionalDiscount);
    const deliveryFee = finalSubtotal >= 10000 ? 0 : 450;
    const finalTotal = Math.max(0, finalSubtotal + deliveryFee);

    if (finalTotal <= 0) {
      return NextResponse.json(
        { error: 'Order total must be greater than LKR 0.00.' },
        { status: 400 }
      );
    }

    // 1. Create pending card order
    const { data: orderData, error: orderError } = await admin
      .from('orders')
      .insert({
        user_id: user.id,
        status: 'pending',
        payment_method: 'card',
        payment_status: 'pending',
        subtotal,
        discount: promotionalDiscount,
        total: finalTotal,
        customer_name: name,
        customer_email: email || null,
        customer_phone: phone,
        shipping_address: address,
        notes: notes || null,
      })
      .select()
      .single();

    if (orderError || !orderData) {
      throw orderError || new Error('Failed to create order record.');
    }

    // 2. Insert order_items
    const { error: itemsError } = await admin.from('order_items').insert(
      preparedItems.map((item) => ({
        ...item,
        order_id: orderData.id,
      }))
    );

    if (itemsError) {
      await admin.from('orders').delete().eq('id', orderData.id);
      throw itemsError;
    }

    // 3. Request OnePay checkout link
    const origin = resolveSafeOrigin(request);
    const redirectUrl = `${origin}/checkout/payment-result?orderId=${orderData.id}`;

    try {
      const onePaySession = await createOnePayCheckoutLink({
        orderId: orderData.id,
        amount: finalTotal,
        currency: 'LKR',
        customerName: name,
        customerEmail: email || null,
        customerPhone: phone,
        redirectUrl,
      });

      if (onePaySession.onepayTransactionId) {
        await admin
          .from('orders')
          .update({ payment_reference: onePaySession.onepayTransactionId })
          .eq('id', orderData.id);
      }

      return NextResponse.json({
        orderId: orderData.id,
        redirectUrl: onePaySession.redirectUrl,
      });
    } catch (gatewayErr: unknown) {
      console.error('OnePay gateway error:', gatewayErr);
      await admin
        .from('orders')
        .update({ payment_status: 'failed', status: 'cancelled' })
        .eq('id', orderData.id);

      const gatewayMsg =
        gatewayErr instanceof Error && gatewayErr.message
          ? gatewayErr.message
          : 'Failed to connect to OnePay payment gateway. Please try again.';

      return NextResponse.json(
        { error: gatewayMsg },
        { status: 502 }
      );
    }
  } catch (err: unknown) {
    console.error('OnePay create-payment error:', err);
    return NextResponse.json(
      { error: 'Unable to initialize payment. Please try again.' },
      { status: 500 }
    );
  }
}
