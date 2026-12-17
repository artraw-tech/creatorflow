import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { OrderLookup } from "@/components/store/OrderLookup";
import { buildPageMetadata } from "@/lib/metadata";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code } = await params;
  return buildPageMetadata({
    title: `Order ${decodeURIComponent(code).toUpperCase()}`,
    description: "Track your order status, submit a UPI reference number and get your download link.",
    path: `/order/${encodeURIComponent(code)}`,
    noIndex: true,
  });
}

export default async function OrderCodePage({ params }: Props) {
  const { code } = await params;
  const initialCode = decodeURIComponent(code).trim().toUpperCase().slice(0, 32);
  return (
    <div className="min-h-dvh bg-[#09090c] text-foreground">
      <SiteHeader />
      <main className="cf-container max-w-2xl py-10 sm:py-14">
        <Link
          href="/order"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> All orders
        </Link>
        <div className="mb-7 mt-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">Order tracking</p>
          <h1 className="mt-2 font-mono text-2xl font-semibold tracking-tight sm:text-3xl">{initialCode}</h1>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
            Confirm your checkout email to view payment status, submit a UTR or open your download link.
          </p>
        </div>
        <OrderLookup initialCode={initialCode} />
      </main>
      <SiteFooter />
    </div>
  );
}
