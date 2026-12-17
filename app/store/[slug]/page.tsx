import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ArrowLeft, CheckCircle2, Download, FileText, HelpCircle, Lock, ShieldCheck, Timer } from "lucide-react";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { Badge } from "@/components/ui/badge";
import { getDefaultProfile } from "@/lib/data/profile";
import { getPublishedProductBySlug } from "@/lib/data/products";
import { availablePaymentModes } from "@/lib/data/orders";
import { siteConfig } from "@/lib/config";
import { buildPageMetadata } from "@/lib/metadata";
import { PRODUCT_CATEGORIES } from "@/lib/domain";
import { formatInr } from "@/lib/utils";
import { CheckoutPanel } from "@/components/store/CheckoutPanel";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const profile = await getDefaultProfile();
  if (!profile) return buildPageMetadata({ title: "Product not found", noIndex: true });
  const product = await getPublishedProductBySlug(profile.id, decodeURIComponent(slug));
  if (!product) return buildPageMetadata({ title: "Product not found", noIndex: true });
  return buildPageMetadata({
    title: product.title,
    description: product.shortDesc || `Get ${product.title} from ${siteConfig.brandName}.`,
    path: `/store/${product.slug}`,
    image: product.coverImageUrl,
  });
}

const categoryLabel = Object.fromEntries(PRODUCT_CATEGORIES.map((c) => [c.value, c.label])) as Record<string, string>;

