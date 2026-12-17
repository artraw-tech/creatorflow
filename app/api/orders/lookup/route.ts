import { NextResponse } from "next/server";
import { apiError, HttpError, readJson } from "@/lib/auth/guard";
import { lookupOrderForBuyer } from "@/lib/data/orders";
import { enforceRateLimit, orderLookupSchema } from "@/lib/api/public";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    enforceRateLimit(request, "order-lookup", 20, 60_000);
    const body = await readJson(request, orderLookupSchema);
    const result = await lookupOrderForBuyer(body.orderCode.trim().toUpperCase(), body.email);
    if (!result.ok) throw new HttpError(404, result.error);
    const { order, product, downloadUrl } = result;
    return NextResponse.json({
      ok: true,
      order: {
        orderCode: order.orderCode,
        productTitle: product.title,
        productSlug: product.slug,
        amountInr: order.amountInr,
        paymentStatus: order.paymentStatus,
        downloadExpiresAt: order.downloadExpiresAt?.toISOString() ?? null,
      },
      downloadUrl,
    });
  } catch (error) {
    return apiError(error);
  }
}
