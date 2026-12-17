import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { OrderLookup } from "@/components/store/OrderLookup";
import { buildPageMetadata } from "@/lib/metadata";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return buildPageMetadata({
    title: "Order lookup",
    description: "Track your order status, submit a UPI reference number and get your download link.",
    path: "/order",
    noIndex: true,
  });
}

export default function OrderLookupPage() {
  return (
    <div className="min-h-dvh bg-[#09090c] text-foreground">
      <SiteHeader />
      <main className="cf-container max-w-2xl py-10 sm:py-14">
        <div className="mb-7 text-center">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Order status &amp; downloads</h1>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
            Enter your order code and checkout email to check payment status, submit a UPI reference, or reopen your
            download link.
          </p>
        </div>
        <OrderLookup />
      </main>
      <SiteFooter />
    </div>
  );
}