export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const profile = await getDefaultProfile();
  if (!profile) notFound();
  const product = await getPublishedProductBySlug(profile.id, decodeURIComponent(slug));
  if (!product) notFound();

  const modes = await availablePaymentModes(profile.id);
  const free = product.isFree || product.priceInr === 0;
  const discount =
    product.comparePriceInr && product.comparePriceInr > product.priceInr
      ? Math.round(((product.comparePriceInr - product.priceInr) / product.comparePriceInr) * 100)
      : null;
  const gallery = (product.galleryJson ?? []).filter(Boolean).slice(0, 6);
  const faqs = product.faqJson ?? [];
  const deliveryBlurb =
    product.deliveryType === "r2_file"
      ? "Secure file download from our storage (Cloudflare R2), delivered after verification."
      : product.deliveryType === "text_secret"
        ? "Private access details are revealed on your download page right after verification."
        : "A private download link is unlocked on your download page right after verification.";

  return (
    <div className="min-h-dvh bg-[#09090c] text-foreground">
      <SiteHeader active="store" />
      <main className="cf-container py-8 sm:py-12">
        <Link
          href="/store"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> Back to store
        </Link>

        <div className="mt-5 grid gap-8 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start">
          <article className="min-w-0">
            <div className="overflow-hidden rounded-2xl border border-border bg-gradient-to-br from-[#241417] via-[#16161d] to-[#101018]">
              <div className="relative aspect-[16/9] w-full">
                {product.coverImageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={product.coverImageUrl} alt={product.title} className="size-full object-cover" />
                ) : (
                  <div className="flex size-full items-center justify-center">
                    <span className="font-display text-6xl font-semibold text-white/10">
                      {product.title.slice(0, 2).toUpperCase()}
                    </span>
                  </div>
                )}
                <div className="absolute left-4 top-4 flex flex-wrap gap-2">
                  <Badge variant="secondary" className="bg-black/60 backdrop-blur">
                    {categoryLabel[product.category] ?? product.category}
                  </Badge>
                  {free ? <Badge variant="success">Free</Badge> : null}
                  {discount ? <Badge variant="destructive">{discount}% off</Badge> : null}
                </div>
              </div>
            </div>

            {gallery.length > 0 ? (
              <div className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-4">
                {gallery.map((url, i) => (
                  <div key={`${url}-${i}`} className="aspect-[4/3] overflow-hidden rounded-xl border border-border bg-card">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={url} alt={`${product.title} preview ${i + 1}`} className="size-full object-cover" loading="lazy" />
                  </div>
                ))}
              </div>
            ) : null}

            <div className="mt-8">
              <h1 className="text-2xl font-semibold tracking-tight sm:text-4xl">{product.title}</h1>
              {product.shortDesc ? (
                <p className="mt-3 text-base leading-relaxed text-muted-foreground sm:text-lg">{product.shortDesc}</p>
              ) : null}
            </div>

            {product.descriptionMd?.trim() ? (
              <div className="cf-prose mt-7 border-t border-border pt-7">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{product.descriptionMd}</ReactMarkdown>
              </div>
            ) : null}

            <section className="mt-8 grid gap-3 border-t border-border pt-7 sm:grid-cols-3" aria-label="What you get">
              <div className="rounded-xl border border-border bg-card/60 p-4">
                <ShieldCheck className="size-5 text-emerald-400" />
                <p className="mt-2.5 text-sm font-semibold">Secure delivery</p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{deliveryBlurb}</p>
              </div>
              <div className="rounded-xl border border-border bg-card/60 p-4">
                <Timer className="size-5 text-sky-400" />
                <p className="mt-2.5 text-sm font-semibold">{free ? "Instant access" : "Fast verification"}</p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {free
                    ? "Your download link appears immediately and is also emailed to you."
                    : "Submit your 12-digit UTR after paying and the creator verifies it, unlocking your download link automatically."}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-card/60 p-4">
                <Lock className="size-5 text-amber-300" />
                <p className="mt-2.5 text-sm font-semibold">Private links</p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  Signed download links are time-limited and download-count limited.
                </p>
              </div>
            </section>

            {faqs.length > 0 ? (
              <section className="mt-8 border-t border-border pt-7" aria-labelledby="product-faq-heading">
                <h2 id="product-faq-heading" className="flex items-center gap-2 text-lg font-semibold tracking-tight">
                  <HelpCircle className="size-5 text-primary" /> Frequently asked questions
                </h2>
                <div className="mt-4 divide-y divide-border rounded-2xl border border-border bg-card/50">
                  {faqs.map((faq, i) => (
                    <details key={`${faq.q}-${i}`} className="group px-4 py-3.5 [&_summary::-webkit-details-marker]:hidden">
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-medium">
                        {faq.q}
                        <span className="text-muted-foreground transition-transform group-open:rotate-45" aria-hidden>
                          +
                        </span>
                      </summary>
                      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{faq.a}</p>
                    </details>
                  ))}
                </div>
              </section>
            ) : null}
          </article>

          <aside className="lg:sticky lg:top-24">
            <div className="rounded-2xl border border-border bg-card p-5 sm:p-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Price</p>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="text-3xl font-semibold tracking-tight">{free ? "Free" : formatInr(product.priceInr)}</span>
                    {!free && product.comparePriceInr && product.comparePriceInr > product.priceInr ? (
                      <span className="text-sm text-muted-foreground line-through">{formatInr(product.comparePriceInr)}</span>
                    ) : null}
                  </div>
                </div>
                <Badge variant={free ? "success" : "default"} className="mt-1">
                  {free ? (
                    <>
                      <Download className="size-3" /> Instant
                    </>
                  ) : (
                    <>
                      <FileText className="size-3" /> UPI accepted
                    </>
                  )}
                </Badge>
              </div>

              <div className="mt-5 border-t border-border pt-5">
                <CheckoutPanel
                  productSlug={product.slug}
                  productTitle={product.title}
                  priceInr={product.priceInr}
                  isFree={free}
                  profileUsername={profile.username}
                  upiConfigured={modes.upi}
                  whatsappConfigured={modes.whatsapp}
                  deliveryType={product.deliveryType}
                />
              </div>

              <ul className="mt-5 space-y-2 border-t border-border pt-4 text-xs text-muted-foreground">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-400" />
                  {free ? "No payment needed — instant download link." : "Zero-fee UPI transfer directly to the creator."}
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-400" />
                  {product.deliveryType === "r2_file"
                    ? "Delivered as a direct file download."
                    : product.deliveryType === "text_secret"
                      ? "Access details revealed privately after payment."
                      : "Delivered as a private link to your resource."}
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-400" />
                  Need help? Track any order from the{" "}
                  <Link href="/order" className="text-primary underline underline-offset-2">
                    order lookup
                  </Link>{" "}
                  page.
                </li>
              </ul>
            </div>
          </aside>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
