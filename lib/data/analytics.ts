import { and, desc, eq, gte, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  analyticsEvents,
  automationLogs,
  automations,
  leads,
  orders,
  products,
  shortLinks,
} from "@/lib/db/schema";
import { newId } from "@/lib/crypto";
import type { AnalyticsEventType } from "@/lib/domain";

export type RecordEventInput = {
  profileId: string;
  eventType: AnalyticsEventType;
  refId?: string | null;
  referrer?: string | null;
  utmSource?: string | null;
  utmMedium?: string | null;
  utmCampaign?: string | null;
  deviceType?: "mobile" | "tablet" | "desktop" | null;
  countryCode?: string | null;
};

function clean(value: string | null | undefined, max: number): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, max);
}

/** Appends an analytics event. Never throws for callers tracking impressions. */
export async function recordAnalyticsEvent(input: RecordEventInput): Promise<void> {
  try {
    await db.insert(analyticsEvents).values({
      id: newId("evt"),
      profileId: input.profileId,
      eventType: input.eventType,
      refId: clean(input.refId, 120),
      referrer: clean(input.referrer, 300),
      utmSource: clean(input.utmSource, 100),
      utmMedium: clean(input.utmMedium, 100),
      utmCampaign: clean(input.utmCampaign, 100),
      deviceType: input.deviceType ?? null,
      countryCode: clean(input.countryCode, 8),
    });
  } catch (error) {
    console.error("[analytics] failed to record event:", error instanceof Error ? error.message : error);
  }
}

export type DailyPoint = {
  date: string; // YYYY-MM-DD
  label: string;
  views: number;
  clicks: number;
  dmClicks: number;
  leads: number;
  revenue: number;
  dms: number;
};

export type DashboardMetrics = {
  days: number;
  totals: {
    bioViews: number;
    linkClicks: number;
    avgCtr: number;
    leads: number;
    revenue: number;
    paidOrders: number;
    automationsFired: number;
    dmsSent: number;
    dmLinkClicks: number;
  };
  previous: {
    views: number;
    clicks: number;
    leads: number;
    revenue: number;
  };
  series: DailyPoint[];
  devices: { name: string; value: number }[];
  topReferrers: { name: string; value: number }[];
  topLinks: { slug: string; title: string | null; clickCount: number; targetUrl: string }[];
  topProducts: { id: string; title: string; orders: number; revenue: number }[];
};

function utcDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function dayLabel(isoDate: string): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }).format(d);
}

function referrerHost(referrer: string | null): string {
  if (!referrer) return "Direct";
  try {
    return new URL(referrer).hostname.replace(/^www\./, "").slice(0, 40) || "Direct";
  } catch {
    return "Other";
  }
}

