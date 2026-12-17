import { and, desc, eq, ilike, lt, ne, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { orders, products, type OrderRow, type ProductRow } from "@/lib/db/schema";
import { newId, randomToken } from "@/lib/crypto";
import {
  createDownloadToken,
  generateDownloadJti,
  verifyDownloadToken,
  type DownloadTokenPayload,
} from "@/lib/downloads";
import { decodeDeliveryPayload } from "@/lib/data/products";
import type { DecryptedProductPayload, PaymentMethod, PaymentStatus } from "@/lib/domain";
import {
  sendDownloadEmail,
  sendOrderAwaitingVerificationEmail,
  sendOrderRejectedEmail,
  notifyAdmin,
} from "@/lib/email";
import { sendN8nEvent } from "@/lib/n8n";
import { siteConfig } from "@/lib/config";
import { formatInr } from "@/lib/utils";
import { getCheckoutConfig } from "@/lib/data/settings";

/* -------------------------------------------------------------------------- */
/*  Order codes + lookups                                                     */
/* -------------------------------------------------------------------------- */

const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function generateOrderCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  let code = "";
  for (const b of bytes) code += CODE_ALPHABET[b % CODE_ALPHABET.length];
  return `CF-${code}`;
}

export async function getOrderByCode(orderCode: string): Promise<OrderRow | null> {
  const rows = await db
    .select()
    .from(orders)
    .where(eq(orders.orderCode, orderCode.trim().toUpperCase()))
    .limit(1);
  return rows[0] ?? null;
}

export async function getOrderWithProductByCode(
  orderCode: string,
): Promise<{ order: OrderRow; product: ProductRow } | null> {
  const rows = await db
    .select({ order: orders, product: products })
    .from(orders)
    .innerJoin(products, eq(orders.productId, products.id))
    .where(eq(orders.orderCode, orderCode.trim().toUpperCase()))
    .limit(1);
  return rows[0] ?? null;
}

export async function getOrderWithProductById(
  orderId: string,
): Promise<{ order: OrderRow; product: ProductRow } | null> {
  const rows = await db
    .select({ order: orders, product: products })
    .from(orders)
    .innerJoin(products, eq(orders.productId, products.id))
    .where(eq(orders.id, orderId))
    .limit(1);
  return rows[0] ?? null;
}

/* -------------------------------------------------------------------------- */
/*  Creation                                                                  */
/* -------------------------------------------------------------------------- */

export type CreateOrderInput = {
  productId: string;
  buyerName: string;
  buyerEmail: string;
  buyerPhone?: string | null;
  amountInr: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  utrReference?: string | null;
  /** Paid orders (free/gateway) get a download token immediately. */
  issueDownload?: boolean;
  gatewayOrderId?: string | null;
  maxDownloads?: number;
};

export async function createOrder(input: CreateOrderInput): Promise<OrderRow> {
  const now = new Date();
  const jti = input.issueDownload ? generateDownloadJti() : null;
  const expiresAt = input.issueDownload ? new Date(now.getTime() + 7 * 86_400_000) : null;

  for (let attempt = 0; attempt < 5; attempt++) {
    const orderCode = generateOrderCode();
    const existing = await getOrderByCode(orderCode);
    if (existing) continue;
    const [created] = await db
      .insert(orders)
      .values({
        id: newId("ord"),
        orderCode,
        productId: input.productId,
        buyerName: input.buyerName.trim().slice(0, 80),
        buyerEmail: input.buyerEmail.trim().toLowerCase().slice(0, 254),
        buyerPhone: input.buyerPhone?.trim() || null,
        amountInr: input.amountInr,
        paymentMethod: input.paymentMethod,
        utrReference: input.utrReference?.trim() || null,
        paymentStatus: input.paymentStatus,
        gatewayOrderId: input.gatewayOrderId ?? null,
        downloadToken: jti,
        downloadExpiresAt: expiresAt,
        downloadCount: 0,
        maxDownloads: input.maxDownloads ?? 8,
        paidAt: input.paymentStatus === "paid" ? now : null,
        createdAt: now,
      })
      .returning();
    if (created) return created;
  }
  throw new Error("Could not allocate an order code. Please retry.");
}

/** Free lead-magnet fulfillment: paid zero-value order + instant signed link. */
export async function fulfillFreeOrder(input: {
  product: ProductRow;
  buyerName: string;
  buyerEmail: string;
  buyerPhone?: string | null;
}): Promise<{ order: OrderRow; token: string; downloadUrl: string; emailSent: boolean }> {
  const order = await createOrder({
    productId: input.product.id,
    buyerName: input.buyerName,
    buyerEmail: input.buyerEmail,
    buyerPhone: input.buyerPhone,
    amountInr: 0,
    paymentMethod: "free",
    paymentStatus: "paid",
    issueDownload: true,
  });
  const token = createDownloadToken(order.id, order.downloadToken!);
  const downloadUrl = `${siteConfig.url}/download/${token}`;
  const emailResult = await sendDownloadEmail({
    to: input.buyerEmail,
    name: input.buyerName,
    productTitle: input.product.title,
    downloadUrl,
    isFree: true,
  });
  return { order, token, downloadUrl, emailSent: emailResult.ok };
}

