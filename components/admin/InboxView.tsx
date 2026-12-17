"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowDownRight,
  CheckCircle2,
  Clock,
  Inbox,
  Loader2,
  MessageCircle,
  RefreshCw,
  Search,
  Send,
  Webhook,
  Workflow,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/field";
import { EmptyState } from "@/components/ui/misc";
import type { AutomationLogActionType, AutomationRunStatus, WebhookProcessStatus } from "@/lib/domain";
import { cn, formatNumber, timeAgo } from "@/lib/utils";

export type InboxLogItem = {
  id: string;
  automationId: string | null;
  automationName: string | null;
  igUserId: string | null;
  igUsername: string | null;
  actionType: AutomationLogActionType;
  requestSummaryJson: Record<string, unknown>;
  responseStatus: number | null;
  errorMessage: string | null;
  createdAt: string;
};

export type InboxRunItem = {
  id: string;
  automationId: string;
  automationName: string;
  igUserId: string;
  igUsername: string | null;
  triggerText: string | null;
  currentNodeId: string | null;
  status: AutomationRunStatus;
  stateJson: { waiting?: { kind?: string; attempts?: number } };
  lastActionAt: string;
  createdAt: string;
};

export type InboxWebhookItem = {
  id: string;
  provider: string;
  externalEventId: string;
  processStatus: WebhookProcessStatus;
  retryCount: number;
  errorMessage: string | null;
  signatureValid: boolean;
  receivedAt: string;
  processedAt: string | null;
};

type Props = {
  logs: InboxLogItem[];
  runs: InboxRunItem[];
  webhooks: InboxWebhookItem[];
  stats: { total: number; active: number; triggers: number; dms: number; errors24h: number };
};

const ACTION_META: Record<AutomationLogActionType, { label: string; icon: React.ComponentType<{ className?: string }>; tone: string }> = {
  public_reply: { label: "Public reply", icon: MessageCircle, tone: "text-emerald-300 bg-emerald-500/12 border-emerald-500/30" },
  private_dm: { label: "Private DM", icon: Send, tone: "text-sky-300 bg-sky-500/12 border-sky-500/30" },
  quick_reply: { label: "Quick reply", icon: MessageCircle, tone: "text-violet-300 bg-violet-500/12 border-violet-500/30" },
  follow_gate: { label: "Follow gate", icon: CheckCircle2, tone: "text-amber-300 bg-amber-500/12 border-amber-500/30" },
  lead_capture: { label: "Lead capture", icon: Inbox, tone: "text-teal-300 bg-teal-500/12 border-teal-500/30" },
  ai_reply: { label: "AI reply", icon: Workflow, tone: "text-fuchsia-300 bg-fuchsia-500/12 border-fuchsia-500/30" },
  n8n_webhook: { label: "n8n webhook", icon: Webhook, tone: "text-orange-300 bg-orange-500/12 border-orange-500/30" },
  error: { label: "Error", icon: AlertCircle, tone: "text-red-300 bg-red-500/12 border-red-500/30" },
};

const RUN_STATUS_META: Record<AutomationRunStatus, { label: string; variant: "success" | "warning" | "secondary" | "destructive" | "info" }> = {
  running: { label: "Running", variant: "info" },
  waiting_reply: { label: "Waiting reply", variant: "warning" },
  completed: { label: "Completed", variant: "success" },
  failed: { label: "Failed", variant: "destructive" },
};

const WEBHOOK_STATUS_META: Record<WebhookProcessStatus, { label: string; variant: "success" | "warning" | "secondary" | "destructive" | "info" }> = {
  pending: { label: "Pending", variant: "secondary" },
  processing: { label: "Processing", variant: "info" },
  done: { label: "Done", variant: "success" },
  failed: { label: "Failed", variant: "destructive" },
};

