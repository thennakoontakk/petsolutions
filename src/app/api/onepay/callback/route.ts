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

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TXN_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

/**
 * OnePay Server-to-Server Callback (Webhook)
 * Configure this URL in OnePay Merchant Dashboard:
 * https://www.petsolutions.lk/api/onepay/callback
 */
export async function POST(request: NextRequest) {
  try {
    const payload = (await request.json().catch(() => null)) as OnePayCallbackPayload | null;
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
    }

    const rawTransactionId = payload.onepay_transaction_id || payload.transaction_id;
    const transactionId =
      typeof rawTransactionId === 'string' ? rawTransactionId.trim() : '';
    if (!transactionId || !TXN_ID_REGEX.test(transactionId)) {
      return NextResponse.json({ error: 'Invalid or missing transaction_id' }, { status: 400 });
    }

    // Always verify transaction status directly with OnePay server-to-server
    const verified = await verifyOnePayTransaction(transactionId);
    const admin = createAdminSupabaseClient();

    // Prefer the authoritative reference returned by OnePay's server-to-server check
    const candidateOrderId =
      verified.reference || payload.additional_data || payload.reference;
    const validOrderId =
      typeof candidateOrderId === 'string' && UUID_REGEX.test(candidateOrderId.trim())
        ? candidateOrderId.trim()
        : null;

    let query = admin.from('orders').select('id, user_id, payment_status, total');
    if (validOrderId) {
      query = query.eq('id', validOrderId);
    } else {
      query = query.eq('payment_reference', transactionId);
    }

    const { data: order, error: findError } = await query.maybeSingle();

    if (findError || !order) {
      console.warn('OnePay callback: order not found', { transactionId, orderId: validOrderId });
      return NextResponse.json({ received: true, matched: false });
    }

    if (order.payment_status === 'paid') {
      return NextResponse.json({ received: true, paid: true });
    }

    if (verified.isPaid) {
      if (
        verified.amount !== undefined &&
        Math.abs(verified.amount - Number(order.total)) > 1
      ) {
        console.error('OnePay callback: amount mismatch', {
          orderId: order.id,
          expected: order.total,
          received: verified.amount,
        });
        return NextResponse.json({ error: 'Payment amount mismatch' }, { status: 400 });
      }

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
    } else if (verified.isFailed) {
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
