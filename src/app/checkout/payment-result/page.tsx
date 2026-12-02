'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { CheckCircle, XCircle, Clock, CreditCard, ArrowRight, RefreshCw } from 'lucide-react';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { useCart } from '@/lib/hooks/useCart';
import { formatPrice } from '@/lib/utils/formatPrice';
import { createBrowserClient } from '@/lib/supabase/client';

interface VerifiedOrder {
  id: string;
  status: string;
  payment_status: string;
  payment_method: string;
  payment_reference: string | null;
  total: number;
  subtotal: number;
  discount: number;
  shipping_address: string | null;
}

function PaymentResultContent() {
  const searchParams = useSearchParams();
  const orderId = searchParams.get('orderId');
  const { clearCart } = useCart();

  const [loading, setLoading] = useState(true);
  const [order, setOrder] = useState<VerifiedOrder | null>(null);
  const [error, setError] = useState<string | null>(null);

  const checkStatus = async () => {
    if (!orderId) {
      setError('Order reference is missing.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const supabase = createBrowserClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const headers: Record<string, string> = {};
      if (session?.access_token) {
        headers.Authorization = `Bearer ${session.access_token}`;
      }

      const res = await fetch(`/api/onepay/verify?orderId=${encodeURIComponent(orderId)}`, {
        headers,
        cache: 'no-store',
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'Could not verify payment status.');
      }
      setOrder(json.order);
      if (json.order?.payment_status === 'paid') {
        await clearCart();
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    checkStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId]);

  if (loading) {
    return (
      <div className="bg-white p-8 rounded-2xl max-w-lg mx-auto text-center space-y-4 border border-secondary-alt/40 shadow-xl">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-accent mx-auto" />
        <h2 className="font-heading font-bold text-xl text-text">Verifying Your Payment...</h2>
        <p className="text-xs text-text-muted">
          Please wait a moment while we confirm your transaction with OnePay.
        </p>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="bg-white p-8 rounded-2xl max-w-lg mx-auto text-center space-y-5 border border-secondary-alt/40 shadow-xl">
        <div className="p-4 bg-red-50 text-red-600 rounded-full w-fit mx-auto">
          <XCircle size={48} />
        </div>
        <div className="space-y-2">
          <h2 className="font-heading font-extrabold text-xl text-text">Verification Error</h2>
          <p className="text-xs text-text-muted">{error || 'Unable to find your order.'}</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
          <Link href="/orders" className="btn btn-outline text-xs py-3">
            View My Orders
          </Link>
          <Link href="/checkout" className="btn btn-primary text-xs py-3">
            Return to Checkout
          </Link>
        </div>
      </div>
    );
  }

  const isPaid = order.payment_status === 'paid';
  const isPending = order.payment_status === 'pending';

  return (
    <div className="bg-white p-8 rounded-2xl max-w-lg mx-auto text-center space-y-6 border border-secondary-alt/40 shadow-xl">
      {isPaid ? (
        <div className="p-4 bg-success-light text-success rounded-full w-fit mx-auto ring-8 ring-success-light/40">
          <CheckCircle size={52} />
        </div>
      ) : isPending ? (
        <div className="p-4 bg-amber-50 text-amber-600 rounded-full w-fit mx-auto ring-8 ring-amber-50/60">
          <Clock size={52} />
        </div>
      ) : (
        <div className="p-4 bg-red-50 text-red-600 rounded-full w-fit mx-auto ring-8 ring-red-50/60">
          <XCircle size={52} />
        </div>
      )}

      <div className="space-y-2">
        <h2 className="font-heading font-extrabold text-2xl text-text">
          {isPaid
            ? 'Payment Successful!'
            : isPending
            ? 'Payment Confirmation Pending'
            : 'Payment Not Completed'}
        </h2>
        <p className="text-xs text-text-muted">
          Order Reference:{' '}
          <span className="font-mono font-bold text-accent">
            #{order.id.slice(0, 8).toUpperCase()}
          </span>
        </p>
      </div>

      <div className="bg-[#FAF8F5] p-4 rounded-xl text-left text-xs space-y-2.5 border border-secondary/50">
        <div className="flex justify-between border-b border-secondary-alt/20 pb-2">
          <span className="text-text-muted">Payment Method:</span>
          <span className="font-bold text-text flex items-center gap-1.5">
            <CreditCard size={14} className="text-accent" /> Online Card (OnePay)
          </span>
        </div>
        <div className="flex justify-between border-b border-secondary-alt/20 pb-2">
          <span className="text-text-muted">Payment Status:</span>
          <span
            className={`font-bold uppercase text-[10px] px-2 py-0.5 rounded-full ${
              isPaid
                ? 'bg-emerald-100 text-emerald-800'
                : isPending
                ? 'bg-amber-100 text-amber-800'
                : 'bg-red-100 text-red-800'
            }`}
          >
            {order.payment_status}
          </span>
        </div>
        <div className="flex justify-between border-b border-secondary-alt/20 pb-2">
          <span className="text-text-muted">Total Amount:</span>
          <span className="font-extrabold text-accent text-sm">{formatPrice(order.total)}</span>
        </div>
        {order.payment_reference && (
          <div className="flex justify-between pt-0.5">
            <span className="text-text-muted">Gateway Ref:</span>
            <span className="font-mono text-[11px] text-text">{order.payment_reference}</span>
          </div>
        )}
      </div>

      <div className="pt-2 w-full grid grid-cols-1 sm:grid-cols-2 gap-3">
        {isPending ? (
          <button
            type="button"
            onClick={checkStatus}
            className="btn btn-outline text-xs w-full py-3 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <RefreshCw size={14} /> Refresh Status
          </button>
        ) : !isPaid ? (
          <Link href="/checkout" className="btn btn-outline text-xs w-full py-3">
            Try Payment Again
          </Link>
        ) : (
          <Link href="/products" className="btn btn-outline text-xs w-full py-3">
            Continue Shopping
          </Link>
        )}

        <Link
          href="/orders"
          className="btn btn-primary text-xs w-full py-3 flex items-center justify-center gap-1.5"
        >
          Track My Order <ArrowRight size={14} />
        </Link>
      </div>
    </div>
  );
}

export default function PaymentResultPage() {
  return (
    <>
      <Header />
      <main className="min-h-[80vh] flex items-center justify-center py-12 px-4 bg-[#FEFCF3]">
        <Suspense
          fallback={
            <div className="bg-white p-8 rounded-2xl max-w-lg mx-auto text-center border border-secondary-alt/40 shadow-xl">
              <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-accent mx-auto" />
            </div>
          }
        >
          <PaymentResultContent />
        </Suspense>
      </main>
      <Footer />
    </>
  );
}