export async function getDashboardMetrics(profileId: string, days: number): Promise<DashboardMetrics> {
  const windowDays = [7, 30, 90].includes(days) ? days : 30;
  const now = new Date();
  const since = new Date(now.getTime() - windowDays * 86_400_000);
  const prevSince = new Date(since.getTime() - windowDays * 86_400_000);

  const eventRows = await db
    .select({
      day: sql<string>`to_char(date_trunc('day', ${analyticsEvents.createdAt} AT TIME ZONE 'UTC'), 'YYYY-MM-DD')`,
      eventType: analyticsEvents.eventType,
      deviceType: analyticsEvents.deviceType,
      referrer: analyticsEvents.referrer,
      count: sql<number>`count(*)::int`,
    })
    .from(analyticsEvents)
    .where(and(eq(analyticsEvents.profileId, profileId), gte(analyticsEvents.createdAt, since)))
    .groupBy(
      sql`1`,
      analyticsEvents.eventType,
      analyticsEvents.deviceType,
      analyticsEvents.referrer,
    );

  const [revenueRow] = await db
    .select({
      revenue: sql<number>`coalesce(sum(${orders.amountInr}), 0)::int`,
      orders: sql<number>`count(*)::int`,
    })
    .from(orders)
    .innerJoin(products, eq(orders.productId, products.id))
    .where(
      and(
        eq(products.profileId, profileId),
        eq(orders.paymentStatus, "paid"),
        gte(orders.createdAt, since),
      ),
    );

  const revenueDaily = await db
    .select({
      day: sql<string>`to_char(date_trunc('day', ${orders.createdAt} AT TIME ZONE 'UTC'), 'YYYY-MM-DD')`,
      revenue: sql<number>`coalesce(sum(${orders.amountInr}), 0)::int`,
      orders: sql<number>`count(*)::int`,
    })
    .from(orders)
    .innerJoin(products, eq(orders.productId, products.id))
    .where(
      and(
        eq(products.profileId, profileId),
        eq(orders.paymentStatus, "paid"),
        gte(orders.createdAt, since),
      ),
    )
    .groupBy(sql`1`);

  const leadDaily = await db
    .select({
      day: sql<string>`to_char(date_trunc('day', ${leads.createdAt} AT TIME ZONE 'UTC'), 'YYYY-MM-DD')`,
      count: sql<number>`count(*)::int`,
    })
    .from(leads)
    .where(and(eq(leads.profileId, profileId), gte(leads.createdAt, since)))
    .groupBy(sql`1`);

  const [leadTotal] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(leads)
    .where(and(eq(leads.profileId, profileId), gte(leads.createdAt, since)));

  const [automationStats] = await db
    .select({
      fired: sql<number>`coalesce(sum(${automations.statsTriggers}), 0)::int`,
      dms: sql<number>`coalesce(sum(${automations.statsDmsSent}), 0)::int`,
    })
    .from(automations)
    .where(eq(automations.profileId, profileId));

  // Previous-period totals for delta comparisons.
  const prevEvents = await db
    .select({ eventType: analyticsEvents.eventType, count: sql<number>`count(*)::int` })
    .from(analyticsEvents)
    .where(
      and(
        eq(analyticsEvents.profileId, profileId),
        gte(analyticsEvents.createdAt, prevSince),
        sql`${analyticsEvents.createdAt} < ${since.toISOString()}`,
      ),
    )
    .groupBy(analyticsEvents.eventType);
  const [prevLeads] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(leads)
    .where(
      and(
        eq(leads.profileId, profileId),
        gte(leads.createdAt, prevSince),
        sql`${leads.createdAt} < ${since.toISOString()}`,
      ),
    );
  const [prevRevenue] = await db
    .select({ revenue: sql<number>`coalesce(sum(${orders.amountInr}), 0)::int` })
    .from(orders)
    .innerJoin(products, eq(orders.productId, products.id))
    .where(
      and(
        eq(products.profileId, profileId),
        eq(orders.paymentStatus, "paid"),
        gte(orders.createdAt, prevSince),
        sql`${orders.createdAt} < ${since.toISOString()}`,
      ),
    );

  // Build date buckets for the whole window.
  const seriesMap = new Map<string, DailyPoint>();
  for (let i = windowDays - 1; i >= 0; i--) {
    const date = utcDay(new Date(now.getTime() - i * 86_400_000));
    seriesMap.set(date, { date, label: dayLabel(date), views: 0, clicks: 0, dmClicks: 0, leads: 0, revenue: 0, dms: 0 });
  }

  let bioViews = 0;
  let linkClicks = 0;
  let dmLinkClicks = 0;
  const deviceCounts = new Map<string, number>();
  const referrerCounts = new Map<string, number>();

  for (const row of eventRows) {
    const bucket = seriesMap.get(row.day);
    if (row.eventType === "bio_view") {
      bioViews += row.count;
      if (bucket) bucket.views += row.count;
      if (row.deviceType) deviceCounts.set(row.deviceType, (deviceCounts.get(row.deviceType) ?? 0) + row.count);
      const ref = referrerHost(row.referrer);
      referrerCounts.set(ref, (referrerCounts.get(ref) ?? 0) + row.count);
    } else if (row.eventType === "block_click" || row.eventType === "short_click") {
      linkClicks += row.count;
      if (bucket) bucket.clicks += row.count;
    } else if (row.eventType === "dm_link_click") {
      dmLinkClicks += row.count;
      if (bucket) bucket.dmClicks += row.count;
    }
  }
  for (const row of revenueDaily) {
    const bucket = seriesMap.get(row.day);
    if (bucket) bucket.revenue += row.revenue;
  }
  for (const row of leadDaily) {
    const bucket = seriesMap.get(row.day);
    if (bucket) bucket.leads += row.count;
  }

  const leadsInWindow = leadTotal?.count ?? 0;
  const revenueInWindow = revenueRow?.revenue ?? 0;
  const prevViewCount = prevEvents.find((e) => e.eventType === "bio_view")?.count ?? 0;
  const prevClickCount = (prevEvents.find((e) => e.eventType === "block_click")?.count ?? 0) + (prevEvents.find((e) => e.eventType === "short_click")?.count ?? 0);

  const topLinks = await db
    .select({ slug: shortLinks.slug, title: shortLinks.title, clickCount: shortLinks.clickCount, targetUrl: shortLinks.targetUrl })
    .from(shortLinks)
    .where(eq(shortLinks.profileId, profileId))
    .orderBy(desc(shortLinks.clickCount))
    .limit(5);

  const topProducts = await db
    .select({
      id: products.id,
      title: products.title,
      orders: sql<number>`count(${orders.id})::int`,
      revenue: sql<number>`coalesce(sum(${orders.amountInr}), 0)::int`,
    })
    .from(products)
    .leftJoin(orders, and(eq(orders.productId, products.id), eq(orders.paymentStatus, "paid")))
    .where(eq(products.profileId, profileId))
    .groupBy(products.id, products.title)
    .orderBy(desc(sql`coalesce(sum(${orders.amountInr}), 0)`))
    .limit(5);

  return {
    days: windowDays,
    totals: {
      bioViews,
      linkClicks,
      avgCtr: bioViews > 0 ? Math.round((linkClicks / bioViews) * 1000) / 10 : 0,
      leads: leadsInWindow,
      revenue: revenueInWindow,
      paidOrders: revenueRow?.orders ?? 0,
      automationsFired: automationStats?.fired ?? 0,
      dmsSent: automationStats?.dms ?? 0,
      dmLinkClicks,
    },
    previous: {
      views: prevViewCount,
      clicks: prevClickCount,
      leads: prevLeads?.count ?? 0,
      revenue: prevRevenue?.revenue ?? 0,
    },
    series: Array.from(seriesMap.values()),
    devices: Array.from(deviceCounts.entries()).map(([name, value]) => ({ name: name[0]!.toUpperCase() + name.slice(1), value })),
    topReferrers: Array.from(referrerCounts.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 5),
    topLinks,
    topProducts,
  };
}