export function InboxView({ logs, runs, webhooks, stats }: Props) {
  const router = useRouter();
  const [tab, setTab] = React.useState<"logs" | "runs" | "webhooks">("logs");
  const [search, setSearch] = React.useState("");
  const [logAction, setLogAction] = React.useState<AutomationLogActionType | "all">("all");
  const [expanded, setExpanded] = React.useState<string | null>(null);

  const filteredLogs = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((log) => {
      if (logAction !== "all" && log.actionType !== logAction) return false;
      if (!q) return true;
      return [
        log.automationName ?? "",
        log.igUsername ?? "",
        log.igUserId ?? "",
        log.errorMessage ?? "",
        JSON.stringify(log.requestSummaryJson),
      ].some((v) => v.toLowerCase().includes(q));
    });
  }, [logs, logAction, search]);

  const filteredRuns = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return runs.filter((run) => {
      if (!q) return true;
      return [run.automationName, run.igUsername ?? "", run.igUserId, run.triggerText ?? "", run.status].some((v) =>
        v.toLowerCase().includes(q),
      );
    });
  }, [runs, search]);

  const filteredWebhooks = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return webhooks.filter((event) => {
      if (!q) return true;
      return [event.externalEventId, event.provider, event.processStatus, event.errorMessage ?? ""].some((v) =>
        v.toLowerCase().includes(q),
      );
    });
  }, [webhooks, search]);

  const kpis = [
    { label: "Automations", value: String(stats.total), hint: `${stats.active} active` },
    { label: "Triggers", value: formatNumber(stats.triggers), hint: "all time" },
    { label: "DMs sent", value: formatNumber(stats.dms), hint: "all time" },
    { label: "Errors (24h)", value: String(stats.errors24h), hint: stats.errors24h > 0 ? "Needs attention" : "All clear", danger: stats.errors24h > 0 },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">Inbox &amp; logs</p>
          <h1 className="mt-1.5 text-2xl font-semibold tracking-tight sm:text-3xl">What your automations did</h1>
          <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">
            Every public reply, DM, lead capture and webhook attempt. Raw Meta webhooks are listed with signature and
            processing status for debugging.
          </p>
        </div>
        <Button variant="outline" onClick={() => router.refresh()}>
          <RefreshCw className="size-4" /> Refresh
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((k) => (
          <Card key={k.label} className="p-4">
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{k.label}</p>
            <p className={cn("mt-1 text-2xl font-semibold tracking-tight", k.danger ? "text-red-300" : "text-foreground")}>{k.value}</p>
            <p className="mt-1 text-[11px] text-muted-foreground">{k.hint}</p>
          </Card>
        ))}
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="inline-flex w-fit rounded-xl border border-border bg-card p-1" role="tablist" aria-label="Inbox sections">
          {(
            [
              { id: "logs", label: "Action logs", count: logs.length, icon: Workflow },
              { id: "runs", label: "Conversations", count: runs.length, icon: MessageCircle },
              { id: "webhooks", label: "Webhook events", count: webhooks.length, icon: Webhook },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                onClick={() => setTab(item.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold transition-colors",
                  tab === item.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="size-4" /> {item.label}
                <span className={cn("ml-0.5 rounded-full px-1.5 py-0.5 text-[10px]", tab === item.id ? "bg-black/20" : "bg-white/[0.06]")}>
                  {item.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          {tab === "logs" ? (
            <Select
              aria-label="Filter by action"
              value={logAction}
              onChange={(e) => setLogAction(e.target.value as AutomationLogActionType | "all")}
              className="sm:w-44"
            >
              <option value="all">All actions</option>
              {Object.entries(ACTION_META).map(([value, meta]) => (
                <option key={value} value={value}>
                  {meta.label}
                </option>
              ))}
            </Select>
          ) : null}
          <div className="relative sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search user, automation, error…"
              aria-label="Search inbox"
              className="pl-9"
            />
          </div>
        </div>
      </div>

      {tab === "logs" ? (
        filteredLogs.length === 0 ? (
          <EmptyState
            icon={<Workflow />}
            title={logs.length === 0 ? "No automation activity yet" : "No logs match your filters"}
            description={
              logs.length === 0
                ? "Once an active automation triggers, every public reply, DM and lead capture shows up here."
                : "Try a different action filter or clear your search."
            }
          />
        ) : (
          <div className="space-y-2">
            {filteredLogs.map((log) => {
              const meta = ACTION_META[log.actionType] ?? ACTION_META.error;
              const Icon = meta.icon;
              const open = expanded === log.id;
              return (
                <Card key={log.id} className={cn("overflow-hidden", log.actionType === "error" && "border-red-500/25")}>
                  <button
                    type="button"
                    onClick={() => setExpanded(open ? null : log.id)}
                    className="flex w-full flex-wrap items-center gap-2.5 px-4 py-3 text-left"
                    aria-expanded={open}
                  >
                    <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg border", meta.tone)}>
                      <Icon className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-semibold">{meta.label}</span>
                        <Badge variant="outline">{log.automationName ?? "Deleted automation"}</Badge>
                        {log.responseStatus ? <Badge variant={log.responseStatus < 300 ? "success" : "destructive"}>HTTP {log.responseStatus}</Badge> : null}
                      </span>
                      <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
                        {log.igUsername ? `@${log.igUsername}` : log.igUserId ? `IG user ${log.igUserId}` : "Unknown user"}
                        {log.errorMessage ? ` · ${log.errorMessage}` : ""}
                      </span>
                    </span>
                    <span className="shrink-0 text-[11px] text-muted-foreground">{timeAgo(log.createdAt)}</span>
                  </button>
                  {open ? (
                    <div className="border-t border-border bg-black/20 p-3.5">
                      <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Request summary</p>
                      <pre className="cf-scroll max-h-64 overflow-auto rounded-lg border border-border bg-black/40 p-2.5 font-mono text-[10px] leading-relaxed text-foreground/80">
                        {JSON.stringify(log.requestSummaryJson, null, 2)}
                      </pre>
                      {log.errorMessage ? (
                        <p className="mt-2 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-2 text-xs text-red-200">{log.errorMessage}</p>
                      ) : null}
                    </div>
                  ) : null}
                </Card>
              );
            })}
          </div>
        )
      ) : null}

      {tab === "runs" ? (
        filteredRuns.length === 0 ? (
          <EmptyState
            icon={<MessageCircle />}
            title="No conversations yet"
            description="Each triggered conversation appears here with its current node, waiting state and outcome."
          />
        ) : (
          <div className="space-y-2">
            {filteredRuns.map((run) => {
              const meta = RUN_STATUS_META[run.status];
              return (
                <Card key={run.id} className="p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={meta.variant}>{meta.label}</Badge>
                    <Badge variant="outline">{run.automationName}</Badge>
                    <span className="text-sm font-medium">{run.igUsername ? `@${run.igUsername}` : run.igUserId}</span>
                    <span className="ml-auto text-[11px] text-muted-foreground">Started {timeAgo(run.createdAt)}</span>
                  </div>
                  <p className="mt-2 line-clamp-2 text-sm text-foreground/85">
                    {run.triggerText ? `“${run.triggerText}”` : "No trigger text stored."}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="size-3" /> Last action {timeAgo(run.lastActionAt)}
                    </span>
                    {run.currentNodeId ? <span className="font-mono">Node: {run.currentNodeId}</span> : null}
                    {run.stateJson?.waiting?.kind ? (
                      <span className="inline-flex items-center gap-1 text-amber-200/90">
                        <ArrowDownRight className="size-3" /> Waiting for {run.stateJson.waiting.kind}
                        {typeof run.stateJson.waiting.attempts === "number" ? ` (attempt ${run.stateJson.waiting.attempts})` : ""}
                      </span>
                    ) : null}
                  </div>
                </Card>
              );
            })}
          </div>
        )
      ) : null}

      {tab === "webhooks" ? (
        filteredWebhooks.length === 0 ? (
          <EmptyState
            icon={<Webhook />}
            title="No webhook events yet"
            description="Meta webhook deliveries land here first. Signature verification and idempotency happen before processing."
          />
        ) : (
          <div className="space-y-2">
            {filteredWebhooks.map((event) => {
              const meta = WEBHOOK_STATUS_META[event.processStatus];
              return (
                <Card key={event.id} className={cn("p-3.5", event.processStatus === "failed" && "border-red-500/25")}>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={meta.variant}>{meta.label}</Badge>
                    <Badge variant={event.signatureValid ? "success" : "destructive"}>
                      {event.signatureValid ? "Signature valid" : "Signature invalid"}
                    </Badge>
                    <Badge variant="outline">{event.provider}</Badge>
                    <span className="font-mono text-[11px] text-muted-foreground">{event.externalEventId}</span>
                    <span className="ml-auto text-[11px] text-muted-foreground">{timeAgo(event.receivedAt)}</span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                    <span>Received {new Date(event.receivedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</span>
                    {event.processedAt ? <span>Processed {timeAgo(event.processedAt)}</span> : null}
                    {event.retryCount > 0 ? <span className="text-amber-200/90">Retries: {event.retryCount}</span> : null}
                  </div>
                  {event.errorMessage ? (
                    <p className="mt-2 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-2 text-[11px] text-red-200">{event.errorMessage}</p>
                  ) : null}
                </Card>
              );
            })}
          </div>
        )
      ) : null}

      <p className="flex items-center justify-center gap-1.5 text-center text-[11px] text-muted-foreground">
        <Loader2 className="size-3" /> Logs are read-only. Use the queue cron endpoint to retry failed webhook events.
      </p>
    </div>
  );
}
