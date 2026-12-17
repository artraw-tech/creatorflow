import type { Metadata } from "next";
import Link from "next/link";
import { AtSign, Camera, CheckCircle2, Mail, ShieldCheck } from "lucide-react";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { DataDeletionForm } from "@/components/legal/DataDeletionForm";
import { siteConfig } from "@/lib/config";
import { buildPageMetadata } from "@/lib/metadata";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildPageMetadata({
  title: "Data Deletion Instructions",
  description: `How to request deletion of data collected by ${siteConfig.brandName}, including data received from Instagram through the official Meta APIs.`,
  path: "/data-deletion",
});

export default async function DataDeletionPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string | string[] }>;
}) {
  const params = await searchParams;
  const callbackCode = typeof params.code === "string" ? params.code.slice(0, 80) : null;
  const brand = siteConfig.brandName;
  const contact = siteConfig.adminEmail;

  return (
    <div className="min-h-dvh bg-[#09090c] text-foreground">
      <SiteHeader />
      <main className="cf-container max-w-3xl py-10 sm:py-14">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">Privacy · Data deletion</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Data Deletion Instructions</h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          You can ask {brand} to delete the personal data collected through this website, store, booking scheduler and
          our Instagram messaging automations. Here is exactly how, and what happens to your data.
        </p>

        {callbackCode ? (
          <div className="cf-pop mt-6 rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.06] p-5" role="status">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-300" />
              <div className="min-w-0">
                <p className="text-sm font-semibold">Your deletion request was recorded</p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  Confirmation code: <span className="break-all font-mono text-foreground">{callbackCode}</span>. Keep
                  it for your records. We received a data-deletion signal from Meta and will delete the associated
                  data.
                </p>
              </div>
            </div>
          </div>
        ) : null}

        <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <section className="space-y-4">
            <div className="rounded-2xl border border-border bg-card p-5">
              <div className="flex items-center gap-2.5">
                <span className="flex size-9 items-center justify-center rounded-xl border border-border bg-white/[0.04] text-pink-300">
                  <Camera className="size-4" />
                </span>
                <h2 className="text-base font-semibold tracking-tight">Option 1 — From Instagram (instant signal)</h2>
              </div>
              <ol className="mt-4 list-decimal space-y-2.5 pl-5 text-sm leading-relaxed text-muted-foreground marker:font-semibold marker:text-foreground/70">
                <li>Open Instagram and go to <strong className="text-foreground/85">Settings and activity</strong>.</li>
                <li>
                  Find <strong className="text-foreground/85">Website permissions → Apps and websites</strong> (wording
                  varies slightly by app version).
                </li>
                <li>
                  Select the app connected to this website and choose <strong className="text-foreground/85">Remove</strong>.
                </li>
                <li>
                  Meta sends us a signed data-deletion request. We record it, remove the data linked to your Instagram
                  ID (leads, DM/automation logs and stored messaging identifiers), and show you a confirmation code on
                  this page.
                </li>
              </ol>
              <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                You can also use Meta&apos;s general{" "}
                <a
                  href="https://www.facebook.com/help/contact/540977946302970"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary underline underline-offset-2"
                >
                  Facebook/Instagram data deletion request form
                </a>{" "}
                if you no longer have access to the app settings.
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-card p-5">
              <div className="flex items-center gap-2.5">
                <span className="flex size-9 items-center justify-center rounded-xl border border-border bg-white/[0.04] text-sky-300">
                  <AtSign className="size-4" />
                </span>
                <h2 className="text-base font-semibold tracking-tight">Option 2 — Email us</h2>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                Email <a href={`mailto:${contact}`} className="text-primary underline underline-offset-2">{contact}</a>{" "}
                from the address you used on this site (or mention your Instagram username) with the subject
                &ldquo;Data deletion&rdquo;. We may ask you to verify ownership before deleting anything, so nobody can
                delete someone else&apos;s data.
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-card p-5">
              <div className="flex items-center gap-2.5">
                <span className="flex size-9 items-center justify-center rounded-xl border border-border bg-white/[0.04] text-emerald-300">
                  <ShieldCheck className="size-4" />
                </span>
                <h2 className="text-base font-semibold tracking-tight">What gets deleted</h2>
              </div>
              <ul className="mt-3 space-y-2 text-sm leading-relaxed text-muted-foreground">
                <li>• Lead records (name, email, phone) and tags linked to you.</li>
                <li>• Instagram automation logs, messaging identifiers and conversation state tied to your Instagram user ID.</li>
                <li>• Webhook payload records containing your comment/message content.</li>
                <li>
                  • Order records are kept only where Indian tax/accounting law requires it; other records are deleted
                  or anonymised. Active download links tied to you are revoked.
                </li>
                <li>• Booking contact details, unless a scheduled session is still upcoming for both parties.</li>
              </ul>
              <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                Requests submitted here are usually completed within 30 days. We may keep minimal logs needed for
                security and legal compliance. See our{" "}
                <Link href="/privacy" className="text-primary underline underline-offset-2">
                  Privacy Policy
                </Link>{" "}
                for details.
              </p>
            </div>
          </section>

          <section>
            <DataDeletionForm />
            <p className="mt-4 flex items-start gap-2 px-1 text-xs leading-relaxed text-muted-foreground">
              <Mail className="mt-0.5 size-3.5 shrink-0" />
              <span>
                This form notifies {brand} directly and gives you an immediate confirmation code. For requests related
                to a specific Instagram account, including your handle helps us find everything quickly.
              </span>
            </p>
          </section>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