/* -------------------------------------------------------------------------- */
/*  Manual UPI flow                                                           */
/* -------------------------------------------------------------------------- */

export async function submitOrderUtr(input: {
  orderCode: string;
  email: string;
  utr: string;
}): Promise<{ ok: true; order: OrderRow } | { ok: false; error: string }> {
  const row = await getOrderWithProductByCode(input.orderCode);
  if (!row) return { ok: false, error: "Order not found. Check the order code." };
  const { order, product } = row;
  if (order.buyerEmail.toLowerCase() !== input.email.trim().toLowerCase()) {
    return { ok: false, error: "Email does not match this order." };
  }
  if (order.paymentStatus === "paid") return { ok: false, error: "This order is already paid and delivered." };
  if (order.paymentStatus === "awaiting_verification") {
    return { ok: false, error: "Your UTR is already submitted and awaiting verification." };
  }
  const [updated] = await db
    .update(orders)
    .set({ utrReference: input.utr, paymentStatus: "awaiting_verification" })
    .where(eq(orders.id, order.id))
    .returning();
  if (!updated) return { ok: false, error: "Could not update the order. Try again." };

  const statusUrl = `${siteConfig.url}/order/${order.orderCode}`;
  await sendOrderAwaitingVerificationEmail({
    to: order.buyerEmail,
    name: order.buyerName,
    productTitle: product.title,
    orderCode: order.orderCode,
    amountInr: order.amountInr,
    utr: input.utr,
    statusUrl,
  });
  await notifyAdmin(
    "UPI payment awaiting verification",
    `Order: ${order.orderCode}\nProduct: ${product.title}\nAmount: ${formatInr(order.amountInr)}\nUTR: ${input.utr}\nBuyer: ${order.buyerName} <${order.buyerEmail}>\nApprove: ${siteConfig.url}/admin/store`,
  );
  // Optional instant n8n workflow trigger (non-blocking for buyer).
  void sendN8nEvent(product.profileId, "order.awaiting_verification", {
    orderCode: order.orderCode,
    productTitle: product.title,
    productSlug: product.slug,
    amountInr: order.amountInr,
    utr: input.utr,
    buyerName: order.buyerName,
    buyerEmail: order.buyerEmail,
    buyerPhone: order.buyerPhone,
    approveUrl: `${siteConfig.url}/admin/store`,
  }).catch(() => undefined);

  return { ok: true, order: updated };
}

/* -------------------------------------------------------------------------- */
/*  Admin verification                                                        */
/* -------------------------------------------------------------------------- */

export type ApproveOrderResult = {
  order: OrderRow;
  product: ProductRow;
  token: string;
  downloadUrl: string;
  alreadyPaid: boolean;
  emailSent: boolean;
};

/** Generates (or rotates) a signed download link for a paid order. */
async function ensureOrderDownloadLink(order: OrderRow): Promise<{ order: OrderRow; token: string; expiresAt: Date }> {
  const now = new Date();
  const existingValid =
    order.downloadToken &&
    order.downloadExpiresAt &&
    order.downloadExpiresAt.getTime() > now.getTime() &&
    order.downloadCount < order.maxDownloads;
  if (existingValid) {
    return { order, token: createDownloadToken(order.id, order.downloadToken!), expiresAt: order.downloadExpiresAt! };
  }
  const jti = order.downloadToken || generateDownloadJti();
  const expiresAt = new Date(now.getTime() + 7 * 86_400_000);
  const [updated] = await db
    .update(orders)
    .set({ downloadToken: jti, downloadExpiresAt: expiresAt, downloadCount: 0 })
    .where(eq(orders.id, order.id))
    .returning();
  const finalOrder = updated ?? { ...order, downloadToken: jti, downloadExpiresAt: expiresAt, downloadCount: 0 };
  return { order: finalOrder, token: createDownloadToken(finalOrder.id, jti), expiresAt };
}

