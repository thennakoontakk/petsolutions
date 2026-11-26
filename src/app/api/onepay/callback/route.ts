import { NextRequest, NextResponse } from 'next/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { verifyOnePayTransaction } from '@/lib/onepay';

interface OnePayCallbackPayload {
  transaction_id?: string;
  onepay_transaction_id?: string;
  status?: number | boolean | string;
  status_message?: string;
  additional_data?: string;
  reference?: string;
}

/**
 * OnePay Server-to-Server Callback (Webhook)
 * Configure this URL in OnePay Merchant Dashboard:
 * https://www.petsolutions.lk/api/onepay/callback
 */
export async function POST(request: NextRequest) {
  try {
    const payload = (await request.json().catch(() => null)) as OnePayCallbackPayload | null;
    if (!payload) {
      return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
    }

    const transactionId = payload.onepay_transaction_id || payload.transaction_id;
    if (!transactionId) {
      return NextResponse.json({ error: 'Missing transaction_id' }, { status: 400 });
    }

    // Always verify transaction status directly with OnePay server-to-server
    const verified = await verifyOnePayTransaction(transactionId);
    const admin = createAdminSupabaseClient();

    const orderId = verified.reference || payload.additional_data || payload.reference;

    let query = admin.from('orders').select('id, user_id, payment_status');
    if (orderId) {
      query = query.eq('id', orderId);
    } else {
      query = query.eq('payment_reference', transactionId);
    }

    const { data: order, error: findError } = await query.maybeSingle();

    if (findError || !order) {
      console.warn('OnePay callback: order not found', { transactionId, orderId });
      return NextResponse.json({ received: true, matched: false });
    }

    if (verified.isPaid) {
      await admin
        .from('orders')
        .update({
          payment_status: 'paid',
          status: 'confirmed',
          payment_reference: transactionId,
          paid_at: new Date().toISOString(),
        })
        .eq('id', order.id);

      // Clear customer cart on confirmed payment
      if (order.user_id) {
        await admin.from('cart_items').delete().eq('user_id', order.user_id);
      }
    } else if (verified.isFailed && order.payment_status !== 'paid') {
      await admin
        .from('orders')
        .update({
          payment_status: 'failed',
          payment_reference: transactionId,
        })
        .eq('id', order.id);
    }

    return NextResponse.json({ received: true, paid: verified.isPaid });
  } catch (err: unknown) {
    console.error('OnePay callback error:', err);
    return NextResponse.json({ error: 'Callback processing failed' }, { status: 500 });
  }
}
