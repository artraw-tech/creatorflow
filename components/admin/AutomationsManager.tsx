"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowUpRight,
  Camera,
  Copy,
  Loader2,
  MessageCircle,
  Pause,
  Play,
  Plus,
  Sparkles,
  Trash2,
  Workflow,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { FLOW_TEMPLATES } from "@/lib/automation/default-flow";
import { createEmptyFlow, type AutomationStatus, type MatchMode, type TriggerType } from "@/lib/automation/types";
import { cn, formatNumber, timeAgo } from "@/lib/utils";

export type AdminAutomation = {
  id: string;
  name: string;
  triggerType: TriggerType;
  postScope: "any" | "specific";
  targetMediaId: string | null;
  matchMode: MatchMode;
  keywords: string[];
  cooldownMinutes: number;
  status: AutomationStatus;
  igAccountId: string | null;
  igUsername: string | null;
  statsTriggers: number;
  statsDmsSent: number;
  statsClicks: number;
  flowJson: unknown;
  updatedAt: string;
};

type Props = {
  automations: AdminAutomation[];
  igAccounts: { id: string; igUsername: string; isActive: boolean }[];
  stats: { total: number; active: number; triggers: number; dms: number; errors24h: number };
  username: string;
  linkSlugs: string[];
};

const TRIGGER_LABEL: Record<TriggerType, string> = {
  comment: "Comment",
  dm: "Direct message",
  story_reply: "Story reply",
};

const MATCH_LABEL: Record<MatchMode, string> = {
  contains: "contains",
  exact: "exact match",
  starts_with: "starts with",
  regex: "regex",
  any: "any message",
};

const STATUS_META: Record<AutomationStatus, { label: string; variant: "success" | "warning" | "secondary" }> = {
  active: { label: "Active", variant: "success" },
  paused: { label: "Paused", variant: "warning" },
  draft: { label: "Draft", variant: "secondary" },
};

