import type { Metadata } from "next";
import Link from "next/link";
import {
  Activity,
  AlertCircle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Eye,
  IndianRupee,
  Link2,
  MousePointerClick,
  Package,
  Plus,
  Settings,
  ShoppingBag,
  Smartphone,
  Users,
  Workflow,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DashboardCharts, RevenueBarChart } from "@/components/admin/DashboardCharts";
import { getDashboardMetrics, getRecentActivity } from "@/lib/data/analytics";
import { getAdminProfile } from "@/lib/data/profile";
import { getOrderStats } from "@/lib/data/orders";
import { getAutomationStats } from "@/lib/data/automations";
import { getLeadCounts } from "@/lib/data/leads";
import { formatInr, formatNumber, timeAgo } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Dashboard" };

const RANGES = [7, 30, 90] as const;

function pctChange(current: number, previous: number): number | null {
  if (previous === 0) return current > 0 ? 100 : null;
  return Math.round(((current - previous) / previous) * 100);
}

function Delta({ value }: { value: number | null }) {
  if (value === null) return null;
  const up = value >= 0;
  return (
    <span
      className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
        up ? "bg-emerald-500/12 text-emerald-300" : "bg-red-500/12 text-red-300"
      }`}
    >
      {up ? <ArrowUpRight className="size-3" /> : <ArrowDownRight className="size-3" />}
      {Math.abs(value)}%
    </span>
  );
}

const ACTIVITY_STYLE: Record<string, { dot: string; label: string }> = {
  lead: { dot: "bg-emerald-400", label: "Lead" },
  order: { dot: "bg-sky-400", label: "Order" },
  automation: { dot: "bg-violet-400", label: "Automation" },
  error: { dot: "bg-red-400", label: "Error" },
};

export default async function AdminDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string }>;
}) {
  const params = await searchParams;
  const requested = Number(params.range);
  const days = (RANGES as readonly number[]).includes(requested) ? requested : 30;

  const profile = await getAdminProfile();
  if (!profile) return null;

  const [metrics, activity, orderStats, automationStats, leadCounts] = await Promise.all([
    getDashboardMetrics(profile.id, days),
    getRecentActivity(profile.id, 8),
    getOrderStats(profile.id),
    getAutomationStats(profile.id),
    getLeadCounts(profile.id),
  ]);

  const { totals, previous } = metrics;
  const kpis = [
    {
      label: "Revenue",
      value: formatInr(totals.revenue),
      hint: `${totals.paidOrders} paid order${totals.paidOrders === 1 ? "" : "s"} in ${days}d`,
      delta: pctChange(totals.revenue, previous.revenue),
      icon: IndianRupee,
      iconClass: "text-emerald-300 bg-emerald-500/12",
    },
    {
      label: "Bio views",
      value: formatNumber(totals.bioViews),
      hint: `${formatNumber(previous.views)} previous ${days}d`,
      delta: pctChange(totals.bioViews, previous.views),
      icon: Eye,
      iconClass: "text-primary bg-primary/12",
    },
    {
      label: "Link clicks",
      value: formatNumber(totals.linkClicks),
      hint: `Avg CTR ${totals.avgCtr.toFixed(1)}%`,
      delta: pctChange(totals.linkClicks, previous.clicks),
      icon: MousePointerClick,
      iconClass: "text-violet-300 bg-violet-500/12",
    },
    {
      label: "Leads",
      value: formatNumber(totals.leads),
      hint: `${formatNumber(leadCounts.total)} total · ${leadCounts.today} today`,
      delta: pctChange(totals.leads, previous.leads),
      icon: Users,
      iconClass: "text-sky-300 bg-sky-500/12",
    },
    {
      label: "Automation DMs",
      value: formatNumber(totals.dmsSent),
      hint: `${formatNumber(totals.automationsFired)} triggers fired`,
      delta: null,
      icon: Workflow,
      iconClass: "text-amber-300 bg-amber-500/12",
    },
  ];

  const quickActions = [
    { href: "/admin/bio", label: "Edit bio page", icon: Smartphone },
    { href: "/admin/store", label: "Add a product", icon: ShoppingBag },
    { href: "/admin/automations", label: "New automation", icon: Workflow },
    { href: "/admin/links", label: "Create short link", icon: Link2 },
    { href: "/admin/settings", label: "Connect Instagram", icon: Settings },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">Studio overview</p>
          <h1 className="mt-1.5 text-2xl font-semibold tracking-tight sm:text-3xl">Dashboard</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Welcome back, {profile.displayName.split(" ")[0]}. Here&apos;s how{" "}
            <Link href="/" target="_blank" className="font-medium text-primary hover:underline">
              your page
            </Link>{" "}
            is performing.
          </p>
        </div>
        <div className="inline-flex w-fit items-center rounded-xl border border-border bg-card p-1" role="group" aria-label="Date range">
          {RANGES.map((range) => (
            <Link
              key={range}
              href={`/admin?range=${range}`}
              aria-current={range === days ? "true" : undefined}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                range === days
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-white/[0.05] hover:text-foreground"
              }`}
            >
              {range} days
            </Link>
          ))}
        </div>
      </div>

      {orderStats.awaitingCount > 0 ? (
        <Link
          href="/admin/store#orders"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/[0.07] px-4 py-3.5 transition-colors hover:bg-amber-500/[0.11]"
        >
          <span className="flex items-center gap-2.5 text-sm text-amber-100">
            <AlertCircle className="size-4.5 shrink-0 text-amber-300" />
            <span>
              <strong className="font-semibold">{orderStats.awaitingCount} UPI payment{orderStats.awaitingCount === 1 ? "" : "s"}</strong> awaiting
              verification ({formatInr(orderStats.awaitingAmount)}) — verify UTRs to unlock downloads.
            </span>
          </span>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-200">
            Review queue <ArrowRight className="size-3.5" />
          </span>
        </Link>
      ) : null}

      {/* KPI cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label} className="p-4">
              <div className="flex items-start justify-between gap-2">
                <span className={`flex size-9 items-center justify-center rounded-xl ${kpi.iconClass}`}>
                  <Icon className="size-4.5" />
                </span>
                <Delta value={kpi.delta} />
              </div>
              <p className="mt-3 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{kpi.label}</p>
              <p className="mt-0.5 text-2xl font-semibold tracking-tight">{kpi.value}</p>
              <p className="mt-1 text-[11px] text-muted-foreground">{kpi.hint}</p>
            </Card>
          );
        })}
      </div>

      {/* Charts */}
      <DashboardCharts series={metrics.series} devices={metrics.devices} referrers={metrics.topReferrers} days={days} />

      {/* Revenue + activity */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-start justify-between gap-3">
            <div>
              <CardTitle>Revenue by day</CardTitle>
              <CardDescription>Verified UPI + gateway + free-fulfilled orders (free orders count ₹0)</CardDescription>
            </div>
            <Badge variant="success">
              <IndianRupee className="size-3" /> {formatInr(orderStats.paidRevenue)} all time
            </Badge>
          </CardHeader>
          <CardContent>
            <RevenueBarChart series={metrics.series} />
            <div className="mt-4 grid grid-cols-2 gap-3 border-t border-border pt-4 text-xs sm:grid-cols-4">
              <div>
                <p className="text-muted-foreground">Paid orders</p>
                <p className="mt-0.5 text-sm font-semibold">{orderStats.paidCount}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Awaiting UTR</p>
                <p className="mt-0.5 text-sm font-semibold">{orderStats.awaitingCount}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Rejected</p>
                <p className="mt-0.5 text-sm font-semibold">{orderStats.rejectedCount}</p>
              </div>
              <div>
                <p className="text-muted-foreground">DM link clicks</p>
                <p className="mt-0.5 text-sm font-semibold">{formatNumber(totals.dmLinkClicks)}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between gap-2">
            <div>
              <CardTitle>Recent activity</CardTitle>
              <CardDescription>Latest leads, orders and automation events</CardDescription>
            </div>
            <Activity className="size-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {activity.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-xs text-muted-foreground">
                Nothing yet. New leads, orders and automation activity will show up here.
              </div>
            ) : (
              <ul className="space-y-3.5">
                {activity.slice(0, 7).map((item) => {
                  const style = ACTIVITY_STYLE[item.kind] ?? { dot: "bg-emerald-400", label: "Lead" };
                  return (
                    <li key={item.id} className="flex gap-3">
                      <span className={`mt-1.5 size-2 shrink-0 rounded-full ${style.dot}`} aria-hidden />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium leading-snug">{item.title}</p>
                        <p className="cf-line-clamp-2 mt-0.5 text-xs leading-relaxed text-muted-foreground">{item.description}</p>
                        <p className="mt-0.5 text-[10px] uppercase tracking-wide text-muted-foreground/70">
                          {style.label} · {timeAgo(item.at)}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Top content + quick actions */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader className="flex-row items-center justify-between gap-2">
            <div>
              <CardTitle className="text-sm">Top products</CardTitle>
              <CardDescription className="text-xs">By verified orders · last {days} days</CardDescription>
            </div>
            <Package className="size-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {metrics.topProducts.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border px-3 py-6 text-center text-xs text-muted-foreground">
                No paid orders yet in this window.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {metrics.topProducts.map((p, i) => (
                  <li key={p.id} className="flex items-center gap-3">
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-white/[0.05] text-[11px] font-semibold text-muted-foreground">
                      {i + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{p.title}</p>
                      <p className="text-[11px] text-muted-foreground">{p.orders} order{p.orders === 1 ? "" : "s"}</p>
                    </div>
                    <span className="text-sm font-semibold">{formatInr(p.revenue)}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between gap-2">
            <div>
              <CardTitle className="text-sm">Top links</CardTitle>
              <CardDescription className="text-xs">Short links by clicks</CardDescription>
            </div>
            <Link2 className="size-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {metrics.topLinks.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border px-3 py-6 text-center text-xs text-muted-foreground">
                No short links yet. Create one to track clicks.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {metrics.topLinks.map((l) => (
                  <li key={l.slug} className="flex items-center gap-3">
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-white/[0.05] text-muted-foreground">
                      <Link2 className="size-3.5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{l.title || `/${l.slug}`}</p>
                      <p className="truncate text-[11px] text-muted-foreground">/go/{l.slug}</p>
                    </div>
                    <span className="text-sm font-semibold">{formatNumber(l.clickCount)}</span>
                  </li>
                ))}
              </ul>
            )}
            <Link href="/admin/links" className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
              Manage links <ArrowRight className="size-3.5" />
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Quick actions</CardTitle>
            <CardDescription className="text-xs">Jump straight into your workspace</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {quickActions.map((action) => {
              const Icon = action.icon;
              return (
                <Link
                  key={action.href}
                  href={action.href}
                  className="flex items-center gap-2.5 rounded-xl border border-border bg-black/15 px-3 py-2.5 text-sm font-medium transition-colors hover:border-primary/40 hover:bg-primary/[0.06]"
                >
                  <Icon className="size-4 text-muted-foreground" />
                  {action.label}
                  <ArrowRight className="ml-auto size-3.5 text-muted-foreground" />
                </Link>
              );
            })}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <div className="rounded-xl border border-border bg-black/15 px-3 py-2.5">
                <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <Workflow className="size-3.5" /> Active automations
                </p>
                <p className="mt-1 text-lg font-semibold">
                  {automationStats.active}
                  <span className="text-xs font-normal text-muted-foreground"> / {automationStats.total}</span>
                </p>
              </div>
              <div className="rounded-xl border border-border bg-black/15 px-3 py-2.5">
                <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <CalendarDays className="size-3.5" /> Booking rules
                </p>
                <div className="mt-1.5">
                  <Button asChild size="sm" variant="outline" className="h-7 w-full text-[11px]">
                    <Link href="/admin/bookings">Manage</Link>
                  </Button>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
