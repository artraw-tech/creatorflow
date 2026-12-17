"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Background,
  Controls,
  Handle,
  MarkerType,
  MiniMap,
  Position,
  ReactFlow,
  addEdge,
  useEdgesState,
  useNodesState,
  type Connection,
  type Edge,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  ArrowLeft,
  Bot,
  Camera,
  Check,
  ChevronDown,
  CircleStop,
  Clock,
  Copy,
  GitBranch,
  Globe,
  HelpCircle,
  Loader2,
  Mail,
  MessageCircle,
  MessagesSquare,
  Play,
  Plus,
  Save,
  Send,
  Sparkles,
  Trash2,
  UserCheck,
  Webhook,
  Workflow,
  X,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Field, FieldHint, Input, Label, Select, Textarea } from "@/components/ui/field";
import { Switch, SwitchRow } from "@/components/ui/switch";
import {
  META_LIMITS,
  parseFlow,
  type AutomationFlow,
  type AutomationStatus,
  type FlowNodeType,
  type MatchMode,
  type PostScope,
  type TriggerType,
} from "@/lib/automation/types";
import type { SimulationResult } from "@/lib/automation/simulator";
import { cn, timeAgo } from "@/lib/utils";

/* -------------------------------------------------------------------------- */
/*  Types                                                                     */
/* -------------------------------------------------------------------------- */

type BuilderNodeData = {
  label: string;
  config: Record<string, unknown>;
  nodeType: FlowNodeType;
};

type BuilderNode = Node<BuilderNodeData, "flowNode">;
type BuilderEdge = Edge;

export type FlowBuilderAutomation = {
  id: string;
  name: string;
  triggerType: TriggerType;
  postScope: PostScope;
  targetMediaId: string | null;
  matchMode: MatchMode;
  keywords: string[];
  cooldownMinutes: number;
  status: AutomationStatus;
  igAccountId: string | null;
  updatedAt: string;
  flow: AutomationFlow;
};

type Props = {
  automation: FlowBuilderAutomation;
  igAccounts: { id: string; igUsername: string; isActive: boolean }[];
  linkSlugs: { slug: string; title: string | null }[];
  username: string;
};

/* -------------------------------------------------------------------------- */
/*  Node metadata + defaults                                                  */
/* -------------------------------------------------------------------------- */

const TRIGGER_LABEL: Record<TriggerType, string> = {
  comment: "Post comment",
  dm: "Direct message",
  story_reply: "Story reply",
};

const MATCH_LABEL: Record<MatchMode, string> = {
  contains: "Contains keyword",
  exact: "Exact match",
  starts_with: "Starts with",
  regex: "Regex (safe)",
  any: "Any message",
};

const NODE_META: Record<
  FlowNodeType,
  { label: string; description: string; icon: React.ComponentType<{ className?: string }>; tone: string }
> = {
  trigger: { label: "Trigger", description: "Where the flow starts", icon: Zap, tone: "border-primary/40 bg-primary/[0.08] text-primary" },
  condition: { label: "Keyword filter", description: "Branch on the message text", icon: GitBranch, tone: "border-violet-500/40 bg-violet-500/[0.08] text-violet-300" },
  delay: { label: "Delay", description: "Wait before continuing", icon: Clock, tone: "border-sky-500/40 bg-sky-500/[0.08] text-sky-300" },
  public_reply: { label: "Public reply", description: "Reply under the comment", icon: MessageCircle, tone: "border-emerald-500/40 bg-emerald-500/[0.08] text-emerald-300" },
  send_dm: { label: "Send DM", description: "Private message + buttons", icon: Send, tone: "border-primary/40 bg-primary/[0.08] text-primary" },
  follow_gate: { label: "Follow gate", description: "Ask for a follow (soft)", icon: UserCheck, tone: "border-amber-500/40 bg-amber-500/[0.08] text-amber-300" },
  collect_lead: { label: "Collect lead", description: "Capture email or phone", icon: Mail, tone: "border-teal-500/40 bg-teal-500/[0.08] text-teal-300" },
  ai_reply: { label: "AI reply", description: "Answer with AI + fallback", icon: Bot, tone: "border-fuchsia-500/40 bg-fuchsia-500/[0.08] text-fuchsia-300" },
  webhook: { label: "Outbound webhook", description: "Send data to n8n / Zapier", icon: Webhook, tone: "border-orange-500/40 bg-orange-500/[0.08] text-orange-300" },
  end: { label: "End", description: "Stop this branch", icon: CircleStop, tone: "border-border bg-white/[0.04] text-muted-foreground" },
};

const BRANCHES: Partial<Record<FlowNodeType, { id: string; label: string; top: string }[]>> = {
  condition: [
    { id: "true", label: "Match", top: "34%" },
    { id: "false", label: "No match", top: "70%" },
  ],
  follow_gate: [
    { id: "followed", label: "Followed", top: "34%" },
    { id: "skip", label: "Skipped", top: "70%" },
  ],
  collect_lead: [
    { id: "valid", label: "Valid", top: "34%" },
    { id: "invalid", label: "Invalid", top: "70%" },
  ],
};

function defaultConfig(type: FlowNodeType): Record<string, unknown> {
  switch (type) {
    case "trigger":
      return {};
    case "condition":
      return { keywords: ["LINK"], matchMode: "contains", field: "trigger_text" };
    case "delay":
      return { amount: 5, unit: "seconds" };
    case "public_reply":
      return { replies: ["Just sent it to your DMs! 📩", "Check your inbox — it's on the way!", "Sent! Let me know if you don't see it."] };
    case "send_dm":
      return {
        text: "Hey {{first_name}} 👋\n\nHere's the link I promised. Tap below to grab it!",
        imageUrl: "",
        buttons: [{ type: "url", title: "Open now", payload: "", linkSlug: "" }],
      };
    case "follow_gate":
      return {
        message: "One quick thing — are you following me? Tap below so I can keep sending free resources.",
        followedLabel: "I followed ✅",
        skipLabel: "Skip for now",
        checkApi: false,
      };
    case "collect_lead":
      return {
        field: "email",
        prompt: "Where should I send it? Reply with your best email 💌",
        invalidPrompt: "That doesn't look like an email — try again like name@example.com",
        tags: ["instagram-dm"],
      };
    case "ai_reply":
      return {
        systemPrompt: "You are a friendly creator assistant. Answer briefly using only known facts. Invite the user to ask about pricing.",
        fallbackMessage: "Thanks for your message! I'll get back to you shortly.",
        includeRecentLead: false,
      };
    case "webhook":
      return { url: "", useGlobalSecret: true, includeLead: true };
    case "end":
    default:
      return {};
  }
}

const NODE_TYPES = ["trigger", "condition", "public_reply", "send_dm", "delay", "follow_gate", "collect_lead", "ai_reply", "webhook", "end"] as const;

/* -------------------------------------------------------------------------- */
/*  Helpers                                                                   */
/* -------------------------------------------------------------------------- */

