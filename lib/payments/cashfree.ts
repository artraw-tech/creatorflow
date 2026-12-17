import { hmacSha256Base64, safeEqual } from "@/lib/crypto";
import type { GatewayOrderInput, GatewayOrderResult } from "@/lib/payments/razorpay";

/**
 * Optional Cashfree Payments adapter (PG API v2023-08-01, REST, no SDK).
 * Disabled unless CASHFREE_APP_ID + CASHFREE_SECRET_KEY are set.
 */

export function isCashfreeConfigured(): boolean {
  return Boolean(process.env.CASHFREE_APP_ID?.trim() && process.env.CASHFREE_SECRET_KEY?.trim());
}

function cashfreeBase(): string {
  return process.env.CASHFREE_ENV?.trim().toLowerCase() === "production"
    ? "https://api.cashfree.com/pg"
    : "https://sandbox.cashfree.com/pg";
}

export async function createCashfreeOrder(
  input: GatewayOrderInput & { returnUrl: string },
): Promise<GatewayOrderResult> {
  const appId = process.env.CASHFREE_APP_ID?.trim();
  const secret = process.env.CASHFREE_SECRET_KEY?.trim();
  if (!appId || !secret) return { ok: false, error: "Cashfree is not configured." };
  if (input.amountInr <= 0) return { ok: false, error: "Cashfree requires a positive amount." };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const response = await fetch(`${cashfreeBase()}/orders`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-client-id": appId,
        "x-client-secret": secret,
        "x-api-version": "2023-08-01",
      },
      body: JSON.stringify({
        order_id: input.orderCode,
        order_amount: input.amountInr,
        order_currency: "INR",
        customer_details: {
          customer_id: input.buyerEmail.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 45),
          customer_name: input.buyerName.slice(0, 80),
          customer_email: input.buyerEmail,
          customer_phone: input.buyerPhone?.replace(/\D/g, "").slice(-10) || "9999999999",
        },
        order_meta: { return_url: input.returnUrl },
        order_note: input.productTitle.slice(0, 100),
      }),
      signal: controller.signal,
      cache: "no-store",
    });
    const data = (await response.json().catch(() => ({}))) as {
      order_id?: string;
      payment_session_id?: string;
      cf_order_id?: string;
      message?: string;
    };
    if (!response.ok || !data.payment_session_id) {
      return { ok: false, error: data.message ?? `Cashfree order failed (HTTP ${response.status}).` };
    }
    return {
      ok: true,
      gatewayOrderId: data.order_id ?? input.orderCode,
      amountPaise: Math.round(input.amountInr * 100),
      keyId: appId,
      extra: { paymentSessionId: data.payment_session_id },
    };
  } catch {
    return { ok: false, error: "Could not reach Cashfree." };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Cashfree webhook signature = base64(HMAC-SHA256(timestamp + rawBody, secretKey)).
 * Headers: x-webhook-signature, x-webhook-timestamp.
 */
export function verifyCashfreeWebhook(
  rawBody: string | Buffer,
  signatureHeader: string | null | undefined,
  timestampHeader: string | null | undefined,
): boolean {
  const secret = process.env.CASHFREE_WEBHOOK_SECRET?.trim() || process.env.CASHFREE_SECRET_KEY?.trim();
  if (!secret || !signatureHeader || !timestampHeader) return false;
  const body = typeof rawBody === "string" ? rawBody : rawBody.toString("utf8");
  const expected = hmacSha256Base64(`${timestampHeader}${body}`, secret);
  return safeEqual(expected, signatureHeader);
}
