"use client";

import * as React from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { DailyPoint, DashboardMetrics } from "@/lib/data/analytics";
import { formatInr } from "@/lib/utils";

const AXIS = { stroke: "#6b6b7b", fontSize: 11 };
const GRID = "rgba(255,255,255,0.06)";
const TOOLTIP_STYLE: React.CSSProperties = {
  background: "#15151c",
  border: "1px solid #2a2a35",
  borderRadius: 12,
  fontSize: 12,
  color: "#f4f4f6",
  boxShadow: "0 16px 40px -16px rgba(0,0,0,0.8)",
};

const DEVICE_COLORS = ["#f04444", "#8b5cf6", "#38bdf8", "#fbbf24"];

function niceNumber(value: number): string {
  if (Math.abs(value) >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (Math.abs(value) >= 1_000) return `${(value / 1_000).toFixed(value >= 10_000 ? 0 : 1)}k`;
  return String(value);
}

function ChartTooltip({
  active,
  payload,
  label,
  currencyKeys = [],
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number | string; color?: string; dataKey?: string | number }>;
  label?: string | number;
  currencyKeys?: string[];
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div style={TOOLTIP_STYLE} className="px-3 py-2">
      {label !== undefined ? <p className="mb-1 text-[11px] font-semibold text-white/90">{label}</p> : null}
      <div className="space-y-0.5">
        {payload.map((entry, i) => (
          <p key={`${entry.dataKey ?? i}`} className="flex items-center gap-2 text-[11px] text-white/75">
            <span className="size-2 rounded-full" style={{ background: entry.color ?? "#f04444" }} />
            <span className="capitalize">{entry.name}</span>
            <span className="ml-auto pl-3 font-semibold text-white">
              {currencyKeys.includes(String(entry.dataKey))
                ? formatInr(Number(entry.value ?? 0))
                : Number(entry.value ?? 0).toLocaleString("en-IN")}
            </span>
          </p>
        ))}
      </div>
    </div>
  );
}

export function DashboardCharts({
  series,
  devices,
  referrers,
  days,
}: {
  series: DailyPoint[];
  devices: DashboardMetrics["devices"];
  referrers: DashboardMetrics["topReferrers"];
  days: number;
}) {
  const hasTraffic = series.some((d) => d.views + d.clicks + d.leads + d.dms > 0);
  const deviceTotal = devices.reduce((sum, d) => sum + d.value, 0);
  const referrerData = referrers.slice(0, 6);

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <CardHeader className="flex-row items-start justify-between gap-3">
          <div>
            <CardTitle>Traffic &amp; conversions</CardTitle>
            <CardDescription>Daily bio views, link clicks, leads and automation DMs · last {days} days</CardDescription>
          </div>
          <div className="hidden items-center gap-3 text-[11px] text-muted-foreground sm:flex">
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-[#f04444]" /> Views
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-[#8b5cf6]" /> Clicks
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-[#34d399]" /> Leads
            </span>
          </div>
        </CardHeader>
        <CardContent>
          {hasTraffic ? (
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={series} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="cfViews" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#f04444" stopOpacity={0.35} />
                      <stop offset="100%" stopColor="#f04444" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="cfClicks" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#8b5cf6" stopOpacity={0.3} />
                      <stop offset="100%" stopColor="#8b5cf6" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="cfLeads" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#34d399" stopOpacity={0.28} />
                      <stop offset="100%" stopColor="#34d399" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={false} />
                  <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} minTickGap={24} />
                  <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} width={44} tickFormatter={(v) => niceNumber(Number(v))} />
                  <Tooltip content={<ChartTooltip />} cursor={{ stroke: "rgba(255,255,255,0.16)", strokeDasharray: "4 4" }} />
                  <Area type="monotone" dataKey="views" name="Views" stroke="#f04444" strokeWidth={2} fill="url(#cfViews)" activeDot={{ r: 3 }} />
                  <Area type="monotone" dataKey="clicks" name="Clicks" stroke="#8b5cf6" strokeWidth={2} fill="url(#cfClicks)" activeDot={{ r: 3 }} />
                  <Area type="monotone" dataKey="leads" name="Leads" stroke="#34d399" strokeWidth={2} fill="url(#cfLeads)" activeDot={{ r: 3 }} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex h-[260px] flex-col items-center justify-center rounded-xl border border-dashed border-border text-center">
              <p className="text-sm font-medium">No traffic data yet</p>
              <p className="mt-1 max-w-xs text-xs text-muted-foreground">
                Share your bio link on Instagram or WhatsApp — views and clicks will show up here in real time.
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Devices</CardTitle>
            <CardDescription className="text-xs">Where visitors open your page</CardDescription>
          </CardHeader>
          <CardContent>
            {deviceTotal > 0 ? (
              <div className="flex items-center gap-4">
                <div className="h-[128px] w-[128px] shrink-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={devices}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={38}
                        outerRadius={58}
                        paddingAngle={3}
                        stroke="none"
                      >
                        {devices.map((entry, i) => (
                          <Cell key={entry.name} fill={DEVICE_COLORS[i % DEVICE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip content={<ChartTooltip />} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <ul className="min-w-0 flex-1 space-y-1.5 text-xs">
                  {devices.map((d, i) => (
                    <li key={d.name} className="flex items-center gap-2">
                      <span className="size-2 rounded-full" style={{ background: DEVICE_COLORS[i % DEVICE_COLORS.length] }} />
                      <span className="capitalize text-muted-foreground">{d.name}</span>
                      <span className="ml-auto font-semibold text-foreground">
                        {Math.round((d.value / deviceTotal) * 100)}%
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="py-6 text-center text-xs text-muted-foreground">No device data yet.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Top referrers</CardTitle>
            <CardDescription className="text-xs">Where your visitors come from</CardDescription>
          </CardHeader>
          <CardContent>
            {referrerData.length > 0 ? (
              <div className="h-[136px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={referrerData} layout="vertical" margin={{ top: 0, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={GRID} horizontal={false} />
                    <XAxis type="number" hide allowDecimals={false} />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={104}
                      tick={{ fill: "#a1a1aa", fontSize: 10 }}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v) => (String(v).length > 16 ? `${String(v).slice(0, 15)}…` : String(v))}
                    />
                    <Tooltip content={<ChartTooltip />} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
                    <Bar dataKey="value" name="Views" fill="#38bdf8" radius={[0, 4, 4, 0]} barSize={12} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="py-6 text-center text-xs text-muted-foreground">No referrer data yet.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export function RevenueBarChart({ series }: { series: DailyPoint[] }) {
  const hasRevenue = series.some((d) => d.revenue > 0);
  if (!hasRevenue) {
    return (
      <div className="flex h-[200px] flex-col items-center justify-center rounded-xl border border-dashed border-border text-center">
        <p className="text-sm font-medium">No paid orders in this window</p>
        <p className="mt-1 max-w-xs text-xs text-muted-foreground">
          Verified UPI orders and paid gateway orders appear here by day.
        </p>
      </div>
    );
  }
  return (
    <div className="h-[200px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={series} margin={{ top: 8, right: 8, left: -10, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={false} />
          <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} minTickGap={24} />
          <YAxis tick={AXIS} tickLine={false} axisLine={false} width={56} tickFormatter={(v) => `₹${niceNumber(Number(v))}`} />
          <Tooltip content={<ChartTooltip currencyKeys={["revenue"]} />} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
          <Bar dataKey="revenue" name="Revenue" fill="#34d399" radius={[5, 5, 0, 0]} maxBarSize={26} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
