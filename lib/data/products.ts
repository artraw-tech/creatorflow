import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { orders, products, type ProductRow } from "@/lib/db/schema";
import { decryptJsonLoose, encryptJson, newId } from "@/lib/crypto";
import type { DecryptedProductPayload, DeliveryPayload, DeliveryType, ProductCategory } from "@/lib/domain";

export async function listPublishedProducts(profileId: string): Promise<ProductRow[]> {
  return db
    .select()
    .from(products)
    .where(and(eq(products.profileId, profileId), eq(products.isPublished, true)))
    .orderBy(desc(products.createdAt));
}

export async function listAllProducts(profileId: string): Promise<ProductRow[]> {
  return db.select().from(products).where(eq(products.profileId, profileId)).orderBy(desc(products.createdAt));
}

export async function getProductById(id: string): Promise<ProductRow | null> {
  const rows = await db.select().from(products).where(eq(products.id, id)).limit(1);
  return rows[0] ?? null;
}

export async function getProductBySlug(slug: string): Promise<ProductRow | null> {
  const rows = await db.select().from(products).where(eq(products.slug, slug)).limit(1);
  return rows[0] ?? null;
}

export async function getPublishedProductBySlug(profileId: string, slug: string): Promise<ProductRow | null> {
  const rows = await db
    .select()
    .from(products)
    .where(and(eq(products.profileId, profileId), eq(products.slug, slug), eq(products.isPublished, true)))
    .limit(1);
  return rows[0] ?? null;
}

/** Encrypts a delivery payload for storage in products.delivery_payload_encrypted. */
export function encodeDeliveryPayload(payload: DecryptedProductPayload): string {
  const typed: DeliveryPayload =
    payload.type === "r2_file"
      ? { type: "r2_file", key: payload.value, filename: payload.filename }
      : payload.type === "external_url"
        ? { type: "external_url", url: payload.value, note: payload.note }
        : { type: "text_secret", secret: payload.value, instructions: payload.note };
  return encryptJson(typed);
}

/** Decrypts delivery payload with legacy/plain-JSON tolerance. */
export function decodeDeliveryPayload(row: Pick<ProductRow, "deliveryType" | "deliveryPayloadEncrypted">): DecryptedProductPayload | null {
  const fallback: DecryptedProductPayload | null = null;
  if (!row.deliveryPayloadEncrypted) return fallback;
  // Legacy rows may contain raw JSON or plain values.
  if (row.deliveryPayloadEncrypted.startsWith("v1.")) {
    const parsed = decryptJsonLoose<DeliveryPayload | null>(row.deliveryPayloadEncrypted, null);
    if (!parsed) return null;
    if (parsed.type === "r2_file") return { type: "r2_file", value: parsed.key, filename: parsed.filename };
    if (parsed.type === "external_url") return { type: "external_url", value: parsed.url, note: parsed.note };
    if (parsed.type === "text_secret") return { type: "text_secret", value: parsed.secret, note: parsed.instructions };
    return null;
  }
  const raw = row.deliveryPayloadEncrypted.trim();
  if (raw.startsWith("{")) {
    try {
      const parsed = JSON.parse(raw) as Partial<DeliveryPayload> & { value?: string };
      if (parsed.type === "r2_file" && typeof parsed.key === "string") return { type: "r2_file", value: parsed.key, filename: parsed.filename };
      if (parsed.type === "external_url" && typeof parsed.url === "string") return { type: "external_url", value: parsed.url, note: parsed.note };
      if (parsed.type === "text_secret" && typeof parsed.secret === "string") return { type: "text_secret", value: parsed.secret, note: parsed.instructions };
      if (typeof parsed.value === "string") return { type: row.deliveryType, value: parsed.value };
    } catch {
      // fall through to raw value
    }
  }
  return { type: row.deliveryType, value: raw };
}

