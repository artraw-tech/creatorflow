import Link from "next/link";
import { Compass, Home, Store } from "lucide-react";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#09090c] px-4 py-16 text-foreground">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-8 text-center">
        <span className="mx-auto flex size-12 items-center justify-center rounded-2xl border border-border bg-white/[0.04] text-primary">
          <Compass className="size-5" />
        </span>
        <p className="mt-5 text-[11px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">404 — not found</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">This page wandered off</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          The link may have moved, expired, or never existed. Try the home page or browse the store.
        </p>
        <div className="mt-7 flex flex-col justify-center gap-2.5 sm:flex-row">
          <Link
            href="/"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
          >
            <Home className="size-4" /> Home
          </Link>
          <Link
            href="/store"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-border px-4 text-sm font-semibold text-foreground transition-colors hover:bg-white/[0.05]"
          >
            <Store className="size-4" /> Store
          </Link>
        </div>
      </div>
    </div>
  );
}
