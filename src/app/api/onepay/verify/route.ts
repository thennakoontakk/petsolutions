import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { verifyOnePayTransaction } from '@/lib/onepay';

/**
 * Verifies payment status for an order belonging to the authenticated user.
 * Called by /checkout/payment-result after OnePay redirects the customer back.
 */
export async function GET(request: NextRequest) {
  try {
    const orderId = request.nextUrl.searchParams.get('orderId');
    if (!orderId) {
      return NextResponse.json({ error: 'Missing orderId' }, { status: 400 });
    }

    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const admin = createAdminSupabaseClient();
    const { data: order, error: orderError } = await admin
      .from('orders')
      .select('id, user_id, status, payment_status, payment_method, payment_reference, total, subtotal, discount, shipping_address')
      .eq('id', orderId)
      .eq('user_id', user.id)
      .maybeSingle();

    if (orderError || !order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    // If still pending and we have a OnePay transaction reference, poll OnePay once
    if (order.payment_status === 'pending' && order.payment_reference) {
      try {
        const verified = await verifyOnePayTransaction(order.payment_reference);
        if (verified.isPaid) {
          await admin
            .from('orders')
            .update({
              payment_status: 'paid',
              status: 'confirmed',
              paid_at: new Date().toISOString(),
            })
            .eq('id', order.id);

          await admin.from('cart_items').delete().eq('user_id', user.id);

          order.payment_status = 'paid';
          order.status = 'confirmed';
        } else if (verified.isFailed) {
          await admin
            .from('orders')
            .update({ payment_status: 'failed' })
            .eq('id', order.id);

          order.payment_status = 'failed';
        }
      } catch (verifyErr) {
        console.warn('OnePay verify fallback error:', verifyErr);
      }
    }

    return NextResponse.json({ order });
  } catch (err: unknown) {
    console.error('OnePay verify endpoint error:', err);
    return NextResponse.json({ error: 'Verification failed' }, { status: 500 });
  }
}
