import crypto from 'crypto';

const ONEPAY_BASE_URL = 'https://api.onepay.lk';

function getOnePayConfig() {
  const appId = process.env.ONEPAY_APP_ID?.trim();
  const appToken = process.env.ONEPAY_APP_TOKEN?.trim();
  const hashSalt = process.env.ONEPAY_HASH_SALT?.trim();

  if (!appId || !appToken || !hashSalt) {
    throw new Error(
      'Missing OnePay configuration. Ensure ONEPAY_APP_ID, ONEPAY_APP_TOKEN, and ONEPAY_HASH_SALT are set.'
    );
  }

  return { appId, appToken, hashSalt };
}

/**
 * Generates SHA-256 hash required by OnePay v3:
 * SHA256(app_id + currency + amount(2 decimals) + hash_salt)
 */
export function generateOnePayHash(amount: number, currency = 'LKR'): string {
  const { appId, hashSalt } = getOnePayConfig();
  const formattedAmount = amount.toFixed(2);
  const raw = `${appId}${currency}${formattedAmount}${hashSalt}`;
  return crypto.createHash('sha256').update(raw).digest('hex');
}

/**
 * Normalizes Sri Lankan phone numbers into E.164 format (+94XXXXXXXXX).
 */
export function normalizeSriLankaPhone(phone: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  if (digits.startsWith('94') && digits.length >= 11) {
    return `+${digits}`;
  }
  if (digits.startsWith('0') && digits.length === 10) {
    return `+94${digits.slice(1)}`;
  }
  if (digits.length === 9) {
    return `+94${digits}`;
  }
  return `+${digits}`;
}

export interface CreateOnePayLinkInput {
  orderId: string;
  amount: number;
  currency?: string;
  customerName: string;
  customerEmail?: string | null;
  customerPhone: string;
  redirectUrl: string;
}

export interface CreateOnePayLinkResult {
  redirectUrl: string;
  onepayTransactionId: string;
}

/**
 * Calls OnePay v3 Checkout Link API to initialize a payment session.
 */
export async function createOnePayCheckoutLink(
  input: CreateOnePayLinkInput
): Promise<CreateOnePayLinkResult> {
  const { appId, appToken } = getOnePayConfig();
  const currency = input.currency || 'LKR';
  const amount = Number(input.amount.toFixed(2));
  const hash = generateOnePayHash(amount, currency);

  const nameParts = input.customerName.trim().split(/\s+/);
  const firstName = nameParts[0] || 'Customer';
  const lastName = nameParts.slice(1).join(' ') || 'PetSolutions';

  const payload = {
    app_id: appId,
    amount,
    currency,
    hash,
    reference: input.orderId,
    customer_first_name: firstName,
    customer_last_name: lastName,
    customer_phone_number: normalizeSriLankaPhone(input.customerPhone),
    customer_email: input.customerEmail || 'orders@petsolutions.lk',
    transaction_redirect_url: input.redirectUrl,
    additional_data: input.orderId,
  };

  const response = await fetch(`${ONEPAY_BASE_URL}/v3/checkout/link/`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: appToken,
    },
    body: JSON.stringify(payload),
    cache: 'no-store',
  });

  const json = await response.json().catch(() => null);

  if (!response.ok || !json?.data?.redirect_url) {
    const errMsg = json?.message || `OnePay checkout link failed (HTTP ${response.status})`;
    throw new Error(errMsg);
  }

  return {
    redirectUrl: json.data.redirect_url,
    onepayTransactionId:
      json.data.onepay_transaction_id || json.data.ipg_transaction_id || '',
  };
}

export interface VerifyOnePayResult {
  isPaid: boolean;
  isFailed: boolean;
  rawStatus: unknown;
  onepayTransactionId: string;
  reference?: string;
  amount?: number;
}

/**
 * Verifies a OnePay transaction server-to-server via /v3/transaction/status/.
 */
export async function verifyOnePayTransaction(
  onepayTransactionId: string
): Promise<VerifyOnePayResult> {
  const { appId, appToken } = getOnePayConfig();

  const response = await fetch(`${ONEPAY_BASE_URL}/v3/transaction/status/`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: appToken,
    },
    body: JSON.stringify({
      app_id: appId,
      onepay_transaction_id: onepayTransactionId,
    }),
    cache: 'no-store',
  });

  const json = await response.json().catch(() => null);

  if (!response.ok || !json) {
    throw new Error(json?.message || `OnePay status check failed (HTTP ${response.status})`);
  }

  const data = json.data ?? {};
  const paymentStatus = data.status ?? json.payment_status;
  const isPaid =
    paymentStatus === true ||
    paymentStatus === 1 ||
    String(paymentStatus).toUpperCase() === 'SUCCESS' ||
    String(paymentStatus).toUpperCase() === 'PAID';

  const isFailed =
    paymentStatus === false ||
    paymentStatus === 0 ||
    paymentStatus === -1 ||
    String(paymentStatus).toUpperCase() === 'FAILED' ||
    String(paymentStatus).toUpperCase() === 'CANCELLED';

  return {
    isPaid,
    isFailed,
    rawStatus: paymentStatus,
    onepayTransactionId: data.onepay_transaction_id || onepayTransactionId,
    reference: data.reference || data.order_id,
    amount: data.amount ? Number(data.amount) : undefined,
  };
}
