import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Download, Sparkles, Store } from "lucide-react";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { Badge } from "@/components/ui/badge";
import { getDefaultProfile } from "@/lib/data/profile";
import { listPublishedProducts } from "@/lib/data/products";
import { siteConfig } from "@/lib/config";
import { formatInr } from "@/lib/utils";
import { buildPageMetadata } from "@/lib/metadata";
import { PRODUCT_CATEGORIES } from "@/lib/domain";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return buildPageMetadata({
    title: "Store — guides, templates & services",
    description: `Buy digital guides, templates, prompt packs and 1:1 services from ${siteConfig.brandName}. Instant delivery, UPI-friendly.`,
    path: "/store",
  });
}

const categoryLabel = Object.fromEntries(PRODUCT_CATEGORIES.map((c) => [c.value, c.label])) as Record<string, string>;

export default async function StorePage() {
  const profile = await getDefaultProfile();
  const products = profile ? await listPublishedProducts(profile.id) : [];

  return (
    <div className="min-h-dvh bg-[#09090c] text-foreground">
      <SiteHeader active="store" />
      <main className="relative overflow-hidden">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 -z-0 h-[420px] bg-[radial-gradient(720px_320px_at_20%_0%,rgba(240,68,68,0.18),transparent_65%),radial-gradient(600px_300px_at_85%_10%,rgba(139,92,246,0.14),transparent_65%)]"
        />
        <div className="cf-container relative py-12 sm:py-16">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-white/[0.03] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              <Store className="size-3.5 text-primary" />
              Digital store
            </span>
            <h1 className="mt-4 text-3xl font-semibold tracking-tight sm:text-5xl">
              Resources built to <span className="cf-gradient-text">move the needle.</span>
            </h1>
            <p className="mt-4 text-base leading-relaxed text-muted-foreground sm:text-lg">
              Guides, templates, prompt packs and services from {siteConfig.brandName}. Free resources are delivered
              instantly; paid orders unlock after a quick UPI verification.
            </p>
            <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Download className="size-4 text-emerald-400" /> Instant free downloads
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="size-4 text-amber-300" /> UPI QR + deep link
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ArrowRight className="size-4 text-sky-400" /> Human-verified delivery
              </span>
            </div>
          </div>

          {products.length === 0 ? (
            <div className="mt-12 rounded-2xl border border-dashed border-border bg-card/50 p-10 text-center">
              <p className="text-base font-semibold">Products are on the way</p>
              <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
                Nothing is published yet. Check back soon, or explore the free links on the{" "}
                <Link href="/" className="text-primary underline underline-offset-4">
                  home page
                </Link>
                .
              </p>
            </div>
          ) : (
            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {products.map((product, index) => {
                const free = product.isFree || product.priceInr === 0;
                const discount =
                  product.comparePriceInr && product.comparePriceInr > product.priceInr
                    ? Math.round(((product.comparePriceInr - product.priceInr) / product.comparePriceInr) * 100)
                    : null;
                return (
                  <Link
                    key={product.id}
                    href={`/store/${product.slug}`}
                    className="cf-rise group flex flex-col overflow-hidden rounded-2xl border border-border bg-card transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-[0_20px_50px_-24px_rgba(240,68,68,0.5)]"
                    style={{ animationDelay: `${Math.min(index, 8) * 60}ms` }}
                  >
                    <div className="relative aspect-[16/10] w-full overflow-hidden bg-gradient-to-br from-[#241417] via-[#16161d] to-[#101018]">
                      {product.coverImageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={product.coverImageUrl}
                          alt={product.title}
                          className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                          loading="lazy"
                        />
                      ) : (
                        <div className="flex size-full items-center justify-center">
                          <span className="font-display text-4xl font-semibold text-white/15">
                            {product.title.slice(0, 2).toUpperCase()}
                          </span>
                        </div>
                      )}
                      <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                        <Badge variant="secondary" className="bg-black/55 backdrop-blur">
                          {categoryLabel[product.category] ?? product.category}
                        </Badge>
                        {free ? <Badge variant="success">Free</Badge> : null}
                      </div>
                      {discount ? (
                        <Badge variant="destructive" className="absolute right-3 top-3">
                          {discount}% off
                        </Badge>
                      ) : null}
                    </div>
                    <div className="flex flex-1 flex-col p-5">
                      <h2 className="text-base font-semibold leading-snug tracking-tight group-hover:text-primary">
                        {product.title}
                      </h2>
                      {product.shortDesc ? (
                        <p className="cf-line-clamp-2 mt-2 text-sm leading-relaxed text-muted-foreground">
                          {product.shortDesc}
                        </p>
                      ) : null}
                      <div className="mt-5 flex items-center justify-between gap-3 pt-1">
                        <div className="flex items-baseline gap-2">
                          <span className="text-lg font-semibold tracking-tight">
                            {free ? "Free" : formatInr(product.priceInr)}
                          </span>
                          {!free && product.comparePriceInr && product.comparePriceInr > product.priceInr ? (
                            <span className="text-xs text-muted-foreground line-through">
                              {formatInr(product.comparePriceInr)}
                            </span>
                          ) : null}
                        </div>
                        <span className="inline-flex items-center gap-1 text-sm font-semibold text-primary">
                          View <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