export type ActivityItem = {
  id: string;
  kind: "lead" | "order" | "automation" | "error";
  title: string;
  description: string;
  at: string;
};

export async function getRecentActivity(profileId: string, limit = 8): Promise<ActivityItem[]> {
  const [recentLeads, recentOrders, recentLogs] = await Promise.all([
    db.select().from(leads).where(eq(leads.profileId, profileId)).orderBy(desc(leads.createdAt)).limit(limit),
    db
      .select({
        id: orders.id,
        orderCode: orders.orderCode,
        buyerName: orders.buyerName,
        amountInr: orders.amountInr,
        status: orders.paymentStatus,
        method: orders.paymentMethod,
        createdAt: orders.createdAt,
        productTitle: products.title,
      })
      .from(orders)
      .innerJoin(products, eq(orders.productId, products.id))
      .where(eq(products.profileId, profileId))
      .orderBy(desc(orders.createdAt))
      .limit(limit),
    db
      .select({
        id: automationLogs.id,
        actionType: automationLogs.actionType,
        errorMessage: automationLogs.errorMessage,
        createdAt: automationLogs.createdAt,
        request: automationLogs.requestSummaryJson,
      })
      .from(automationLogs)
      .innerJoin(automations, eq(automationLogs.automationId, automations.id))
      .where(eq(automations.profileId, profileId))
      .orderBy(desc(automationLogs.createdAt))
      .limit(limit),
  ]);

  const items: ActivityItem[] = [];
  for (const lead of recentLeads) {
    items.push({
      id: `lead_${lead.id}`,
      kind: "lead",
      title: `New lead — ${lead.name || lead.igUsername || lead.email || lead.phone || "Unknown"}`,
      description: `${lead.source}${lead.email ? ` · ${lead.email}` : lead.phone ? ` · ${lead.phone}` : ""}`,
      at: lead.createdAt.toISOString(),
    });
  }
  for (const order of recentOrders) {
    items.push({
      id: `order_${order.id}`,
      kind: "order",
      title: `Order ${order.orderCode} — ${order.status.replaceAll("_", " ")}`,
      description: `${order.buyerName} · ${order.productTitle} · ₹${order.amountInr.toLocaleString("en-IN")}`,
      at: order.createdAt.toISOString(),
    });
  }
  for (const log of recentLogs) {
    if (log.actionType === "error") {
      items.push({
        id: `log_${log.id}`,
        kind: "error",
        title: "Automation error",
        description: log.errorMessage || "An automation step failed. Open Inbox to inspect.",
        at: log.createdAt.toISOString(),
      });
    } else if (log.actionType === "lead_capture" || log.actionType === "private_dm") {
      items.push({
        id: `log_${log.id}`,
        kind: "automation",
        title: log.actionType === "lead_capture" ? "Lead captured in DM" : "DM sent by automation",
        description: typeof log.request?.summary === "string" ? log.request.summary : "Instagram automation",
        at: log.createdAt.toISOString(),
      });
    }
  }
  return items.sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
}