export async function approveOrder(
  orderId: string,
  profileId?: string,
  options?: { sendEmail?: boolean; skipEmail?: boolean },
): Promise<ApproveOrderResult> {
  const row = await getOrderWithProductById(orderId);
  if (!row) throw new Error("Order not found.");
  const { product } = row;
  if (profileId && product.profileId !== profileId) throw new Error("Order not found.");
  let order = row.order;
  const alreadyPaid = order.paymentStatus === "paid";

  if (!alreadyPaid) {
    const [updated] = await db
      .update(orders)
      .set({ paymentStatus: "paid", paidAt: new Date() })
      .where(and(eq(orders.id, order.id), ne(orders.paymentStatus, "paid")))
      .returning();
    if (updated) order = updated;
    else order = (await getOrderWithProductById(orderId))?.order ?? order;
  }

  const link = await ensureOrderDownloadLink(order);
  order = link.order;
  const downloadUrl = `${siteConfig.url}/download/${link.token}`;
  let emailSent = false;
  if (!options?.skipEmail) {
    const emailResult = await sendDownloadEmail({
      to: order.buyerEmail,
      name: order.buyerName,
      productTitle: product.title,
      downloadUrl,
      isFree: order.amountInr === 0,
    });
    emailSent = emailResult.ok;
  }
  if (!alreadyPaid) {
    void sendN8nEvent(product.profileId, "order.paid", {
      orderCode: order.orderCode,
      productTitle: product.title,
      amountInr: order.amountInr,
      buyerName: order.buyerName,
      buyerEmail: order.buyerEmail,
      paymentMethod: order.paymentMethod,
      downloadUrl,
    }).catch(() => undefined);
    void notifyAdmin(
      "Order approved & delivered",
      `Order ${order.orderCode} · ${product.title} · ${formatInr(order.amountInr)}\nBuyer: ${order.buyerName} <${order.buyerEmail}>`,
    );
  }
  return {
    order,
    product,
    token: link.token,
    downloadUrl,
    alreadyPaid,
    emailSent,
  };
}

export async function rejectOrder(
  orderId: string,
  profileId: string,
  reason?: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const row = await getOrderWithProductById(orderId);
  if (!row || row.product.profileId !== profileId) return { ok: false, error: "Order not found." };
  if (row.order.paymentStatus === "paid") return { ok: false, error: "Paid orders cannot be rejected. Refund manually if needed." };
  await db
    .update(orders)
    .set({ paymentStatus: "rejected" })
    .where(eq(orders.id, orderId));
  await sendOrderRejectedEmail({
    to: row.order.buyerEmail,
    name: row.order.buyerName,
    productTitle: row.product.title,
    orderCode: row.order.orderCode,
    reason,
  });
  return { ok: true };
}

/* -------------------------------------------------------------------------- */
/*  Admin listings                                                            */
/* -------------------------------------------------------------------------- */

export type OrderListRow = OrderRow & { productTitle: string; productSlug: string; coverImageUrl: string | null };

