import type { Metadata } from "next";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileText,
  KeyRound,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CopyButton } from "@/components/public/CopyButton";
import { resolveDownloadToken } from "@/lib/data/orders";
import { buildPageMetadata } from "@/lib/metadata";
import { siteConfig } from "@/lib/config";
import { formatInr } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildPageMetadata({
  title: "Your download",
  description: "Secure download page for your purchase.",
  path: "/download",
  noIndex: true,
});

type Props = { params: Promise<{ token: string }> };

function formatIst(date: Date): string {
  return date.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }) + " IST";
}

export default async function DownloadPage({ params }: Props) {
  const { token: rawToken } = await params;
  const token = decodeURIComponent(rawToken);
  const resolved = await resolveDownloadToken(token);

  if (!resolved.ok) {
    return (
      <div className="min-h-dvh bg-[#09090c] text-foreground">
        <SiteHeader />
        <main className="cf-container flex max-w-lg flex-col items-center py-16 text-center sm:py-24">
          <span className="flex size-14 items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/10 text-amber-300">
            <AlertTriangle className="size-6" />
          </span>
          <h1 className="mt-5 text-2xl font-semibold tracking-tight">This link isn&apos;t available</h1>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{resolved.error}</p>
          <div className="mt-7 flex flex-col gap-2.5 sm:flex-row">
            <Button asChild>
              <Link href="/order">
                <FileText className="size-4" /> Look up my order
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/store">Back to store</Link>
            </Button>
          </div>
          <p className="mt-6 text-xs text-muted-foreground">
            Need help? Reach out to {siteConfig.brandName} with your order code. {resolved.code === "expired" || resolved.code === "limit" ? "Expired or maxed-out links can be reissued by the creator." : ""}
          </p>
        </main>
        <SiteFooter />
      </div>
    );
  }

  const { order, product, payload, remaining, expiresAt } = resolved.data;
  const apiUrl = `/api/download/${encodeURIComponent(token)}`;
  const isSecret = payload.type === "text_secret";

  return (
    <div className="min-h-dvh bg-[#09090c] text-foreground">
      <SiteHeader />
      <main className="cf-container max-w-2xl py-10 sm:py-14">
        <Link
          href="/store"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> Back to store
        </Link>

        <div className="mt-5 overflow-hidden rounded-2xl border border-border bg-card">
          <div className="border-b border-border bg-gradient-to-br from-emerald-500/[0.12] via-transparent to-transparent p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex size-11 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-300">
                  <CheckCircle2 className="size-5" />
                </span>
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Payment confirmed</p>
                  <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">{product.title}</h1>
                </div>
              </div>
              <Badge variant="success">Paid · {order.amountInr === 0 ? "Free" : formatInr(order.amountInr)}</Badge>
            </div>
            <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
              Hi {order.buyerName.split(" ")[0] || "there"} — your access is ready. This private page is tied to order{" "}
              <span className="font-mono text-foreground/85">{order.orderCode}</span>.
            </p>
          </div>

          <div className="space-y-5 p-5 sm:p-6">
            {isSecret ? (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <KeyRound className="size-4 text-primary" /> Your private access details
                </div>
                <div className="rounded-xl border border-border bg-black/30 p-4">
                  <pre className="cf-scroll overflow-x-auto whitespace-pre-wrap break-words font-mono text-sm leading-relaxed text-foreground">
                    {payload.value}
                  </pre>
                  <div className="mt-3 flex justify-end border-t border-border pt-3">
                    <CopyButton value={payload.value} label="Copy access details" copiedLabel="Copied!" variant="outline" />
                  </div>
                </div>
                {payload.note ? <p className="text-sm leading-relaxed text-muted-foreground">{payload.note}</p> : null}
              </div>
            ) : payload.type === "r2_file" ? (
              <div className="space-y-4">
                <div className="flex items-start gap-3 rounded-xl border border-border bg-black/20 p-4">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                    <Download className="size-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">Your file is ready</p>
                    <p className="mt-0.5 break-all text-xs text-muted-foreground">
                      {payload.filename || `${product.slug}.download`}
                    </p>
                    {payload.note ? <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{payload.note}</p> : null}
                  </div>
                </div>
                <Button asChild size="lg" className="w-full">
                  <a href={apiUrl}>
                    <Download className="size-4" /> Download file
                  </a>
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-start gap-3 rounded-xl border border-border bg-black/20 p-4">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-sky-500/15 text-sky-300">
                    <ExternalLink className="size-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">Open your resource</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                      You&apos;ll be taken to the private link for {product.title}.
                    </p>
                    {payload.note ? <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{payload.note}</p> : null}
                  </div>
                </div>
                <Button asChild size="lg" className="w-full">
                  <a href={apiUrl}>
                    <ExternalLink className="size-4" /> Open download link
                  </a>
                </Button>
              </div>
            )}

            <div className="grid gap-2 rounded-xl border border-border bg-black/20 p-4 text-xs text-muted-foreground sm:grid-cols-2">
              <p className="flex items-center gap-2">
                <Clock className="size-3.5 shrink-0" /> Link valid until <span className="text-foreground/80">{formatIst(expiresAt)}</span>
              </p>
              <p className="flex items-center gap-2">
                <ShieldCheck className="size-3.5 shrink-0" />
                {isSecret ? "Private page — do not share." : `${remaining} download${remaining === 1 ? "" : "s"} remaining on this link.`}
              </p>
              <p className="flex items-center gap-2 sm:col-span-2">
                <Mail className="size-3.5 shrink-0" /> A copy of this link was emailed to{" "}
                <span className="break-all text-foreground/80">{order.buyerEmail}</span>
              </p>
            </div>

            {!isSecret ? (
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                Tip: download the file to your device before the link expires. Each click uses one download from your
                allowance. If you lose this page, retrieve it any time from the{" "}
                <Link href="/order" className="text-primary underline underline-offset-2">
                  order lookup
                </Link>{" "}
                with your order code and email.
              </p>
            ) : null}
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