export function AutomationsManager({ automations, igAccounts, stats, username, linkSlugs }: Props) {
  const router = useRouter();
  const [creating, setCreating] = React.useState<string | null>(null);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const hasAccount = igAccounts.length > 0;
  const defaultSlug = linkSlugs[0] ?? "guide";

  const createFromTemplate = async (templateId: string) => {
    if (creating) return;
    const template = FLOW_TEMPLATES.find((t) => t.id === templateId);
    if (!template) return;
    setCreating(templateId);
    try {
      const flow =
        template.id === "comment-dm"
          ? template.build({ username, linkSlug: defaultSlug, resourceName: "free guide" })
          : template.id === "story-lead"
            ? template.build({ username, linkSlug: defaultSlug, resourceName: "free guide" })
            : template.build();
      const res = await fetch("/api/admin/automations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: template.name,
          triggerType: template.triggerType,
          postScope: template.postScope,
          matchMode: template.matchMode,
          keywords: template.keywords,
          cooldownMinutes: 0,
          status: "draft",
          flow,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; id?: string; error?: string };
      if (!res.ok || !data.ok || !data.id) {
        toast.error(data.error ?? "Could not create the automation.");
        return;
      }
      toast.success("Automation created — customise it now.");
      router.push(`/admin/automations/${data.id}`);
    } catch {
      toast.error("Network error. Please try again.");
    } finally {
      setCreating(null);
    }
  };

  const createBlank = async () => {
    if (creating) return;
    setCreating("blank");
    try {
      const res = await fetch("/api/admin/automations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Untitled automation",
          triggerType: "comment",
          postScope: "any",
          matchMode: "any",
          keywords: [],
          cooldownMinutes: 0,
          status: "draft",
          flow: createEmptyFlow(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; id?: string; error?: string };
      if (!res.ok || !data.ok || !data.id) {
        toast.error(data.error ?? "Could not create the automation.");
        return;
      }
      router.push(`/admin/automations/${data.id}`);
    } catch {
      toast.error("Network error. Please try again.");
    } finally {
      setCreating(null);
    }
  };

  const setStatus = async (automation: AdminAutomation, status: AutomationStatus) => {
    if (busyId) return;
    if (status === "active" && !automation.igAccountId) {
      toast.error("Connect an Instagram account and select it in the editor before activating.");
      return;
    }
    setBusyId(automation.id);
    try {
      const res = await fetch(`/api/admin/automations/${encodeURIComponent(automation.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        toast.error(data.error ?? "Could not update the automation.");
        return;
      }
      toast.success(status === "active" ? "Automation is live." : status === "paused" ? "Automation paused." : "Moved to drafts.");
      router.refresh();
    } catch {
      toast.error("Network error. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const duplicate = async (automation: AdminAutomation) => {
    if (busyId) return;
    setBusyId(automation.id);
    try {
      const res = await fetch("/api/admin/automations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: `${automation.name} (copy)`.slice(0, 80),
          triggerType: automation.triggerType,
          postScope: automation.postScope,
          targetMediaId: automation.targetMediaId ?? "",
          matchMode: automation.matchMode,
          keywords: automation.keywords,
          cooldownMinutes: automation.cooldownMinutes,
          status: "draft",
          igAccountId: automation.igAccountId ?? "",
          flow: automation.flowJson,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; id?: string; error?: string };
      if (!res.ok || !data.ok) {
        toast.error(data.error ?? "Could not duplicate the automation.");
        return;
      }
      toast.success("Automation duplicated as a draft.");
      router.refresh();
    } catch {
      toast.error("Network error. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (automation: AdminAutomation) => {
    if (busyId) return;
    if (!window.confirm(`Delete “${automation.name}”? Runs and logs for it will also be removed.`)) return;
    setBusyId(automation.id);
    try {
      const res = await fetch(`/api/admin/automations/${encodeURIComponent(automation.id)}`, { method: "DELETE" });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        toast.error(data.error ?? "Could not delete the automation.");
        return;
      }
      toast.success("Automation deleted.");
      router.refresh();
    } catch {
      toast.error("Network error. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const kpis = [
    { label: "Automations", value: String(stats.total), hint: `${stats.active} active`, tone: "text-foreground" },
    { label: "Triggers", value: formatNumber(stats.triggers), hint: "all time", tone: "text-foreground" },
    { label: "DMs sent", value: formatNumber(stats.dms), hint: "all time", tone: "text-foreground" },
    {
      label: "Errors (24h)",
      value: String(stats.errors24h),
      hint: stats.errors24h > 0 ? "Check Inbox & logs" : "All clear",
      tone: stats.errors24h > 0 ? "text-red-300" : "text-emerald-300",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">Instagram automation</p>
          <h1 className="mt-1.5 text-2xl font-semibold tracking-tight sm:text-3xl">Comment &amp; DM funnels</h1>
          <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">
            Turn comments, story replies and DMs into leads and customers. Official Meta Graph API only — no
            scrapers, no password sharing.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" asChild>
            <Link href="/admin/inbox">
              <MessageCircle className="size-4" /> Inbox &amp; logs
            </Link>
          </Button>
          <Button onClick={() => void createBlank()} disabled={creating !== null}>
            {creating === "blank" ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
            Blank automation
          </Button>
        </div>
      </div>

      {!hasAccount ? (
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/[0.07] px-4 py-3.5 sm:flex-row sm:items-center">
          <p className="flex items-start gap-2.5 text-sm text-amber-100">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-300" />
            <span>
              No Instagram account connected yet. Build and dry-run flows now, then connect an account in Settings to
              activate them. Requires an Instagram Business/Creator account and a free Meta app.
            </span>
          </p>
          <Button asChild variant="outline" size="sm" className="shrink-0 border-amber-500/30 text-amber-100">
            <Link href="/admin/settings#instagram">
              <Camera className="size-3.5" /> Connect Instagram
            </Link>
          </Button>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((k) => (
          <Card key={k.label} className="p-4">
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{k.label}</p>
            <p className={cn("mt-1 text-2xl font-semibold tracking-tight", k.tone)}>{k.value}</p>
            <p className="mt-1 text-[11px] text-muted-foreground">{k.hint}</p>
          </Card>
        ))}
      </div>

      {/* Templates */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-lg bg-violet-500/12 text-violet-300">
              <Sparkles className="size-4" />
            </span>
            <div>
              <CardTitle>Start from a proven flow</CardTitle>
              <CardDescription>One click creates a draft you can rename, rewire and dry-run.</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 md:grid-cols-3">
            {FLOW_TEMPLATES.map((template) => {
              const busy = creating === template.id;
              return (
                <div
                  key={template.id}
                  className="flex flex-col rounded-xl border border-border bg-black/15 p-4 transition-colors hover:border-white/20"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <Zap className="size-4" />
                    </span>
                    <Badge variant="outline">{TRIGGER_LABEL[template.triggerType]}</Badge>
                  </div>
                  <h3 className="mt-3 text-sm font-semibold leading-snug">{template.name}</h3>
                  <p className="mt-1 flex-1 text-xs leading-relaxed text-muted-foreground">{template.description}</p>
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-3.5"
                    onClick={() => void createFromTemplate(template.id)}
                    disabled={creating !== null}
                  >
                    {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Plus className="size-3.5" />}
                    {busy ? "Creating…" : "Use template"}
                  </Button>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Automations list */}
      {automations.length === 0 ? (
        <Card className="p-10 text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-2xl border border-border bg-white/[0.04] text-primary">
            <Workflow className="size-5" />
          </span>
          <h2 className="mt-4 text-lg font-semibold">No automations yet</h2>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
            Start with the Comment → DM template: someone comments LINK, they get a public reply and a private DM with
            your guide.
          </p>
          <Button className="mt-5" onClick={() => void createFromTemplate("comment-dm")} disabled={creating !== null}>
            {creating === "comment-dm" ? <Loader2 className="size-4 animate-spin" /> : <Zap className="size-4" />}
            Create the comment → DM flow
          </Button>
        </Card>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {automations.map((automation) => {
            const statusMeta = STATUS_META[automation.status];
            const busy = busyId === automation.id;
            return (
              <Card key={automation.id} className="flex flex-col p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate text-base font-semibold">{automation.name}</h2>
                      <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                    </div>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      Updated {timeAgo(automation.updatedAt)} · {TRIGGER_LABEL[automation.triggerType]} ·{" "}
                      {MATCH_LABEL[automation.matchMode]}
                      {automation.cooldownMinutes > 0 ? ` · ${automation.cooldownMinutes}m cooldown` : ""}
                    </p>
                  </div>
                  <Badge variant={automation.igAccountId ? "outline" : "warning"} className="shrink-0">
                    {automation.igAccountId ? `@${automation.igUsername ?? "connected"}` : "No IG account"}
                  </Badge>
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {automation.matchMode === "any" ? (
                    <Badge variant="secondary">Any message</Badge>
                  ) : automation.keywords.length === 0 ? (
                    <Badge variant="destructive">No keywords</Badge>
                  ) : (
                    automation.keywords.slice(0, 6).map((k) => (
                      <span
                        key={k}
                        className="rounded-md border border-border bg-black/25 px-2 py-0.5 font-mono text-[11px] text-foreground/80"
                      >
                        {k}
                      </span>
                    ))
                  )}
                  {automation.keywords.length > 6 ? (
                    <span className="text-[11px] text-muted-foreground">+{automation.keywords.length - 6} more</span>
                  ) : null}
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-border bg-black/15 p-3 text-center">
                  <div>
                    <p className="text-lg font-semibold leading-none">{formatNumber(automation.statsTriggers)}</p>
                    <p className="mt-1 text-[10px] uppercase tracking-wider text-muted-foreground">Triggers</p>
                  </div>
                  <div className="border-x border-border">
                    <p className="text-lg font-semibold leading-none">{formatNumber(automation.statsDmsSent)}</p>
                    <p className="mt-1 text-[10px] uppercase tracking-wider text-muted-foreground">DMs</p>
                  </div>
                  <div>
                    <p className="text-lg font-semibold leading-none">{formatNumber(automation.statsClicks)}</p>
                    <p className="mt-1 text-[10px] uppercase tracking-wider text-muted-foreground">Clicks</p>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-border pt-3">
                  <Button size="sm" asChild className="flex-1">
                    <Link href={`/admin/automations/${automation.id}`}>
                      <Workflow className="size-3.5" /> Open builder
                    </Link>
                  </Button>
                  {automation.status === "active" ? (
                    <Button size="sm" variant="outline" onClick={() => void setStatus(automation, "paused")} disabled={busy}>
                      {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Pause className="size-3.5" />} Pause
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void setStatus(automation, "active")}
                      disabled={busy}
                      title={automation.igAccountId ? "Activate" : "Select an Instagram account in the builder first"}
                    >
                      {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Play className="size-3.5" />} Activate
                    </Button>
                  )}
                  <Button
                    size="icon-sm"
                    variant="outline"
                    onClick={() => void duplicate(automation)}
                    disabled={busy}
                    aria-label={`Duplicate ${automation.name}`}
                    title="Duplicate"
                  >
                    <Copy className="size-3.5" />
                  </Button>
                  <Button
                    size="icon-sm"
                    variant="outline"
                    onClick={() => void remove(automation)}
                    disabled={busy}
                    aria-label={`Delete ${automation.name}`}
                    title="Delete"
                    className="text-muted-foreground hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-300"
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <p className="flex items-center justify-center gap-1.5 text-center text-[11px] text-muted-foreground">
        <ArrowUpRight className="size-3" /> All automations use official Meta webhooks with signature verification and a
        durable queue. Nothing here scrapes Instagram.
      </p>
    </div>
  );
}
