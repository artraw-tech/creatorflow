import { NextResponse } from "next/server";
import { apiError, domain, HttpError, readJson, requireAdminProfile } from "@/lib/auth/guard";
import { productUpsertSchema } from "@/lib/validation/schemas";
import { encodeDeliveryPayload, getProductById, upsertProduct } from "@/lib/data/products";
import { safeHttpUrl } from "@/lib/safe";

export const runtime = "nodejs";

/** Create or update a product. */
export async function POST(request: Request) {
  try {
    const profile = await requireAdminProfile();
    const input = await readJson(request, productUpsertSchema);

    const existing = input.id ? await getProductById(input.id) : null;
    if (input.id && (!existing || existing.profileId !== profile.id)) {
      throw new HttpError(404, "Product not found.");
    }

    const isFree = input.isFree || input.priceInr === 0;
    const priceInr = isFree ? 0 : input.priceInr;
    const payloadRaw = input.deliveryPayload.trim();
    const note = input.deliveryNote?.trim() || undefined;
    const filename = input.deliveryFilename?.trim() || undefined;

    // When editing and leaving the delivery payload empty for the same delivery
    // type, keep the existing encrypted payload instead of wiping it.
    const keepExistingPayload = Boolean(existing && !payloadRaw && existing.deliveryType === input.deliveryType);

    if (!keepExistingPayload) {
      if (input.deliveryType === "r2_file") {
        if (!payloadRaw) throw new HttpError(422, "Enter the Cloudflare R2 object key for this file.");
        if (payloadRaw.startsWith("http://") || payloadRaw.startsWith("https://")) {
          throw new HttpError(422, "For files stored elsewhere use the External URL delivery type instead of an R2 key.");
        }
      } else if (input.deliveryType === "external_url") {
        if (!payloadRaw) throw new HttpError(422, "Enter the external delivery URL buyers should receive.");
        if (!/^https?:\/\//i.test(payloadRaw)) throw new HttpError(422, "Delivery URL must start with https:// or http://.");
      } else if (!payloadRaw) {
        throw new HttpError(422, "Enter the private text/instructions to reveal after payment.");
      }
    }

    const cover = input.coverImageUrl?.trim() || null;
    if (cover && !safeHttpUrl(cover, false)?.startsWith("http")) {
      throw new HttpError(422, "Cover image must be a valid http(s) URL or an uploaded R2 public URL.");
    }
    const gallery = (input.gallery ?? []).map((u) => safeHttpUrl(u, false)).filter((u): u is string => Boolean(u && u.startsWith("http")));
    const faqs = (input.faqs ?? []).map((f) => ({ q: f.q.trim(), a: f.a.trim() })).filter((f) => f.q && f.a);
    const compare = typeof input.comparePriceInr === "number" && input.comparePriceInr > priceInr ? input.comparePriceInr : null;

    const payload = keepExistingPayload
      ? existing!.deliveryPayloadEncrypted
      : encodeDeliveryPayload({
          type: input.deliveryType,
          value: payloadRaw,
          ...(input.deliveryType === "r2_file" ? { filename } : note ? { note } : {}),
        });

    const row = await domain(() => upsertProduct({
      profileId: profile.id,
      ...(input.id ? { id: input.id } : {}),
      title: input.title,
      slug: input.slug || input.title,
      shortDesc: input.shortDesc,
      descriptionMd: input.descriptionMd,
      category: input.category,
      priceInr,
      comparePriceInr: compare,
      isFree,
      requireEmail: input.requireEmail,
      requireWhatsapp: input.requireWhatsapp,
      deliveryType: input.deliveryType,
      deliveryPayloadEncrypted: payload,
      coverImageUrl: cover,
      galleryJson: gallery,
      faqJson: faqs,
      isPublished: input.isPublished,
    }));

    return NextResponse.json({ ok: true, id: row.id, slug: row.slug });
  } catch (error) {
    return apiError(error);
  }
}