export async function listOrders(
  profileId: string,
  options?: { status?: PaymentStatus | "all"; search?: string; limit?: number },
): Promise<OrderListRow[]> {
  const filters = [eq(products.profileId, profileId)];
  if (options?.status && options.status !== "all") filters.push(eq(orders.paymentStatus, options.status));
  const search = options?.search?.trim();
  if (search) {
    const pattern = `%${search.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
    filters.push(
      or(
        ilike(orders.orderCode, pattern),
        ilike(orders.buyerName, pattern),
        ilike(orders.buyerEmail, pattern),
        ilike(orders.utrReference, pattern),
      )!,
    );
  }
  const rows = await db
    .select({
      order: orders,
      productTitle: products.title,
      productSlug: products.slug,
      coverImageUrl: products.coverImageUrl,
    })
    .from(orders)
    .innerJoin(products, eq(orders.productId, products.id))
    .where(and(...filters))
    .orderBy(desc(orders.createdAt))
    .limit(Math.min(options?.limit ?? 200, 1000));
  return rows.map((r) => ({ ...r.order, productTitle: r.productTitle, productSlug: r.productSlug, coverImageUrl: r.coverImageUrl }));
}

export async function getOrderStats(profileId: string): Promise<{
  awaitingCount: number;
  awaitingAmount: number;
  paidCount: number;
  paidRevenue: number;
  totalCount: number;
  rejectedCount: number;
}> {
  const [row] = await db
    .select({
      awaitingCount: sql<number>`count(*) filter (where ${orders.paymentStatus} = 'awaiting_verification')::int`,
      awaitingAmount: sql<number>`coalesce(sum(${orders.amountInr}) filter (where ${orders.paymentStatus} = 'awaiting_verification'), 0)::int`,
      paidCount: sql<number>`count(*) filter (where ${orders.paymentStatus} = 'paid')::int`,
      paidRevenue: sql<number>`coalesce(sum(${orders.amountInr}) filter (where ${orders.paymentStatus} = 'paid'), 0)::int`,
      totalCount: sql<number>`count(*)::int`,
      rejectedCount: sql<number>`count(*) filter (where ${orders.paymentStatus} = 'rejected')::int`,
    })
    .from(orders)
    .innerJoin(products, eq(orders.productId, products.id))
    .where(eq(products.profileId, profileId));
  return {
    awaitingCount: row?.awaitingCount ?? 0,
    awaitingAmount: row?.awaitingAmount ?? 0,
    paidCount: row?.paidCount ?? 0,
    paidRevenue: row?.paidRevenue ?? 0,
    totalCount: row?.totalCount ?? 0,
    rejectedCount: row?.rejectedCount ?? 0,
  };
}

/* -------------------------------------------------------------------------- */
/*  Download token resolution                                                 */
/* -------------------------------------------------------------------------- */

export type ResolvedDownload = {
  order: OrderRow;
  product: ProductRow;
  payload: DecryptedProductPayload;
  remaining: number;
  expiresAt: Date;
};

export type DownloadResolution =
  | { ok: true; data: ResolvedDownload; tokenPayload: DownloadTokenPayload }
  | { ok: false; error: string; code: "invalid" | "expired" | "unpaid" | "limit" | "not_found" | "payload" };

/** Validates a signed token against the order without consuming a download. */
export async function resolveDownloadToken(token: string | null | undefined): Promise<DownloadResolution> {
  const payload = verifyDownloadToken(token);
  if (!payload) return { ok: false, error: "This download link is invalid or has expired.", code: "invalid" };
  const row = await getOrderWithProductById(payload.o);
  if (!row) return { ok: false, error: "This order could not be found.", code: "not_found" };
  const { order, product } = row;
  if (!order.downloadToken || order.downloadToken !== payload.j) {
    return { ok: false, error: "This download link has been replaced. Use the latest link from your email.", code: "invalid" };
  }
  if (order.paymentStatus !== "paid") {
    return { ok: false, error: "Payment is not confirmed yet. This link will work once payment is verified.", code: "unpaid" };
  }
  if (!order.downloadExpiresAt || order.downloadExpiresAt.getTime() <= Date.now()) {
    return { ok: false, error: "This download link has expired. Contact the creator for a fresh link.", code: "expired" };
  }
  if (order.downloadCount >= order.maxDownloads) {
    return { ok: false, error: "This link has reached its download limit. Contact the creator for a fresh link.", code: "limit" };
  }
  const delivery = decodeDeliveryPayload(product);
  if (!delivery) return { ok: false, error: "The file for this product is not configured yet.", code: "payload" };
  return {
    ok: true,
    tokenPayload: payload,
    data: {
      order,
      product,
      payload: delivery,
      remaining: Math.max(0, order.maxDownloads - order.downloadCount),
      expiresAt: order.downloadExpiresAt,
    },
  };
}

/**
 * Atomically increments download_count, refusing if the cap was reached.
 * Returns the new count, or null when the cap is already exhausted.
 */
export async function consumeDownload(orderId: string): Promise<number | null> {
  const [updated] = await db
    .update(orders)
    .set({ downloadCount: sql`${orders.downloadCount} + 1` })
    .where(and(eq(orders.id, orderId), eq(orders.paymentStatus, "paid"), lt(orders.downloadCount, orders.maxDownloads)))
    .returning({ count: orders.downloadCount });
  return updated?.count ?? null;
}

export type BuyerOrderLookup =
  | { ok: true; order: OrderRow; product: ProductRow; downloadUrl: string | null }
  | { ok: false; error: string };

/** Lets a buyer retrieve status + download link using order code + email. */
export async function lookupOrderForBuyer(orderCode: string, email: string): Promise<BuyerOrderLookup> {
  const row = await getOrderWithProductByCode(orderCode);
  if (!row) return { ok: false, error: "No order found for that code." };
  if (row.order.buyerEmail.toLowerCase() !== email.trim().toLowerCase()) {
    return { ok: false, error: "The email does not match this order." };
  }
  let downloadUrl: string | null = null;
  if (row.order.paymentStatus === "paid") {
    const link = await ensureOrderDownloadLink(row.order);
    downloadUrl = `${siteConfig.url}/download/${link.token}`;
    row.order = link.order;
  }
  return { ok: true, order: row.order, product: row.product, downloadUrl };
}

/** Utility used by checkout to compute the accepted payment methods for a product. */
export async function availablePaymentModes(profileId: string): Promise<{ upi: boolean; whatsapp: boolean }> {
  const config = await getCheckoutConfig(profileId);
  return {
    upi: /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/.test(config.upiId),
    whatsapp: config.whatsappNumber.replace(/\D/g, "").length >= 10,
  };
}

export function newDownloadJti(): string {
  return randomToken(12);
}
