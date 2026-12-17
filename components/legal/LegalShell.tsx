import * as React from "react";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";

export const LEGAL_UPDATED = "17 December 2026";

export function LegalShell({
  title,
  intro,
  children,
}: {
  title: string;
  intro: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-dvh bg-[#09090c] text-foreground">
      <SiteHeader />
      <main className="cf-container max-w-3xl py-10 sm:py-14">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">Legal</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{intro}</p>
        <p className="mt-2 text-xs text-muted-foreground">Last updated: {LEGAL_UPDATED}</p>
        <div className="cf-prose mt-8 border-t border-border pt-8">{children}</div>
        <nav className="mt-10 flex flex-wrap gap-x-5 gap-y-2 border-t border-border pt-6 text-xs text-muted-foreground" aria-label="Legal pages">
          <Link href="/privacy" className="hover:text-foreground">
            Privacy Policy
          </Link>
          <Link href="/terms" className="hover:text-foreground">
            Terms of Service
          </Link>
          <Link href="/data-deletion" className="hover:text-foreground">
            Data Deletion
          </Link>
        </nav>
      </main>
      <SiteFooter />
    </div>
  );
}
