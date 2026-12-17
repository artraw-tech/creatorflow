"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import {
  BarChart3,
  CalendarDays,
  ExternalLink,
  Inbox,
  LayoutDashboard,
  Link2,
  LogOut,
  Menu,
  Settings,
  ShoppingBag,
  Smartphone,
  UserRound,
  Users,
  Workflow,
  X,
} from "lucide-react";
import { CreatorFlowLogo } from "@/components/icons";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/admin/bio", label: "Bio page", icon: Smartphone },
  { href: "/admin/store", label: "Store & orders", icon: ShoppingBag },
  { href: "/admin/automations", label: "Automations", icon: Workflow },
  { href: "/admin/inbox", label: "Inbox & logs", icon: Inbox },
  { href: "/admin/leads", label: "Leads", icon: Users },
  { href: "/admin/bookings", label: "Bookings", icon: CalendarDays },
  { href: "/admin/links", label: "Short links & QR", icon: Link2 },
  { href: "/admin/settings", label: "Settings", icon: Settings },
] as const;

function isActive(pathname: string, item: (typeof NAV_ITEMS)[number]): boolean {
  if ("exact" in item && item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

function NavLinks({ pathname, onNavigate }: { pathname: string; onNavigate?: () => void }) {
  return (
    <nav className="flex flex-col gap-1" aria-label="Admin sections">
      {NAV_ITEMS.map((item) => {
        const active = isActive(pathname, item);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "group flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
              active
                ? "bg-primary/12 text-foreground shadow-[inset_2px_0_0_0_var(--color-primary)]"
                : "text-muted-foreground hover:bg-white/[0.05] hover:text-foreground",
            )}
          >
            <Icon
              className={cn(
                "size-4 shrink-0 transition-colors",
                active ? "text-primary" : "text-muted-foreground/80 group-hover:text-foreground",
              )}
            />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

function BrandBlock() {
  return (
    <div className="flex items-center gap-2.5">
      <CreatorFlowLogo />
      <div className="leading-tight">
        <p className="text-sm font-semibold tracking-tight">CreatorFlow Studio</p>
        <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">Control room</p>
      </div>
    </div>
  );
}

export function AdminNav({
  displayName,
  username,
  email,
}: {
  displayName: string;
  username: string;
  email: string;
}) {
  const pathname = usePathname() || "/admin";
  const [open, setOpen] = React.useState(false);

  const accountFooter = (
    <div className="space-y-3">
      <div className="flex items-center gap-2.5 rounded-xl border border-border bg-black/20 p-2.5">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-primary/30 to-accent/25 text-sm font-semibold text-foreground">
          {(displayName.trim().charAt(0) || "C").toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{displayName}</p>
          <p className="truncate text-xs text-muted-foreground">@{username}</p>
        </div>
      </div>
      <div className="flex items-center gap-1.5">
        <Link
          href="/"
          target="_blank"
          rel="noopener noreferrer"
          className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-border px-2.5 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-white/[0.05] hover:text-foreground"
        >
          <ExternalLink className="size-3.5" /> View page
        </Link>
        <form action="/api/auth/logout" method="post" className="flex-1">
          <button
            type="submit"
            className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-border px-2.5 py-2 text-xs font-medium text-muted-foreground transition-colors hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-200"
            title={email}
          >
            <LogOut className="size-3.5" /> Sign out
          </button>
        </form>
      </div>
      <p className="truncate px-0.5 text-[10px] text-muted-foreground/70">{email}</p>
    </div>
  );

  return (
    <>
      {/* Mobile top bar */}
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-border bg-[#08080b]/90 px-4 backdrop-blur-lg lg:hidden">
        <Link href="/admin" className="flex items-center gap-2" aria-label="Admin dashboard">
          <CreatorFlowLogo />
          <span className="text-sm font-semibold tracking-tight">Studio</span>
        </Link>
        <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
          <DialogPrimitive.Trigger asChild>
            <button
              type="button"
              className="flex size-9 items-center justify-center rounded-lg border border-border text-foreground/85 transition-colors hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
              aria-label="Open admin menu"
            >
              <Menu className="size-4.5" />
            </button>
          </DialogPrimitive.Trigger>
          <DialogPrimitive.Portal>
            <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm data-[state=open]:animate-in data-[state=open]:fade-in-0" />
            <DialogPrimitive.Content
              className="fixed inset-y-0 left-0 z-50 flex w-[290px] max-w-[85vw] flex-col border-r border-border bg-[#0c0c11] p-4 text-foreground shadow-2xl data-[state=open]:animate-in data-[state=open]:slide-in-from-left"
              aria-describedby={undefined}
            >
              <DialogPrimitive.Title className="sr-only">Admin navigation</DialogPrimitive.Title>
              <div className="flex items-center justify-between">
                <BrandBlock />
                <DialogPrimitive.Close
                  className="flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-white/[0.06] hover:text-foreground"
                  aria-label="Close menu"
                >
                  <X className="size-4" />
                </DialogPrimitive.Close>
              </div>
              <div className="mt-5 flex-1 overflow-y-auto">
                <NavLinks pathname={pathname} onNavigate={() => setOpen(false)} />
              </div>
              <div className="mt-4 border-t border-border pt-4">{accountFooter}</div>
            </DialogPrimitive.Content>
          </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
      </header>

      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-border bg-[#0b0b10] px-3 py-5 lg:flex">
        <div className="px-2">
          <BrandBlock />
        </div>
        <div className="mt-6 flex-1 overflow-y-auto px-1">
          <NavLinks pathname={pathname} />
        </div>
        <div className="mt-4 border-t border-border px-1 pt-4">{accountFooter}</div>
      </aside>
    </>
  );
}
