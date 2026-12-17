import { hmacSha256Base64, verifyHmacSha256Hex } from "@/lib/crypto";

/**
 * Optional Razorpay adapter (REST API, no SDK). Disabled unless keys are set.
 * Manual UPI verification remains the zero-fee default.
 */

export function isRazorpayConfigured(): boolean {
  return Boolean(process.env.RAZORPAY_KEY_ID?.trim() && process.env.RAZORPAY_KEY_SECRET?.trim());
}

export type GatewayOrderInput = {
  orderCode: string;
  amountInr: number;
  productTitle: string;
  buyerName: string;
  buyerEmail: string;
  buyerPhone?: string | null;
  notes?: Record<string, string>;
};

export type GatewayOrderResult =
  | { ok: true; gatewayOrderId: string; amountPaise: number; keyId: string; extra?: Record<string, string> }
  | { ok: false; error: string };

export async function createRazorpayOrder(input: GatewayOrderInput): Promise<GatewayOrderResult> {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!keyId || !keySecret) return { ok: false, error: "Razorpay is not configured." };
  if (input.amountInr <= 0) return { ok: false, error: "Razorpay requires a positive amount." };
  const amountPaise = Math.round(input.amountInr * 100);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const response = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`,
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: "INR",
        receipt: input.orderCode,
        notes: {
          order_code: input.orderCode,
          product: input.productTitle.slice(0, 100),
          ...(input.notes ?? {}),
        },
      }),
      signal: controller.signal,
      cache: "no-store",
    });
    const data = (await response.json().catch(() => ({}))) as { id?: string; error?: { description?: string } };
    if (!response.ok || !data.id) {
      return { ok: false, error: data.error?.description ?? `Razorpay order failed (HTTP ${response.status}).` };
    }
    return { ok: true, gatewayOrderId: data.id, amountPaise, keyId };
  } catch {
    return { ok: false, error: "Could not reach Razorpay." };
  } finally {
    clearTimeout(timer);
  }
}

export function verifyRazorpayWebhook(rawBody: string | Buffer, signatureHeader: string | null | undefined): boolean {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
  if (!secret) return false;
  return verifyHmacSha256Hex(rawBody, signatureHeader, secret);
}

/** Checkout-handler signature: HMAC-SHA256(order_id + "|" + payment_id, key_secret). */
export function verifyRazorpayPaymentSignature(input: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  signature: string;
}): boolean {
  const secret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!secret) return false;
  const expected = hmacSha256Base64(`${input.razorpayOrderId}|${input.razorpayPaymentId}`, secret);
  const a = Buffer.from(expected);
  const b = Buffer.from(input.signature);
  return a.length === b.length && a.equals(b);
}
