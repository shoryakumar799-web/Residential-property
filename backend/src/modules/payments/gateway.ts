import { randomBytes } from 'node:crypto';
import { env } from '../../config/env';
import { hmacHex, safeEqualHex } from '../../lib/crypto';
import { AppError } from '../../lib/errors';

/**
 * Payment gateway boundary (Razorpay-compatible).
 *  - createOrder: server-to-server, amount is decided by OUR database, never by the client.
 *  - verifyCheckoutSignature: proves the browser callback came from the gateway (HMAC with our key secret).
 *  - verifyWebhookSignature: proves a webhook came from the gateway (HMAC of the RAW body with the webhook secret).
 * The "mock" provider creates fake order ids but uses the SAME signature checks, so tests exercise the real verification path.
 */
export async function createOrder(args: { amountPaise: number; receipt: string }): Promise<{ orderId: string }> {
  if (env.PAYMENT_PROVIDER === 'mock') return { orderId: `order_mock_${randomBytes(9).toString('hex')}` };
  const auth = Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString('base64');
  const r = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ amount: args.amountPaise, currency: 'INR', receipt: args.receipt }),
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  if (!r || !r.ok) throw new AppError(502, 'PAYMENT_GATEWAY_ERROR', 'Could not create payment order, please try again');
  const body = (await r.json()) as { id?: string };
  if (!body.id) throw new AppError(502, 'PAYMENT_GATEWAY_ERROR', 'Unexpected gateway response');
  return { orderId: body.id };
}

export const checkoutSignature = (orderId: string, paymentId: string) => hmacHex(env.RAZORPAY_KEY_SECRET, `${orderId}|${paymentId}`);
export const verifyCheckoutSignature = (orderId: string, paymentId: string, sig: string) => safeEqualHex(checkoutSignature(orderId, paymentId), sig);
export const webhookSignature = (raw: Buffer | string) => hmacHex(env.RAZORPAY_WEBHOOK_SECRET, raw);
export const verifyWebhookSignature = (raw: Buffer, sig: string) => safeEqualHex(webhookSignature(raw), sig);
export const publicKeyId = () => env.RAZORPAY_KEY_ID;