function newId(prefix: string): string {
  try {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  } catch {
    return `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  }
}

function edgeLabel(handle: string | null | undefined): string | undefined {
  switch (handle) {
    case "true":
      return "Match";
    case "false":
      return "No match";
    case "followed":
      return "Followed";
    case "skip":
      return "Skipped";
    case "valid":
      return "Valid";
    case "invalid":
      return "Invalid";
    default:
      return undefined;
  }
}

function edgeFor(connection: Connection, sourceHandle: string | null | undefined, targetHandle: string | null | undefined): BuilderEdge {
  return {
    id: newId("e"),
    source: connection.source,
    target: connection.target,
    ...(sourceHandle ? { sourceHandle } : {}),
    ...(targetHandle ? { targetHandle } : {}),
    type: "smoothstep",
    markerEnd: { type: MarkerType.ArrowClosed, width: 16, height: 16, color: "#7c7c8c" },
    ...(edgeLabel(sourceHandle) ? { label: edgeLabel(sourceHandle), labelStyle: { fill: "#a7a7b7", fontSize: 10, fontWeight: 600 }, labelBgStyle: { fill: "#141419" }, labelBgPadding: [4, 2] as [number, number], labelBgBorderRadius: 4 } : {}),
  };
}

function toBuilderNodes(flow: AutomationFlow): BuilderNode[] {
  return flow.nodes.map((node) => ({
    id: node.id,
    type: "flowNode",
    position: node.position,
    data: {
      label: node.data.label,
      config: JSON.parse(JSON.stringify(node.data.config)) as Record<string, unknown>,
      nodeType: node.type,
    },
  }));
}

function toBuilderEdges(flow: AutomationFlow): BuilderEdge[] {
  return flow.edges.map((edge) => ({
    id: edge.id,
    source: edge.source,
    target: edge.target,
    ...(edge.sourceHandle ? { sourceHandle: edge.sourceHandle } : {}),
    ...(edge.targetHandle ? { targetHandle: edge.targetHandle } : {}),
    type: "smoothstep",
    markerEnd: { type: MarkerType.ArrowClosed, width: 16, height: 16, color: "#7c7c8c" },
    ...(edgeLabel(edge.sourceHandle) ? { label: edgeLabel(edge.sourceHandle), labelStyle: { fill: "#a7a7b7", fontSize: 10, fontWeight: 600 }, labelBgStyle: { fill: "#141419" }, labelBgPadding: [4, 2] as [number, number], labelBgBorderRadius: 4 } : {}),
  }));
}

/* -------------------------------------------------------------------------- */
/*  Custom node                                                               */
/* -------------------------------------------------------------------------- */

function FlowNodeCard({ data, selected }: NodeProps<BuilderNode>) {
  const meta = NODE_META[data.nodeType];
  const Icon = meta.icon;
  const branches = BRANCHES[data.nodeType];
  const cfg = data.config;
  let summary = "";
  switch (data.nodeType) {
    case "trigger":
      summary = TRIGGER_LABEL[(cfg.triggerType as TriggerType) ?? "comment"] ?? "Post comment";
      break;
    case "condition":
      summary = Array.isArray(cfg.keywords) && cfg.keywords.length > 0 ? (cfg.keywords as string[]).slice(0, 4).join(", ") : "Any text";
      break;
    case "delay":
      summary = `${cfg.amount ?? 5} ${cfg.unit ?? "seconds"}`;
      break;
    case "public_reply":
      summary = `${Array.isArray(cfg.replies) ? cfg.replies.length : 0} reply variants`;
      break;
    case "send_dm":
      summary = String(cfg.text ?? "").slice(0, 68) || "No message yet";
      break;
    case "follow_gate":
      summary = String(cfg.message ?? "").slice(0, 68);
      break;
    case "collect_lead":
      summary = `Ask for ${cfg.field === "phone" ? "phone / WhatsApp" : "email"}`;
      break;
    case "ai_reply":
      summary = String(cfg.fallbackMessage ?? "").slice(0, 68) || "AI answer";
      break;
    case "webhook":
      summary = String(cfg.url ?? "") || "Global n8n webhook";
      break;
    default:
      summary = "Stops this branch";
  }

  return (
    <div
      className={cn(
        "w-[230px] rounded-xl border bg-[#101014] shadow-[0_18px_40px_-20px_rgba(0,0,0,0.9)] transition-shadow",
        selected ? "border-primary ring-2 ring-primary/30" : "border-white/12",
      )}
    >
      {data.nodeType !== "trigger" ? (
        <Handle type="target" position={Position.Left} className="!size-2.5 !border-2 !border-[#101014] !bg-[#7c7c8c]" />
      ) : null}

      <div className="flex items-center gap-2 border-b border-white/8 px-3 py-2.5">
        <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-lg border", meta.tone)}>
          <Icon className="size-3.5" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-[12px] font-semibold leading-tight text-foreground">{data.label || meta.label}</p>
          <p className="text-[9px] font-medium uppercase tracking-wider text-muted-foreground">{meta.label}</p>
        </div>
      </div>
      <p className="line-clamp-2 px-3 py-2 text-[11px] leading-snug text-muted-foreground">{summary}</p>

      {branches ? (
        <>
          {branches.map((branch) => (
            <div key={branch.id}>
              <Handle
                id={branch.id}
                type="source"
                position={Position.Right}
                style={{ top: branch.top }}
                className={cn(
                  "!size-2.5 !border-2 !border-[#101014]",
                  branch.id === "false" || branch.id === "skip" || branch.id === "invalid" ? "!bg-red-400" : "!bg-emerald-400",
                )}
              />
              <span
                className="pointer-events-none absolute right-3 translate-y-[-6px] text-[9px] font-semibold text-muted-foreground"
                style={{ top: branch.top }}
              >
                {branch.label}
              </span>
            </div>
          ))}
        </>
      ) : data.nodeType !== "end" ? (
        <Handle type="source" position={Position.Right} className="!size-2.5 !border-2 !border-[#101014] !bg-primary" />
      ) : null}
    </div>
  );
}

const nodeTypes = { flowNode: FlowNodeCard };

/* -------------------------------------------------------------------------- */
/*  Small editors                                                             */
/* -------------------------------------------------------------------------- */

function TagEditor({
  values,
  onChange,
  placeholder = "Type and press Enter",
  max = 30,
}: {
  values: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  max?: number;
}) {
  const [draft, setDraft] = React.useState("");
  const add = () => {
    const parts = draft
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    onChange(Array.from(new Set([...values, ...parts])).slice(0, max));
    setDraft("");
  };
  return (
    <div>
      <div className="flex flex-wrap gap-1.5">
        {values.map((v) => (
          <span key={v} className="inline-flex items-center gap-1 rounded-md border border-border bg-black/25 py-1 pl-2 pr-1 font-mono text-[11px]">
            {v}
            <button
              type="button"
              onClick={() => onChange(values.filter((x) => x !== v))}
              className="flex size-4 items-center justify-center rounded hover:bg-white/10"
              aria-label={`Remove ${v}`}
            >
              <X className="size-3" />
            </button>
          </span>
        ))}
      </div>
      <div className="mt-2 flex gap-2">
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              add();
            }
          }}
          placeholder={placeholder}
          maxLength={80}
        />
        <Button type="button" variant="outline" size="sm" onClick={add} disabled={!draft.trim()}>
          Add
        </Button>
      </div>
    </div>
  );
}

function NodeInspector({
  node,
  linkSlugs,
  onChange,
  onDelete,
}: {
  node: BuilderNode;
  linkSlugs: Props["linkSlugs"];
  onChange: (patch: { label?: string; config?: Record<string, unknown> }) => void;
  onDelete: () => void;
}) {
  const cfg = node.data.config;
  const type = node.data.nodeType;
  const meta = NODE_META[type];
  const setCfg = (patch: Record<string, unknown>) => onChange({ config: { ...cfg, ...patch } });
  const str = (key: string, fallback = "") => (typeof cfg[key] === "string" ? (cfg[key] as string) : fallback);
  const bool = (key: string, fallback = false) => (typeof cfg[key] === "boolean" ? (cfg[key] as boolean) : fallback);

  const replies = Array.isArray(cfg.replies) ? (cfg.replies as string[]) : [];
  const buttons = Array.isArray(cfg.buttons)
    ? (cfg.buttons as { type: "postback" | "url"; title: string; payload?: string; linkSlug?: string }[])
    : [];
  const tags = Array.isArray(cfg.tags) ? (cfg.tags as string[]) : [];

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold">{meta.label}</p>
          <p className="text-[11px] text-muted-foreground">{meta.description}</p>
        </div>
        <Button
          variant="outline"
          size="icon-sm"
          onClick={onDelete}
          className="text-muted-foreground hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-300"
          aria-label="Delete node"
          title="Delete node"
        >
          <Trash2 className="size-3.5" />
        </Button>
      </div>

      <Field>
        <Label htmlFor="node-label">Node label</Label>
        <Input
          id="node-label"
          value={node.data.label}
          onChange={(e) => onChange({ label: e.target.value.slice(0, 80) })}
          maxLength={80}
        />
      </Field>

      {type === "trigger" ? (
        <Field>
          <Label htmlFor="node-trigger-type">Trigger type</Label>
          <Select
            id="node-trigger-type"
            value={str("triggerType", "comment")}
            onChange={(e) => setCfg({ triggerType: e.target.value })}
          >
            <option value="comment">Post comment</option>
            <option value="dm">Direct message</option>
            <option value="story_reply">Story reply</option>
          </Select>
          <FieldHint>Use the trigger settings tab for keywords, post scope and cooldown.</FieldHint>
        </Field>
      ) : null}

      {type === "condition" ? (
        <div className="space-y-3.5">
          <Field>
            <Label>Keywords to match</Label>
            <TagEditor
              values={Array.isArray(cfg.keywords) ? (cfg.keywords as string[]) : []}
              onChange={(next) => setCfg({ keywords: next })}
              placeholder="e.g. LINK, GUIDE"
            />
            <FieldHint>For regex mode, enter each pattern as a separate tag (max {META_LIMITS.maxRegexLength} chars).</FieldHint>
          </Field>
          <div className="grid gap-3.5 sm:grid-cols-2">
            <Field>
              <Label htmlFor="node-match">Match mode</Label>
              <Select id="node-match" value={str("matchMode", "contains")} onChange={(e) => setCfg({ matchMode: e.target.value })}>
                {Object.entries(MATCH_LABEL).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field>
              <Label htmlFor="node-field">Check against</Label>
              <Select id="node-field" value={str("field", "trigger_text")} onChange={(e) => setCfg({ field: e.target.value })}>
                <option value="trigger_text">Original trigger text</option>
                <option value="last_reply">Latest user reply</option>
              </Select>
            </Field>
          </div>
        </div>
      ) : null}

      {type === "delay" ? (
        <div className="grid gap-3.5 sm:grid-cols-2">
          <Field>
            <Label htmlFor="node-delay-amount">Wait</Label>
            <Input
              id="node-delay-amount"
              type="number"
              min={1}
              max={600}
              value={Number(cfg.amount ?? 5)}
              onChange={(e) => setCfg({ amount: Math.max(1, Math.min(600, Number(e.target.value) || 1)) })}
            />
          </Field>
          <Field>
            <Label htmlFor="node-delay-unit">Unit</Label>
            <Select id="node-delay-unit" value={str("unit", "seconds")} onChange={(e) => setCfg({ unit: e.target.value })}>
              <option value="seconds">Seconds</option>
              <option value="minutes">Minutes</option>
              <option value="hours">Hours</option>
            </Select>
          </Field>
          <p className="text-[11px] text-muted-foreground sm:col-span-2">
            Delays run in the durable queue and resume the same conversation. Maximum 7 days.
          </p>
        </div>
      ) : null}

      {type === "public_reply" ? (
        <div className="space-y-2.5">
          <Label>Reply variations (3–5 recommended)</Label>
          {replies.map((reply, idx) => (
            <div key={idx} className="flex items-start gap-2">
              <Textarea
                aria-label={`Reply variation ${idx + 1}`}
                value={reply}
                onChange={(e) => {
                  const next = [...replies];
                  next[idx] = e.target.value;
                  setCfg({ replies: next });
                }}
                maxLength={META_LIMITS.publicReplyMax}
                className="min-h-[54px]"
              />
              <button
                type="button"
                onClick={() => setCfg({ replies: replies.filter((_, i) => i !== idx) })}
                className="mt-1 flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-red-500/10 hover:text-red-300"
                aria-label={`Remove reply ${idx + 1}`}
              >
                <Trash2 className="size-3.5" />
              </button>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={replies.length >= 5}
            onClick={() => setCfg({ replies: [...replies, ""] })}
          >
            <Plus className="size-3.5" /> Add variation
          </Button>
          <FieldHint>One is picked at random per trigger, which looks human and avoids duplicate-comment throttling.</FieldHint>
        </div>
      ) : null}

      {type === "send_dm" ? (
        <div className="space-y-3.5">
          <Field>
            <Label htmlFor="node-dm-text">Message text</Label>
            <Textarea
              id="node-dm-text"
              value={str("text")}
              onChange={(e) => setCfg({ text: e.target.value })}
              maxLength={META_LIMITS.dmTextMax}
              className="min-h-[120px]"
              placeholder="Hey {{first_name}} 👋…"
            />
            <FieldHint>
              {str("text").length}/{META_LIMITS.dmTextMax} · variables: {"{{first_name}}"}, {"{{username}}"}, {"{{email}}"}
            </FieldHint>
          </Field>
          <Field>
            <Label htmlFor="node-dm-image">Image URL (optional)</Label>
            <Input
              id="node-dm-image"
              value={str("imageUrl")}
              onChange={(e) => setCfg({ imageUrl: e.target.value })}
              placeholder="https://…/banner.jpg"
              maxLength={2000}
            />
          </Field>

          <div>
            <div className="flex items-center justify-between">
              <Label>Buttons (max {META_LIMITS.buttonsMax})</Label>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={buttons.length >= META_LIMITS.buttonsMax}
                onClick={() => setCfg({ buttons: [...buttons, { type: "url", title: "", payload: "", linkSlug: linkSlugs[0]?.slug ?? "" }] })}
              >
                <Plus className="size-3.5" /> Add
              </Button>
            </div>
            <div className="mt-2 space-y-2">
              {buttons.map((button, idx) => (
                <div key={idx} className="space-y-2 rounded-xl border border-border bg-black/15 p-2.5">
                  <div className="flex items-center gap-2">
                    <Select
                      aria-label={`Button ${idx + 1} type`}
                      value={button.type}
                      onChange={(e) => {
                        const next = [...buttons];
                        next[idx] = { ...button, type: e.target.value as "postback" | "url" };
                        setCfg({ buttons: next });
                      }}
                      className="h-8 w-28 text-xs"
                    >
                      <option value="url">URL</option>
                      <option value="postback">Postback</option>
                    </Select>
                    <Input
                      aria-label={`Button ${idx + 1} title`}
                      value={button.title}
                      onChange={(e) => {
                        const next = [...buttons];
                        next[idx] = { ...button, title: e.target.value.slice(0, META_LIMITS.buttonTitleMax) };
                        setCfg({ buttons: next });
                      }}
                      placeholder="Open guide"
                      maxLength={META_LIMITS.buttonTitleMax}
                      className="h-8 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setCfg({ buttons: buttons.filter((_, i) => i !== idx) })}
                      className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-red-500/10 hover:text-red-300"
                      aria-label={`Remove button ${idx + 1}`}
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                  {button.type === "url" ? (
                    <Select
                      aria-label={`Button ${idx + 1} short link`}
                      value={button.linkSlug ?? ""}
                      onChange={(e) => {
                        const next = [...buttons];
                        next[idx] = { ...button, linkSlug: e.target.value };
                        setCfg({ buttons: next });
                      }}
                      className="h-8 text-xs"
                    >
                      <option value="">Select a short link…</option>
                      {linkSlugs.map((link) => (
                        <option key={link.slug} value={link.slug}>
                          /go/{link.slug}{link.title ? ` — ${link.title}` : ""}
                        </option>
                      ))}
                    </Select>
                  ) : (
                    <Input
                      aria-label={`Button ${idx + 1} payload`}
                      value={button.payload ?? ""}
                      onChange={(e) => {
                        const next = [...buttons];
                        next[idx] = { ...button, payload: e.target.value };
                        setCfg({ buttons: next });
                      }}
                      placeholder="Payload (e.g. PRICING)"
                      maxLength={200}
                      className="h-8 font-mono text-xs"
                    />
                  )}
                </div>
              ))}
            </div>
            <FieldHint className="mt-1.5">
              URL buttons open a tracked <span className="font-mono">/go/&lt;slug&gt;</span> link. Postback buttons arrive
              back as a DM payload.
            </FieldHint>
          </div>
        </div>
      ) : null}

      {type === "follow_gate" ? (
        <div className="space-y-3.5">
          <Field>
            <Label htmlFor="node-follow-msg">Message</Label>
            <Textarea
              id="node-follow-msg"
              value={str("message")}
              onChange={(e) => setCfg({ message: e.target.value })}
              maxLength={META_LIMITS.dmTextMax}
              className="min-h-[100px]"
            />
          </Field>
          <div className="grid gap-3.5 sm:grid-cols-2">
            <Field>
              <Label htmlFor="node-follow-yes">Followed button</Label>
              <Input
                id="node-follow-yes"
                value={str("followedLabel", "I followed ✅")}
                onChange={(e) => setCfg({ followedLabel: e.target.value })}
                maxLength={META_LIMITS.buttonTitleMax}
              />
            </Field>
            <Field>
              <Label htmlFor="node-follow-skip">Skip button</Label>
              <Input
                id="node-follow-skip"
                value={str("skipLabel", "Skip for now")}
                onChange={(e) => setCfg({ skipLabel: e.target.value })}
                maxLength={META_LIMITS.buttonTitleMax}
              />
            </Field>
          </div>
          <SwitchRow
            label="Check follow status via API"
            description="Optional: uses Meta's is_user_follow_business field when available. Keep off for a soft gate."
            checked={bool("checkApi", false)}
            onCheckedChange={(v) => setCfg({ checkApi: v })}
          />
        </div>
      ) : null}

      {type === "collect_lead" ? (
        <div className="space-y-3.5">
          <Field>
            <Label htmlFor="node-lead-field">Collect</Label>
            <Select id="node-lead-field" value={str("field", "email")} onChange={(e) => setCfg({ field: e.target.value })}>
              <option value="email">Email address</option>
              <option value="phone">Phone / WhatsApp number</option>
            </Select>
          </Field>
          <Field>
            <Label htmlFor="node-lead-prompt">Prompt</Label>
            <Textarea
              id="node-lead-prompt"
              value={str("prompt")}
              onChange={(e) => setCfg({ prompt: e.target.value })}
              maxLength={META_LIMITS.dmTextMax}
              className="min-h-[80px]"
            />
          </Field>
          <Field>
            <Label htmlFor="node-lead-invalid">Invalid reply prompt</Label>
            <Textarea
              id="node-lead-invalid"
              value={str("invalidPrompt")}
              onChange={(e) => setCfg({ invalidPrompt: e.target.value })}
              maxLength={META_LIMITS.dmTextMax}
              className="min-h-[64px]"
            />
          </Field>
          <Field>
            <Label>Tags applied to the lead</Label>
            <TagEditor values={tags} onChange={(next) => setCfg({ tags: next })} max={10} />
          </Field>
        </div>
      ) : null}

      {type === "ai_reply" ? (
        <div className="space-y-3.5">
          <Field>
            <Label htmlFor="node-ai-prompt">System prompt</Label>
            <Textarea
              id="node-ai-prompt"
              value={str("systemPrompt")}
              onChange={(e) => setCfg({ systemPrompt: e.target.value })}
              maxLength={4000}
              className="min-h-[120px]"
              placeholder="You are the friendly assistant of…"
            />
            <FieldHint>Configure the free AI provider in Settings → AI. Without a key, the fallback message is sent.</FieldHint>
          </Field>
          <Field>
            <Label htmlFor="node-ai-fallback">Fallback message</Label>
            <Textarea
              id="node-ai-fallback"
              value={str("fallbackMessage")}
              onChange={(e) => setCfg({ fallbackMessage: e.target.value })}
              maxLength={META_LIMITS.dmTextMax}
              className="min-h-[72px]"
            />
          </Field>
          <SwitchRow
            label="Include recent lead context"
            description="Adds the known email/name for this Instagram user to the AI prompt."
            checked={bool("includeRecentLead", false)}
            onCheckedChange={(v) => setCfg({ includeRecentLead: v })}
          />
        </div>
      ) : null}

      {type === "webhook" ? (
        <div className="space-y-3.5">
          <Field>
            <Label htmlFor="node-webhook-url">Webhook URL (optional)</Label>
            <Input
              id="node-webhook-url"
              value={str("url")}
              onChange={(e) => setCfg({ url: e.target.value })}
              placeholder="https://your-n8n.example.com/webhook/…"
              maxLength={2000}
            />
            <FieldHint>Leave empty to use the global n8n webhook from Settings.</FieldHint>
          </Field>
          <SwitchRow
            label="Sign with the global secret"
            description="Adds X-CreatorFlow-Signature using your n8n shared secret."
            checked={bool("useGlobalSecret", true)}
            onCheckedChange={(v) => setCfg({ useGlobalSecret: v })}
          />
          <SwitchRow
            label="Include lead details"
            description="Sends known email, phone, name and Instagram username in the payload."
            checked={bool("includeLead", true)}
            onCheckedChange={(v) => setCfg({ includeLead: v })}
          />
        </div>
      ) : null}

      {type === "end" ? (
        <p className="rounded-xl border border-border bg-black/15 px-3.5 py-3 text-xs leading-relaxed text-muted-foreground">
          This branch stops here. A run is marked complete once it reaches an End node.
        </p>
      ) : null}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  FlowBuilder                                                               */
/* -------------------------------------------------------------------------- */

export function FlowBuilder({ automation, igAccounts, linkSlugs, username }: Props) {
  const router = useRouter();
  const [name, setName] = React.useState(automation.name);
  const [triggerType, setTriggerType] = React.useState<TriggerType>(automation.triggerType);
  const [postScope, setPostScope] = React.useState<PostScope>(automation.postScope);
  const [targetMediaId, setTargetMediaId] = React.useState(automation.targetMediaId ?? "");
  const [matchMode, setMatchMode] = React.useState<MatchMode>(automation.matchMode);
  const [keywords, setKeywords] = React.useState<string[]>(automation.keywords ?? []);
  const [cooldownMinutes, setCooldownMinutes] = React.useState(String(automation.cooldownMinutes));
  const [status, setStatus] = React.useState<AutomationStatus>(automation.status);
  const [igAccountId, setIgAccountId] = React.useState(automation.igAccountId ?? "");

  const [nodes, setNodes, onNodesChange] = useNodesState<BuilderNode>(toBuilderNodes(automation.flow));
  const [edges, setEdges, onEdgesChange] = useEdgesState<BuilderEdge>(toBuilderEdges(automation.flow));
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [tab, setTab] = React.useState<"node" | "flow" | "test">("node");
  const [dirty, setDirty] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [showPalette, setShowPalette] = React.useState(false);

  // Simulation
  const [simTrigger, setSimTrigger] = React.useState("LINK");
  const [simUsername, setSimUsername] = React.useState(username);
  const [simReplies, setSimReplies] = React.useState("");
  const [simBusy, setSimBusy] = React.useState(false);
  const [simResult, setSimResult] = React.useState<SimulationResult | null>(null);
  const [simError, setSimError] = React.useState<string | null>(null);

  const markDirty = () => setDirty(true);
  const selectedNode = nodes.find((n) => n.id === selectedId) ?? null;

  const draftFlow = React.useMemo<AutomationFlow>(() => {
    return {
      version: 1,
      nodes: nodes.map((node) => ({
        id: node.id,
        type: node.data.nodeType,
        position: { x: Math.round(node.position.x), y: Math.round(node.position.y) },
        data: {
          label: node.data.label || NODE_META[node.data.nodeType].label,
          config: node.data.config,
        },
      })) as AutomationFlow["nodes"],
      edges: edges.map((edge) => ({
        id: edge.id,
        source: edge.source,
        target: edge.target,
        ...(edge.sourceHandle ? { sourceHandle: edge.sourceHandle } : {}),
        ...(edge.targetHandle ? { targetHandle: edge.targetHandle } : {}),
      })),
    };
  }, [nodes, edges]);

  const parsed = React.useMemo(() => parseFlow(draftFlow), [draftFlow]);
  const errorCount = parsed.issues.filter((i) => i.level === "error").length;
  const warningCount = parsed.issues.filter((i) => i.level === "warning").length;

  const updateNode = (id: string, patch: { label?: string; config?: Record<string, unknown> }) => {
    setNodes((list) =>
      list.map((node) =>
        node.id === id
          ? {
              ...node,
              data: {
                ...node.data,
                ...(patch.label !== undefined ? { label: patch.label } : {}),
                ...(patch.config !== undefined ? { config: patch.config } : {}),
              },
            }
          : node,
      ),
    );
    markDirty();
  };

  const addNode = (type: FlowNodeType) => {
    if (nodes.length >= META_LIMITS.maxNodes) {
      toast.error(`Maximum ${META_LIMITS.maxNodes} nodes per flow.`);
      return;
    }
    const count = nodes.length;
    const node: BuilderNode = {
      id: newId(type.slice(0, 6)),
      type: "flowNode",
      position: { x: 80 + (count % 4) * 240, y: 80 + Math.floor(count / 4) * 150 },
      data: { label: NODE_META[type].label, config: defaultConfig(type), nodeType: type },
    };
    setNodes((list) => [...list, node]);
    setSelectedId(node.id);
    setTab("node");
    setShowPalette(false);
    markDirty();
  };

  const duplicateSelected = () => {
    if (!selectedNode) return;
    if (nodes.length >= META_LIMITS.maxNodes) {
      toast.error(`Maximum ${META_LIMITS.maxNodes} nodes per flow.`);
      return;
    }
    const copy: BuilderNode = {
      id: newId("node"),
      type: "flowNode",
      position: { x: selectedNode.position.x + 40, y: selectedNode.position.y + 70 },
      data: {
        label: `${selectedNode.data.label} (copy)`.slice(0, 80),
        config: JSON.parse(JSON.stringify(selectedNode.data.config)) as Record<string, unknown>,
        nodeType: selectedNode.data.nodeType,
      },
    };
    setNodes((list) => [...list, copy]);
    setSelectedId(copy.id);
    markDirty();
  };

  const deleteSelected = () => {
    if (!selectedId) return;
    setNodes((list) => list.filter((n) => n.id !== selectedId));
    setEdges((list) => list.filter((e) => e.source !== selectedId && e.target !== selectedId));
    setSelectedId(null);
    markDirty();
  };

  const onConnect = (connection: Connection) => {
    if (!connection.source || !connection.target) return;
    if (connection.source === connection.target) {
      toast.error("A node cannot connect to itself.");
      return;
    }
    setEdges((list) => addEdge(edgeFor(connection, connection.sourceHandle, connection.targetHandle), list));
    markDirty();
  };

  const save = async (statusOverride?: AutomationStatus) => {
    if (saving) return;
    const nextStatus = statusOverride ?? status;
    if (name.trim().length < 2) {
      toast.error("Give the automation a name (at least 2 characters).");
      setTab("flow");
      return;
    }
    if (parsed.issues.some((i) => i.level === "error")) {
      toast.error(parsed.issues.find((i) => i.level === "error")?.message ?? "Fix the flow errors first.");
      setTab("flow");
      return;
    }
    if (nextStatus === "active" && !igAccountId) {
      toast.error("Select an Instagram account before activating this automation.");
      setTab("flow");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/automations/${encodeURIComponent(automation.id)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: automation.id,
          name: name.trim(),
          triggerType,
          postScope,
          targetMediaId: postScope === "specific" ? targetMediaId.trim() : "",
          matchMode,
          keywords: matchMode === "any" ? [] : keywords,
          cooldownMinutes: Math.max(0, Number(cooldownMinutes) || 0),
          status: nextStatus,
          igAccountId: igAccountId || "",
          flow: draftFlow,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; status?: AutomationStatus; error?: string };
      if (!res.ok || !data.ok) {
        toast.error(data.error ?? "Could not save the automation.");
        return;
      }
      setStatus(data.status ?? nextStatus);
      setDirty(false);
      toast.success(data.status === "active" ? "Saved — automation is live." : "Automation saved.");
      router.refresh();
    } catch {
      toast.error("Network error. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const simulate = async () => {
    if (simBusy) return;
    if (!simTrigger.trim()) {
      setSimError("Enter a test message.");
      return;
    }
    setSimBusy(true);
    setSimError(null);
    setSimResult(null);
    try {
      const res = await fetch("/api/admin/automations/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          automationId: automation.id,
          triggerText: simTrigger.trim(),
          username: simUsername.trim() || "test_creator",
          replies: simReplies
            .split("\n")
            .map((s) => s.trim())
            .filter(Boolean)
            .map((text) => ({ text })),
          flow: draftFlow,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; result?: SimulationResult; error?: string };
      if (!res.ok || !data.ok || !data.result) {
        setSimError(data.error ?? "Could not run the simulation.");
        return;
      }
      setSimResult(data.result);
    } catch {
      setSimError("Network error. Please try again.");
    } finally {
      setSimBusy(false);
    }
  };

  const statusMeta =
    status === "active"
      ? { label: "Active", variant: "success" as const }
      : status === "paused"
        ? { label: "Paused", variant: "warning" as const }
        : { label: "Draft", variant: "secondary" as const };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Link href="/admin/automations" className="inline-flex items-center gap-1.5 text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-3.5" /> All automations
          </Link>
          <span className="text-muted-foreground/40">/</span>
          <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
          {dirty ? <Badge variant="warning">Unsaved changes</Badge> : null}
          <span className="ml-auto text-[11px] text-muted-foreground">Saved {timeAgo(automation.updatedAt)}</span>
        </div>
        <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-end">
          <div className="min-w-0 flex-1">
            <Label htmlFor="automation-name" className="sr-only">
              Automation name
            </Label>
            <input
              id="automation-name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                markDirty();
              }}
              maxLength={80}
              className="w-full border-0 bg-transparent p-0 text-2xl font-semibold tracking-tight text-foreground outline-none placeholder:text-muted-foreground/50 focus-visible:ring-0 sm:text-3xl"
              placeholder="Untitled automation"
            />
            <p className="mt-1 text-sm text-muted-foreground">
              {TRIGGER_LABEL[triggerType]} · {MATCH_LABEL[matchMode]}
              {matchMode !== "any" && keywords.length > 0 ? ` · ${keywords.slice(0, 4).join(", ")}${keywords.length > 4 ? "…" : ""}` : ""}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={() => { setTab("test"); void simulate(); }} disabled={simBusy}>
              {simBusy ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4" />} Dry run
            </Button>
            <Button variant="outline" onClick={() => void save()} disabled={saving}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />} Save
            </Button>
            <Button onClick={() => void save(status === "active" ? "active" : "active")} disabled={saving || status === "active"}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : <Zap className="size-4" />}
              {status === "active" ? "Live" : "Save & activate"}
            </Button>
          </div>
        </div>
      </div>

      {!igAccountId ? (
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/[0.07] px-4 py-3 sm:flex-row sm:items-center">
          <p className="text-sm text-amber-100">
            This automation has no Instagram account selected. You can build and dry-run it now — pick an account under{" "}
            <strong>Trigger settings</strong> to go live.
          </p>
          <Button asChild size="sm" variant="outline" className="shrink-0 border-amber-500/30 text-amber-100">
            <Link href="/admin/settings#instagram">
              <Camera className="size-3.5" /> Connect Instagram
            </Link>
          </Button>
        </div>
      ) : null}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
        {/* Canvas */}
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <Button variant="outline" size="sm" onClick={() => setShowPalette((v) => !v)} aria-expanded={showPalette}>
                <Plus className="size-3.5" /> Add node
                <ChevronDown className={cn("size-3 transition-transform", showPalette && "rotate-180")} />
              </Button>
              <span className="mx-1 h-5 w-px bg-border" aria-hidden />
              <Button variant="ghost" size="sm" onClick={duplicateSelected} disabled={!selectedNode} title="Duplicate selected node">
                <Copy className="size-3.5" /> Duplicate
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={deleteSelected}
                disabled={!selectedNode}
                className="text-muted-foreground hover:bg-red-500/10 hover:text-red-300"
              >
                <Trash2 className="size-3.5" /> Delete
              </Button>
            </div>
            <p className="text-[11px] text-muted-foreground">
              {nodes.length} nodes · {edges.length} connections
            </p>
          </div>

          {showPalette ? (
            <div className="border-b border-border bg-black/25 p-3">
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-5">
                {NODE_TYPES.map((type) => {
                  const meta = NODE_META[type];
                  const Icon = meta.icon;
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() => addNode(type)}
                      className="flex items-start gap-2 rounded-lg border border-border bg-card p-2 text-left transition-colors hover:border-primary/50 hover:bg-primary/[0.06]"
                      title={meta.description}
                    >
                      <span className={cn("flex size-6 shrink-0 items-center justify-center rounded-md border", meta.tone)}>
                        <Icon className="size-3" />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-[11px] font-semibold">{meta.label}</span>
                        <span className="block truncate text-[9px] text-muted-foreground">{meta.description}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          <div className="h-[560px] w-full sm:h-[640px]">
            <ReactFlow<BuilderNode, BuilderEdge>
              nodes={nodes}
              edges={edges}
              nodeTypes={nodeTypes}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onConnect={onConnect}
              onNodeClick={(_, node) => {
                setSelectedId(node.id);
                setTab("node");
              }}
              onPaneClick={() => setSelectedId(null)}
              onNodeDragStop={() => markDirty()}
              onNodesDelete={(deleted) => {
                if (deleted.some((n) => n.id === selectedId)) setSelectedId(null);
                markDirty();
              }}
              onEdgesDelete={() => markDirty()}
              fitView
              fitViewOptions={{ padding: 0.22 }}
              minZoom={0.25}
              maxZoom={1.6}
              proOptions={{ hideAttribution: false }}
              deleteKeyCode={["Backspace", "Delete"]}
              className="cf-flow-canvas"
            >
              <Background color="#26262f" gap={18} size={1.5} />
              <Controls showInteractive={false} />
              <MiniMap pannable zoomable nodeColor="#3a3a46" maskColor="rgba(5,5,8,0.72)" className="!bg-[#0b0b10]" />
            </ReactFlow>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-3 py-2 text-[11px] text-muted-foreground">
            <span>Drag from a node&apos;s right handle to connect. Backspace deletes a selected node.</span>
            <span className="flex items-center gap-2">
              {errorCount > 0 ? <Badge variant="destructive">{errorCount} errors</Badge> : <Badge variant="success">Valid flow</Badge>}
              {warningCount > 0 ? <Badge variant="warning">{warningCount} warnings</Badge> : null}
            </span>
          </div>
        </Card>

        {/* Right panel */}
        <div className="space-y-4">
          <Card className="overflow-hidden">
            <div className="grid grid-cols-3 border-b border-border" role="tablist" aria-label="Builder panels">
              {(
                [
                  { id: "node", label: "Node", icon: Workflow },
                  { id: "flow", label: "Settings", icon: Zap },
                  { id: "test", label: "Dry run", icon: Play },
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
                      "inline-flex items-center justify-center gap-1.5 border-b-2 px-2 py-2.5 text-xs font-semibold transition-colors",
                      tab === item.id
                        ? "border-primary bg-primary/[0.06] text-foreground"
                        : "border-transparent text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <Icon className="size-3.5" /> {item.label}
                  </button>
                );
              })}
            </div>

            <div className="max-h-[calc(100dvh-17rem)] min-h-[420px] overflow-y-auto p-4 cf-scroll">
              {tab === "node" ? (
                selectedNode ? (
                  <NodeInspector
                    node={selectedNode}
                    linkSlugs={linkSlugs}
                    onChange={(patch) => updateNode(selectedNode.id, patch)}
                    onDelete={deleteSelected}
                  />
                ) : (
                  <div className="space-y-3 py-6 text-center">
                    <span className="mx-auto flex size-11 items-center justify-center rounded-xl border border-border bg-white/[0.04] text-muted-foreground">
                      <Workflow className="size-5" />
                    </span>
                    <div>
                      <p className="text-sm font-semibold">Select a node</p>
                      <p className="mx-auto mt-1 max-w-[240px] text-xs leading-relaxed text-muted-foreground">
                        Click any node on the canvas to edit its message, keywords or buttons. Add a node with the
                        toolbar above the canvas.
                      </p>
                    </div>
                    <div className="mx-auto max-w-[250px] space-y-1.5 text-left text-[11px] text-muted-foreground">
                      <p className="flex items-center gap-1.5"><Zap className="size-3 text-primary" /> Trigger starts every run</p>
                      <p className="flex items-center gap-1.5"><MessageCircle className="size-3 text-emerald-300" /> Public reply appears under the comment</p>
                      <p className="flex items-center gap-1.5"><Send className="size-3 text-primary" /> Send DM delivers your link</p>
                    </div>
                  </div>
                )
              ) : null}

              {tab === "flow" ? (
                <div className="space-y-4">
                  <div className="flex items-center gap-2">
                    <Badge variant={errorCount > 0 ? "destructive" : "success"}>{errorCount > 0 ? `${errorCount} errors` : "Valid"}</Badge>
                    {warningCount > 0 ? <Badge variant="warning">{warningCount} warnings</Badge> : null}
                  </div>

                  {parsed.issues.length > 0 ? (
                    <ul className="space-y-1.5 rounded-xl border border-border bg-black/20 p-2.5">
                      {parsed.issues.slice(0, 8).map((issue, idx) => (
                        <li
                          key={`${issue.message}-${idx}`}
                          className={cn(
                            "flex items-start gap-1.5 text-[11px] leading-relaxed",
                            issue.level === "error" ? "text-red-300" : "text-amber-200/90",
                          )}
                        >
                          <span className="mt-0.5 shrink-0">{issue.level === "error" ? "✕" : "!"}</span>
                          <span>
                            {issue.message}
                            {issue.nodeId ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedId(issue.nodeId!);
                                  setTab("node");
                                }}
                                className="ml-1 underline decoration-dotted hover:text-foreground"
                              >
                                fix
                              </button>
                            ) : null}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : null}

                  <div className="grid gap-3.5 sm:grid-cols-2">
                    <Field>
                      <Label htmlFor="auto-trigger">Trigger</Label>
                      <Select
                        id="auto-trigger"
                        value={triggerType}
                        onChange={(e) => {
                          setTriggerType(e.target.value as TriggerType);
                          markDirty();
                        }}
                      >
                        <option value="comment">Post comment</option>
                        <option value="dm">Direct message</option>
                        <option value="story_reply">Story reply</option>
                      </Select>
                    </Field>
                    <Field>
                      <Label htmlFor="auto-status">Status</Label>
                      <Select
                        id="auto-status"
                        value={status}
                        onChange={(e) => {
                          setStatus(e.target.value as AutomationStatus);
                          markDirty();
                        }}
                      >
                        <option value="draft">Draft</option>
                        <option value="active">Active</option>
                        <option value="paused">Paused</option>
                      </Select>
                    </Field>
                  </div>

                  <Field>
                    <Label htmlFor="auto-account">Instagram account</Label>
                    <Select
                      id="auto-account"
                      value={igAccountId}
                      onChange={(e) => {
                        setIgAccountId(e.target.value);
                        markDirty();
                      }}
                    >
                      <option value="">Not selected</option>
                      {igAccounts.map((account) => (
                        <option key={account.id} value={account.id}>
                          @{account.igUsername}
                          {account.isActive ? "" : " (inactive)"}
                        </option>
                      ))}
                    </Select>
                    {igAccounts.length === 0 ? (
                      <FieldHint>
                        <Link href="/admin/settings#instagram" className="text-primary hover:underline">
                          Connect an Instagram account →
                        </Link>
                      </FieldHint>
                    ) : null}
                  </Field>

                  <Field>
                    <Label htmlFor="auto-match">Trigger match mode</Label>
                    <Select
                      id="auto-match"
                      value={matchMode}
                      onChange={(e) => {
                        setMatchMode(e.target.value as MatchMode);
                        markDirty();
                      }}
                    >
                      {Object.entries(MATCH_LABEL).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </Select>
                  </Field>

                  {matchMode !== "any" ? (
                    <Field>
                      <Label>Trigger keywords</Label>
                      <TagEditor
                        values={keywords}
                        onChange={(next) => {
                          setKeywords(next);
                          markDirty();
                        }}
                        placeholder="e.g. LINK, GUIDE"
                      />
                      <FieldHint>Automation only starts when one of these matches. The Keyword filter node can branch further.</FieldHint>
                    </Field>
                  ) : null}

                  <div className="grid gap-3.5 sm:grid-cols-2">
                    <Field>
                      <Label htmlFor="auto-scope">Which posts?</Label>
                      <Select
                        id="auto-scope"
                        value={postScope}
                        onChange={(e) => {
                          setPostScope(e.target.value as PostScope);
                          markDirty();
                        }}
                      >
                        <option value="any">Any post / reel</option>
                        <option value="specific">One specific post</option>
                      </Select>
                    </Field>
                    <Field>
                      <Label htmlFor="auto-cooldown">Cooldown (minutes)</Label>
                      <Input
                        id="auto-cooldown"
                        type="number"
                        min={0}
                        max={10080}
                        value={cooldownMinutes}
                        onChange={(e) => {
                          setCooldownMinutes(e.target.value.replace(/[^\d]/g, ""));
                          markDirty();
                        }}
                      />
                      <FieldHint>0 = every matching comment can trigger.</FieldHint>
                    </Field>
                  </div>

                  {postScope === "specific" ? (
                    <Field>
                      <Label htmlFor="auto-media">Instagram media ID</Label>
                      <Input
                        id="auto-media"
                        value={targetMediaId}
                        onChange={(e) => {
                          setTargetMediaId(e.target.value);
                          markDirty();
                        }}
                        placeholder="1789…"
                        maxLength={80}
                        className="font-mono text-xs"
                      />
                      <FieldHint>Only comments on this media trigger the automation. Find the ID via the Graph API.</FieldHint>
                    </Field>
                  ) : null}

                  <div className="rounded-xl border border-border bg-black/15 p-3">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      <HelpCircle className="size-3.5 text-muted-foreground" /> How triggering works
                    </p>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
                      Meta sends a signed webhook → we verify it and queue it → trigger keywords and post scope are
                      checked → your flow runs. Public replies are optional; DMs respect the 24-hour messaging window and
                      recipient rules.
                    </p>
                  </div>
                </div>
              ) : null}

              {tab === "test" ? (
                <div className="space-y-3.5">
                  <div>
                    <p className="text-sm font-semibold">Dry run</p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
                      Simulates the flow in memory. No DMs, comments or webhooks are sent.
                    </p>
                  </div>
                  <Field>
                    <Label htmlFor="sim-trigger">Test message</Label>
                    <Input
                      id="sim-trigger"
                      value={simTrigger}
                      onChange={(e) => setSimTrigger(e.target.value)}
                      placeholder="LINK"
                      maxLength={500}
                    />
                  </Field>
                  <Field>
                    <Label htmlFor="sim-username">Test username</Label>
                    <Input
                      id="sim-username"
                      value={simUsername}
                      onChange={(e) => setSimUsername(e.target.value)}
                      placeholder="test_creator"
                      maxLength={40}
                    />
                  </Field>
                  <Field>
                    <Label htmlFor="sim-replies">Scripted replies (one per line)</Label>
                    <Textarea
                      id="sim-replies"
                      value={simReplies}
                      onChange={(e) => setSimReplies(e.target.value)}
                      placeholder={"name@example.com\nI followed ✅"}
                      className="min-h-[64px] font-mono text-xs"
                      maxLength={1000}
                    />
                    <FieldHint>Used when the flow waits for an email/phone or follow-gate answer.</FieldHint>
                  </Field>
                  <Button onClick={() => void simulate()} disabled={simBusy} className="w-full">
                    {simBusy ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4" />}
                    {simBusy ? "Running…" : "Run dry run"}
                  </Button>

                  {simError ? (
                    <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-200">
                      {simError}
                    </p>
                  ) : null}

                  {simResult ? (
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge
                          variant={
                            simResult.finalStatus === "failed"
                              ? "destructive"
                              : simResult.finalStatus === "waiting_reply"
                                ? "warning"
                                : "success"
                          }
                        >
                          {simResult.finalStatus === "completed"
                            ? "Completed"
                            : simResult.finalStatus === "waiting_reply"
                              ? "Waiting for reply"
                              : "Failed"}
                        </Badge>
                        <span className="text-[11px] text-muted-foreground">{simResult.steps.length} steps</span>
                      </div>
                      {simResult.error ? <p className="text-xs text-red-300">{simResult.error}</p> : null}
                      {simResult.waitingFor ? (
                        <p className="rounded-lg border border-amber-500/30 bg-amber-500/[0.07] px-2.5 py-2 text-[11px] text-amber-100">
                          {simResult.waitingFor.prompt}
                        </p>
                      ) : null}
                      <ol className="space-y-2">
                        {simResult.steps.map((step) => {
                          const meta = NODE_META[step.type];
                          const Icon = meta.icon;
                          return (
                            <li key={`${step.index}-${step.nodeId}`} className="rounded-xl border border-border bg-black/20 p-2.5">
                              <div className="flex items-center gap-1.5">
                                <span className={cn("flex size-5 shrink-0 items-center justify-center rounded border", meta.tone)}>
                                  <Icon className="size-2.5" />
                                </span>
                                <p className="min-w-0 flex-1 truncate text-[11px] font-semibold">{step.label}</p>
                                {step.branch ? <Badge variant="outline">{step.branch}</Badge> : null}
                              </div>
                              <p className="mt-1.5 text-[11px] leading-relaxed text-foreground/85">{step.summary}</p>
                              {step.detail ? (
                                <p className="mt-1 whitespace-pre-wrap break-words rounded-md bg-black/30 px-2 py-1.5 text-[10px] leading-relaxed text-muted-foreground">
                                  {step.detail}
                                </p>
                              ) : null}
                              {step.quickReplies && step.quickReplies.length > 0 ? (
                                <div className="mt-1.5 flex flex-wrap gap-1">
                                  {step.quickReplies.map((qr) => (
                                    <span key={`${qr.title}-${qr.payload}`} className="rounded border border-border px-1.5 py-0.5 text-[9px] text-muted-foreground">
                                      {qr.title}
                                    </span>
                                  ))}
                                </div>
                              ) : null}
                            </li>
                          );
                        })}
                      </ol>
                      {Object.keys(simResult.collected).length > 0 ? (
                        <div className="rounded-xl border border-border bg-black/20 p-2.5">
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Collected</p>
                          <dl className="mt-1.5 space-y-1 text-[11px]">
                            {Object.entries(simResult.collected).map(([key, value]) => (
                              <div key={key} className="flex justify-between gap-2">
                                <dt className="text-muted-foreground">{key}</dt>
                                <dd className="truncate font-mono text-foreground/90">{value}</dd>
                              </div>
                            ))}
                          </dl>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          </Card>

          <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-muted-foreground">
            <Sparkles className="mt-0.5 size-3 shrink-0" /> Public replies rotate 3–5 variants. DMs are only sent inside
            the 24-hour window or via allowed message tags. Nothing leaves this page until you activate the automation.
          </p>
        </div>
      </div>
    </div>
  );
}
