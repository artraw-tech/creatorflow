import { NextResponse } from "next/server";
import { apiError, HttpError, readJson } from "@/lib/auth/guard";
import { checkoutUtrSchema } from "@/lib/validation/schemas";
import { submitOrderUtr } from "@/lib/data/orders";
import { enforceRateLimit } from "@/lib/api/public";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    enforceRateLimit(request, "checkout-utr", 15, 60_000);
    const body = await readJson(request, checkoutUtrSchema);
    const result = await submitOrderUtr({
      orderCode: body.orderCode.trim().toUpperCase(),
      email: body.email,
      utr: body.utr.trim(),
    });
    if (!result.ok) throw new HttpError(400, result.error);
    return NextResponse.json({ ok: true, orderCode: result.order.orderCode, paymentStatus: result.order.paymentStatus });
  } catch (error) {
    return apiError(error);
  }
}
