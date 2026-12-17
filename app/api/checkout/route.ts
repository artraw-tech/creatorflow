import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { apiError, HttpError, readJson } from "@/lib/auth/guard";
import { checkoutCreateSchema } from "@/lib/validation/schemas";
import { verifyTurnstile } from "@/lib/turnstile";
import { createOrder, fulfillFreeOrder } from "@/lib/data/orders";
import { getPublishedProductBySlug } from "@/lib/data/products";
import { getDefaultProfile } from "@/lib/data/profile";
import { getCheckoutConfig } from "@/lib/data/settings";
import { captureLead } from "@/lib/data/leads";
import { buildProductInquiryMessage, buildUpiNote, buildUpiUri, buildWhatsappUrl, isValidUpiId } from "@/lib/upi";
import { sendN8nEvent } from "@/lib/n8n";
import { siteConfig } from "@/lib/config";
import { isValidPhone } from "@/lib/utils";
import { enforceRateLimit, requestIp } from "@/lib/api/public";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    enforceRateLimit(request, "checkout", 12, 60_000);
    const body = await readJson(request, checkoutCreateSchema);
    const turnstile = await verifyTurnstile(body.turnstileToken, requestIp(request));
    if (!turnstile.ok) throw new HttpError(403, turnstile.error ?? "Verification failed.");

    const profile = await getDefaultProfile();
    if (!profile) throw new HttpError(503, "Store is not configured yet.");
    const product = await getPublishedProductBySlug(profile.id, body.productSlug);
    if (!product) throw new HttpError(404, "This product is not available right now.");

    const phone = body.phone?.trim() ?? "";
    if (phone && !isValidPhone(phone)) throw new HttpError(422, "Enter a valid WhatsApp number with country code.");
    const buyerName = body.name.trim().slice(0, 80);
    const buyerEmail = body.email.trim().toLowerCase();

    const { lead } = await captureLead({
      profileId: profile.id,
      name: buyerName,
      email: buyerEmail,
      phone: phone || null,
      source: "store",
      sourceRefId: product.id,
      tags: ["store", product.slug],
    });

    const isFree = product.isFree || product.priceInr <= 0;

    if (isFree) {
      const result = await fulfillFreeOrder({
        product,
        buyerName,
        buyerEmail,
        buyerPhone: phone || null,
      });
      void sendN8nEvent(profile.id, "order.free_fulfilled", {
        orderCode: result.order.orderCode,
        leadId: lead.id,
        productTitle: product.title,
        productSlug: product.slug,
        buyerName,
        buyerEmail,
      }).catch(() => undefined);
      return NextResponse.json({
        ok: true,
        mode: "free" as const,
        orderCode: result.order.orderCode,
        downloadUrl: result.downloadUrl,
        emailSent: result.emailSent,
      });
    }

    const config = await getCheckoutConfig(profile.id);
    const upiReady = isValidUpiId(config.upiId);
    const whatsappReady = config.whatsappNumber.replace(/\D/g, "").length >= 10;

    const wantsWhatsapp = body.method === "whatsapp" || (body.method === "auto" && !upiReady);
    if (wantsWhatsapp) {
      if (!whatsappReady) throw new HttpError(503, "Checkout is not configured yet. Please try again later.");
      const order = await createOrder({
        productId: product.id,
        buyerName,
        buyerEmail,
        buyerPhone: phone || null,
        amountInr: product.priceInr,
        paymentMethod: "whatsapp_cod",
        paymentStatus: "pending",
      });
      const message = buildProductInquiryMessage({
        productTitle: product.title,
        priceInr: product.priceInr,
        orderCode: order.orderCode,
      });
      const whatsappUrl = buildWhatsappUrl(config.whatsappNumber, message);
      return NextResponse.json({
        ok: true,
        mode: "whatsapp" as const,
        orderCode: order.orderCode,
        amountInr: product.priceInr,
        whatsappUrl,
      });
    }

    if (!upiReady) throw new HttpError(503, "UPI payments are not configured yet. Please try again later.");

    const order = await createOrder({
      productId: product.id,
      buyerName,
      buyerEmail,
      buyerPhone: phone || null,
      amountInr: product.priceInr,
      paymentMethod: "upi_manual",
      paymentStatus: "pending",
    });
    const payeeName = config.upiPayeeName.trim() || siteConfig.brandName;
    const upiUri = buildUpiUri({
      payeeVpa: config.upiId,
      payeeName,
      amountInr: product.priceInr,
      note: buildUpiNote(order.orderCode, product.title),
      transactionRef: order.orderCode,
    });
    const qrDataUrl = await QRCode.toDataURL(upiUri, {
      errorCorrectionLevel: "M",
      margin: 1,
      width: 480,
      color: { dark: "#09090c", light: "#ffffff" },
    });

    return NextResponse.json({
      ok: true,
      mode: "upi" as const,
      orderCode: order.orderCode,
      amountInr: product.priceInr,
      upiUri,
      qrDataUrl,
      upiId: config.upiId,
      payeeName,
    });
  } catch (error) {
    return apiError(error);
  }
}
