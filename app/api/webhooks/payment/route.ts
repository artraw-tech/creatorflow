import { NextResponse } from "next/server";
import { getOrderByCode, approveOrder } from "@/lib/data/orders";
import { verifyRazorpayWebhook } from "@/lib/payments/razorpay";
import { verifyCashfreeWebhook } from "@/lib/payments/cashfree";
import { enforceRateLimit } from "@/lib/api/public";

export const runtime = "nodejs";

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function findOrderCode(payload: Record<string, unknown>): string | null {
  const candidates: unknown[] = [];
  const payment = asRecord(asRecord(payload.payload)?.payment);
  const paymentEntity = asRecord(payment?.entity);
  const order = asRecord(asRecord(payload.payload)?.order);
  const orderEntity = asRecord(order?.entity);
  const notes = asRecord(paymentEntity?.notes);
  const orderNotes = asRecord(orderEntity?.notes);
  candidates.push(orderEntity?.receipt, notes?.order_code, orderNotes?.order_code, paymentEntity?.receipt);
  const data = asRecord(payload.data);
  const cfOrder = asRecord(data?.order);
  const cfOrderTags = asRecord(cfOrder?.order_tags);
  candidates.push(cfOrder?.order_id, cfOrderTags?.order_code);
  for (const candidate of candidates) {
    if (typeof candidate === "string" && /^CF-[A-Z0-9]{6,}$/i.test(candidate.trim())) {
      return candidate.trim().toUpperCase();
    }
  }
  return null;
}

/**
 * Optional paid-gateway webhook receiver for Razorpay / Cashfree adapters.
 * Configure the same URL in the gateway dashboard (or use ?provider=razorpay).
 */
export async function POST(request: Request) {
  try {
    enforceRateLimit(request, "payment-webhook", 120, 60_000);
    const raw = await request.text();
    const url = new URL(request.url);
    const forced = url.searchParams.get("provider")?.toLowerCase();
    const razorpaySig = request.headers.get("x-razorpay-signature");
    const cashfreeSig = request.headers.get("x-webhook-signature");
    const cashfreeTs = request.headers.get("x-webhook-timestamp");

    let verified = false;
    let provider: "razorpay" | "cashfree" | null = null;
    if ((forced === "razorpay" || !forced) && razorpaySig) {
      verified = verifyRazorpayWebhook(raw, razorpaySig);
      provider = "razorpay";
    } else if ((forced === "cashfree" || !forced) && cashfreeSig) {
      verified = verifyCashfreeWebhook(raw, cashfreeSig, cashfreeTs);
      provider = "cashfree";
    }
    if (!verified) {
      return NextResponse.json({ ok: false, error: "Invalid payment webhook signature." }, { status: 401 });
    }

    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ ok: false, error: "Invalid JSON." }, { status: 400 });
    }

    const event = typeof payload.event === "string" ? payload.event : "";
    const payment = asRecord(asRecord(payload.payload)?.payment);
    const paymentEntity = asRecord(payment?.entity);
    const cfData = asRecord(payload.data);
    const cfPayment = asRecord(cfData?.payment);
    const cfStatus = typeof (cfPayment?.payment_status ?? cfData?.payment_status) === "string"
      ? String(cfPayment?.payment_status ?? cfData?.payment_status)
      : "";

    const isCaptured =
      provider === "razorpay"
        ? event === "payment.captured" || event === "order.paid" || paymentEntity?.status === "captured"
        : cfStatus.toUpperCase() === "SUCCESS" || (event.toLowerCase().includes("payment") && event.toLowerCase().includes("success"));

    const orderCode = findOrderCode(payload);
    if (!orderCode) {
      return NextResponse.json({ ok: true, ignored: true, reason: "No matching order code in payload." });
    }
    const order = await getOrderByCode(orderCode);
    if (!order) return NextResponse.json({ ok: true, ignored: true, reason: "Order not found." });
    if (!isCaptured) return NextResponse.json({ ok: true, ignored: true, reason: `Event "${event || cfStatus}" is not a captured payment.` });

    const result = await approveOrder(order.id, undefined, { skipEmail: false });
    return NextResponse.json({ ok: true, orderCode: result.order.orderCode, alreadyPaid: result.alreadyPaid, provider });
  } catch (error) {
    console.error("[webhook/payment] error:", error instanceof Error ? error.message : error);
    return NextResponse.json({ ok: false, error: "Could not process payment webhook." }, { status: 500 });
  }
}
