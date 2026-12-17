import type { Metadata } from "next";
import { StoreManager, type AdminOrder, type AdminProduct } from "@/components/admin/StoreManager";
import { getAdminProfile } from "@/lib/data/profile";
import { listAllProducts, productSalesCount } from "@/lib/data/products";
import { getOrderStats, listOrders } from "@/lib/data/orders";
import { getCheckoutConfig } from "@/lib/data/settings";
import { isR2Configured } from "@/lib/storage";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Store & orders" };

export default async function AdminStorePage() {
  const profile = await getAdminProfile();
  if (!profile) return null;

  const [productRows, orderRows, stats, checkout, r2] = await Promise.all([
    listAllProducts(profile.id),
    listOrders(profile.id, { limit: 300 }),
    getOrderStats(profile.id),
    getCheckoutConfig(profile.id),
    Promise.resolve(isR2Configured()),
  ]);
  const salesCounts = await Promise.all(productRows.map((p) => productSalesCount(p.id)));

  const products: AdminProduct[] = productRows.map((p, i) => ({
    id: p.id,
    title: p.title,
    slug: p.slug,
    shortDesc: p.shortDesc,
    descriptionMd: p.descriptionMd,
    category: p.category,
    priceInr: p.priceInr,
    comparePriceInr: p.comparePriceInr,
    isFree: p.isFree,
    requireEmail: p.requireEmail,
    requireWhatsapp: p.requireWhatsapp,
    deliveryType: p.deliveryType,
    coverImageUrl: p.coverImageUrl,
    galleryJson: p.galleryJson ?? [],
    faqJson: p.faqJson ?? [],
    isPublished: p.isPublished,
    salesCount: salesCounts[i] ?? 0,
    createdAt: p.createdAt.toISOString(),
  }));

  const orders: AdminOrder[] = orderRows.map((o) => ({
    id: o.id,
    orderCode: o.orderCode,
    buyerName: o.buyerName,
    buyerEmail: o.buyerEmail,
    buyerPhone: o.buyerPhone,
    amountInr: o.amountInr,
    paymentMethod: o.paymentMethod,
    paymentStatus: o.paymentStatus,
    utrReference: o.utrReference,
    productTitle: o.productTitle,
    productSlug: o.productSlug,
    createdAt: o.createdAt.toISOString(),
    paidAt: o.paidAt ? o.paidAt.toISOString() : null,
  }));

  const upiConfigured = /^[a-zA-Z0-9._-]{2,}@[a-zA-Z][a-zA-Z0-9]{1,}$/.test(checkout.upiId.trim());
  const whatsappConfigured = checkout.whatsappNumber.replace(/\D/g, "").length >= 10;

  return (
    <StoreManager
      products={products}
      orders={orders}
      stats={stats}
      upiConfigured={upiConfigured}
      whatsappConfigured={whatsappConfigured}
      r2Configured={r2}
    />
  );
}
