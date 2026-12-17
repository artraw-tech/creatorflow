import Link from "next/link";
import { CreatorFlowLogo } from "@/components/icons";
import { siteConfig } from "@/lib/config";

export function SiteHeader({ active }: { active?: "store" | "book" }) {
  const linkClass = (key: "store" | "book") =>
    `rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
      active === key ? "bg-white/[0.08] text-foreground" : "text-muted-foreground hover:bg-white/[0.05] hover:text-foreground"
    }`;
  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-[#09090c]/85 backdrop-blur-xl">
      <div className="cf-container flex h-16 items-center justify-between gap-4">
        <Link href="/" className="flex min-w-0 items-center gap-2.5" aria-label={`${siteConfig.brandName} home`}>
          <CreatorFlowLogo />
          <span className="flex min-w-0 flex-col leading-tight">
            <span className="truncate text-sm font-semibold tracking-tight">{siteConfig.brandName}</span>
            <span className="truncate text-[11px] text-muted-foreground">by @{process.env.NEXT_PUBLIC_PROFILE_USERNAME || "creator"}</span>
          </span>
        </Link>
        <nav className="flex items-center gap-1" aria-label="Primary">
          <Link href="/store" className={linkClass("store")}>
            Store
          </Link>
          <Link href="/book" className={linkClass("book")}>
            Book a call
          </Link>
          <Link
            href="/"
            className="ml-1 hidden rounded-full border border-border px-3.5 py-1.5 text-sm font-medium text-foreground transition-colors hover:border-primary/60 hover:bg-primary/10 sm:inline-flex"
          >
            All links
          </Link>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-border/70 py-8">
      <div className="cf-container flex flex-col items-center justify-between gap-4 text-center text-xs text-muted-foreground sm:flex-row sm:text-left">
        <p>
          © {new Date().getFullYear()} {siteConfig.brandName}. Built with <span className="text-foreground/80">CreatorFlow</span> — self-hosted &amp; open source.
        </p>
        <nav className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2" aria-label="Legal">
          <Link href="/privacy" className="transition-colors hover:text-foreground">
            Privacy
          </Link>
          <Link href="/terms" className="transition-colors hover:text-foreground">
            Terms
          </Link>
          <Link href="/data-deletion" className="transition-colors hover:text-foreground">
            Data deletion
          </Link>
        </nav>
      </div>
    </footer>
  );
}