export type ProductInputData = {
  profileId: string;
  id?: string;
  title: string;
  slug: string;
  shortDesc: string;
  descriptionMd: string;
  category: ProductCategory;
  priceInr: number;
  comparePriceInr: number | null;
  isFree: boolean;
  requireEmail: boolean;
  requireWhatsapp: boolean;
  deliveryType: DeliveryType;
  deliveryPayloadEncrypted: string;
  coverImageUrl: string | null;
  galleryJson: string[];
  faqJson: { q: string; a: string }[];
  isPublished: boolean;
};

async function uniqueProductSlug(profileId: string, desired: string, excludeId?: string): Promise<string> {
  let slug = desired;
  for (let attempt = 0; attempt < 20; attempt++) {
    const existing = await getProductBySlug(slug);
    if (!existing || existing.id === excludeId) return slug;
    slug = `${desired}-${attempt + 2}`;
  }
  return `${desired}-${newId("p").slice(2, 6)}`;
}

export async function upsertProduct(data: ProductInputData): Promise<ProductRow> {
  const slug = await uniqueProductSlug(data.profileId, data.slug, data.id);
  const now = new Date();
  if (data.id) {
    const existing = await getProductById(data.id);
    if (!existing || existing.profileId !== data.profileId) throw new Error("Product not found.");
    const [updated] = await db
      .update(products)
      .set({
        title: data.title,
        slug,
        shortDesc: data.shortDesc,
        descriptionMd: data.descriptionMd,
        category: data.category,
        priceInr: data.priceInr,
        comparePriceInr: data.comparePriceInr,
        isFree: data.isFree,
        requireEmail: data.requireEmail,
        requireWhatsapp: data.requireWhatsapp,
        deliveryType: data.deliveryType,
        deliveryPayloadEncrypted: data.deliveryPayloadEncrypted,
        coverImageUrl: data.coverImageUrl,
        galleryJson: data.galleryJson,
        faqJson: data.faqJson,
        isPublished: data.isPublished,
        updatedAt: now,
      })
      .where(eq(products.id, data.id))
      .returning();
    if (!updated) throw new Error("Could not update product.");
    return updated;
  }
  const [created] = await db
    .insert(products)
    .values({
      id: newId("prd"),
      profileId: data.profileId,
      title: data.title,
      slug,
      shortDesc: data.shortDesc,
      descriptionMd: data.descriptionMd,
      category: data.category,
      priceInr: data.priceInr,
      comparePriceInr: data.comparePriceInr,
      isFree: data.isFree,
      requireEmail: data.requireEmail,
      requireWhatsapp: data.requireWhatsapp,
      deliveryType: data.deliveryType,
      deliveryPayloadEncrypted: data.deliveryPayloadEncrypted,
      coverImageUrl: data.coverImageUrl,
      galleryJson: data.galleryJson,
      faqJson: data.faqJson,
      isPublished: data.isPublished,
      createdAt: now,
      updatedAt: now,
    })
    .returning();
  if (!created) throw new Error("Could not create product.");
  return created;
}

export async function setProductPublished(profileId: string, id: string, isPublished: boolean): Promise<void> {
  await db
    .update(products)
    .set({ isPublished, updatedAt: new Date() })
    .where(and(eq(products.id, id), eq(products.profileId, profileId)));
}

/** Deletes a product only when it has no orders attached. */
export async function deleteProduct(profileId: string, id: string): Promise<{ ok: boolean; error?: string }> {
  const [countRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(orders)
    .where(eq(orders.productId, id));
  if ((countRow?.count ?? 0) > 0) {
    return { ok: false, error: "This product has orders. Unpublish it instead of deleting to keep order history." };
  }
  await db.delete(products).where(and(eq(products.id, id), eq(products.profileId, profileId)));
  return { ok: true };
}

export async function productSalesCount(productId: string): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(orders)
    .where(and(eq(orders.productId, productId), eq(orders.paymentStatus, "paid")));
  return row?.count ?? 0;
}

/** Unique-ish slug check helper for forms. */
export async function isProductSlugTaken(slug: string, excludeId?: string): Promise<boolean> {
  const existing = await getProductBySlug(slug);
  return Boolean(existing && existing.id !== excludeId);
}

