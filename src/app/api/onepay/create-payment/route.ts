import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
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
  clientDeals?: Record<
    string,
    {
      applied_deal_price?: number | null;
      deal_type?: string | null;
      deal_label?: string | null;
    }
  >;
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Please sign in to place an online payment order.' },
        { status: 401 }
      );
    }

    const body = (await request.json()) as CreatePaymentBody;
    const name = (body.name || '').trim();
    const phone = (body.phone || '').trim();
    const address = (body.address || '').trim();
    const email = (body.email || user.email || '').trim();
    const notes = (body.notes || '').trim();

    if (name.length < 3 || phone.replace(/[^\d]/g, '').length < 9 || address.length < 8) {
      return NextResponse.json(
        { error: 'Invalid shipping details provided.' },
        { status: 400 }
      );
    }

    // Fetch authoritative cart items and current DB prices
    const { data: cartRows, error: cartError } = await supabase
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
    const { data: activeOffers } = await supabase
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

    const preparedItems = (cartRows as unknown as CartItem[]).map((row) => {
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

    const admin = createAdminSupabaseClient();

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
    const origin =
      process.env.NEXT_PUBLIC_SITE_URL ||
      request.headers.get('origin') ||
      `https://${request.headers.get('host')}`;

    const redirectUrl = `${origin.replace(/\/$/, '')}/checkout/payment-result?orderId=${orderData.id}`;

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
      await admin
        .from('orders')
        .update({ payment_status: 'failed', status: 'cancelled' })
        .eq('id', orderData.id);

      const message =
        gatewayErr instanceof Error
          ? gatewayErr.message
          : 'Failed to connect to OnePay payment gateway.';
      return NextResponse.json({ error: message }, { status: 502 });
    }
  } catch (err: unknown) {
    console.error('OnePay create-payment error:', err);
    const message = err instanceof Error ? err.message : 'Internal server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
