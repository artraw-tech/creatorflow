import { and, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  automationJobs,
  automationLogs,
  automationRuns,
  automations,
  igAccounts,
  type AutomationRow,
  type AutomationRunRow,
  type IgAccountRow,
} from "@/lib/db/schema";
import { decryptString, newId } from "@/lib/crypto";
import {
  buildInternalUrlPayload,
  emptyState,
  INTERNAL_PAYLOADS,
  parseFlow,
  type AutomationFlow,
  type AutomationState,
  type FlowNode,
  type FlowNodeType,
} from "@/lib/automation/types";
import { matchTriggerText, type TriggerMatchResult } from "@/lib/automation/matcher";
import { pickRandom, renderTemplate, truncateMessage } from "@/lib/automation/template";
import { GraphApiClient, summarizeOutbound, type MetaOutboundMessage } from "@/lib/instagram/api";
import type { AutomationLogActionType } from "@/lib/domain";
import { upsertIgLead } from "@/lib/data/leads";
import { generateAiReply } from "@/lib/ai";
import { sendN8nEvent } from "@/lib/n8n";
import { isValidEmail, isValidPhone, normalizePhone, truncate } from "@/lib/utils";
import { EMAIL_REGEX } from "@/lib/validation/schemas";
import { isAllowedWebhookUrl } from "@/lib/safe";

const MAX_STEPS = 60;
const MAX_RETRIES = 4;
const HISTORY_LIMIT = 50;

/* -------------------------------------------------------------------------- */
/*  Types                                                                     */
/* -------------------------------------------------------------------------- */

export type EngineContext = {
  run: AutomationRunRow;
  automation: AutomationRow;
  account: IgAccountRow;
  api: GraphApiClient;
  state: AutomationState;
  flow: AutomationFlow;
  now: Date;
  retryAttempt: number;
  /** Node currently executing (used to schedule retries). */
  nodeId: string;
  accountToken: string;
};

type NodeResult =
  | { kind: "continue"; handle?: string | null; summary?: string }
  | { kind: "wait"; summary?: string }
  | { kind: "scheduled"; summary?: string }
  | { kind: "end"; summary?: string }
  | { kind: "fail"; error: string };

type RunOutcome = {
  ok: boolean;
  completed?: boolean;
  waiting?: boolean;
  scheduled?: boolean;
  skipped?: boolean;
  error?: string;
};

/* -------------------------------------------------------------------------- */
/*  Logging + persistence helpers                                             */
/* -------------------------------------------------------------------------- */

export async function logAction(input: {
  runId?: string | null;
  automationId?: string | null;
  igUserId?: string | null;
  actionType: AutomationLogActionType;
  summary: Record<string, unknown>;
  responseStatus?: number | null;
  errorMessage?: string | null;
}): Promise<void> {
  try {
    await db.insert(automationLogs).values({
      id: newId("log"),
      runId: input.runId ?? null,
      automationId: input.automationId ?? null,
      igUserId: input.igUserId ?? null,
      actionType: input.actionType,
      requestSummaryJson: input.summary,
      responseStatus: input.responseStatus ?? null,
      errorMessage: input.errorMessage ?? null,
    });
  } catch (error) {
    console.error("[automation] failed to write log:", error instanceof Error ? error.message : error);
  }
}

export function normalizeState(raw: unknown): AutomationState {
  const base = emptyState();
  if (!raw || typeof raw !== "object") return base;
  const input = raw as Partial<AutomationState>;
  return {
    vars: input.vars && typeof input.vars === "object" ? { ...input.vars } : {},
    collected: input.collected && typeof input.collected === "object" ? { ...input.collected } : {},
    lastUserMessage: typeof input.lastUserMessage === "string" ? input.lastUserMessage : undefined,
    waiting: input.waiting,
    fireCount: typeof input.fireCount === "number" ? input.fireCount : undefined,
    history: Array.isArray(input.history) ? input.history.slice(-HISTORY_LIMIT) : [],
  };
}

function pushHistory(state: AutomationState, node: FlowNode, summary: string, at: Date): void {
  state.history.push({ nodeId: node.id, type: node.type, at: at.toISOString(), summary: truncate(summary, 180) });
  if (state.history.length > HISTORY_LIMIT) state.history = state.history.slice(-HISTORY_LIMIT);
}

async function saveRun(
  runId: string,
  patch: {
    status?: AutomationRunRow["status"];
    state?: AutomationState;
    currentNodeId?: string | null;
    lastActionAt?: Date;
  },
): Promise<void> {
  await db
    .update(automationRuns)
    .set({
      ...(patch.status ? { status: patch.status } : {}),
      ...(patch.state ? { stateJson: patch.state } : {}),
      ...(patch.currentNodeId !== undefined ? { currentNodeId: patch.currentNodeId } : {}),
      ...(patch.lastActionAt ? { lastActionAt: patch.lastActionAt } : {}),
    })
    .where(eq(automationRuns.id, runId));
}

export async function completeRun(ctx: EngineContext, nodeId: string | null): Promise<void> {
  ctx.state.waiting = undefined;
  await saveRun(ctx.run.id, {
    status: "completed",
    state: ctx.state,
    currentNodeId: nodeId,
    lastActionAt: new Date(),
  });
}

export async function failRun(
  ctx: Pick<EngineContext, "run" | "automation" | "state">,
  errorMessage: string,
  nodeId?: string | null,
): Promise<void> {
  const state = ctx.state ?? emptyState();
  state.waiting = undefined;
  const message = truncate(errorMessage, 400);
  await saveRun(ctx.run.id, { status: "failed", state, currentNodeId: nodeId ?? null, lastActionAt: new Date() });
  await logAction({
    runId: ctx.run.id,
    automationId: ctx.automation.id,
    igUserId: ctx.run.igUserId,
    actionType: "error",
    summary: { context: "run_failed", igUsername: ctx.run.igUsername ?? null },
    errorMessage: message,
  });
}

/* -------------------------------------------------------------------------- */
/*  Graph helpers                                                             */
/* -------------------------------------------------------------------------- */

function buildVariables(ctx: EngineContext): Record<string, string> {
  const { state, run } = ctx;
  return {
    ...state.vars,
    username: state.vars.username || state.collected.igUsername || run.igUsername || "there",
    name: state.vars.name || state.collected.name || "",
    email: state.collected.email || "",
    phone: state.collected.phone || "",
    ig_user_id: run.igUserId,
    trigger_text: state.vars.trigger_text || run.triggerText || "",
    last_reply: state.lastUserMessage || "",
  };
}

function isWindowOpen(run: AutomationRunRow, now: Date): boolean {
  if (!run.expiresAt) return true;
  return now.getTime() <= new Date(run.expiresAt).getTime();
}

function backoffMs(attempt: number): number {
  const base = 30_000 * Math.pow(2, Math.max(0, attempt));
  return Math.min(base, 30 * 60_000);
}

async function scheduleRetry(
  ctx: EngineContext,
  nodeId: string,
  reason: string,
): Promise<boolean> {
  if (ctx.retryAttempt >= MAX_RETRIES) return false;
  const runAt = new Date(ctx.now.getTime() + backoffMs(ctx.retryAttempt));
  await db.insert(automationJobs).values({
    id: newId("job"),
    kind: "resume_run",
    payloadJson: {
      runId: ctx.run.id,
      nodeId,
      retry: true,
      attempt: ctx.retryAttempt + 1,
      automationId: ctx.automation.id,
      reason: truncate(reason, 200),
    },
    runAt,
    attempts: 0,
    status: "pending",
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  return true;
}

type DmDeliveryResult =
  | { status: "sent" }
  | { status: "scheduled" }
  | { status: "failed"; error: string };

/**
 * Delivers an outbound message while enforcing Meta policy:
 *  - The first reply to a comment uses recipient: { comment_id } (one private reply).
 *  - Follow-up DMs use recipient: { id: igsid } ONLY inside the 24h window.
 *  - Retryable failures (HTTP 429/5xx/transient codes) are scheduled with
 *    exponential backoff instead of failing the whole run immediately.
 */
async function deliverDm(
  ctx: EngineContext,
  input: {
    actionType: AutomationLogActionType;
    text: string;
    quickReplies?: { title: string; payload: string }[];
    imageUrl?: string;
    summaryLabel: string;
    extraSummary?: Record<string, unknown>;
  },
): Promise<DmDeliveryResult> {
  const text = truncateMessage(renderTemplate(input.text, buildVariables(ctx)), 1000);
  const quickReplies = (input.quickReplies ?? []).slice(0, 13).map((q) => ({
    title: truncateMessage(renderTemplate(q.title, buildVariables(ctx)), 20),
    payload: truncateMessage(renderTemplate(q.payload, buildVariables(ctx)), 1000),
  }));
  const message: MetaOutboundMessage = { text, quickReplies, imageUrl: input.imageUrl || undefined };
  const summary = {
    label: input.summaryLabel,
    ...summarizeOutbound(message),
    ...(input.extraSummary ?? {}),
  };

  if (!text.trim() && !message.imageUrl) {
    return { status: "failed", error: "Refused to send an empty DM." };
  }
  if (!isWindowOpen(ctx.run, ctx.now)) {
    const error = "24-hour messaging window closed — DM refused by policy.";
    await logAction({
      runId: ctx.run.id,
      automationId: ctx.automation.id,
      igUserId: ctx.run.igUserId,
      actionType: "error",
      summary: { label: input.summaryLabel, refused: true },
      errorMessage: error,
    });
    return { status: "failed", error };
  }

  const commentId = ctx.state.vars.comment_id;
  const canPrivateReply = Boolean(commentId) && ctx.state.vars.privateReplySent !== "1";
  const result = canPrivateReply
    ? await ctx.api.sendPrivateReply(commentId!, message)
    : await ctx.api.sendDm(ctx.run.igUserId, message);

  if (result.ok) {
    if (canPrivateReply) ctx.state.vars.privateReplySent = "1";
    await db
      .update(automations)
      .set({ statsDmsSent: sql`${automations.statsDmsSent} + 1` })
      .where(eq(automations.id, ctx.automation.id));
    await logAction({
      runId: ctx.run.id,
      automationId: ctx.automation.id,
      igUserId: ctx.run.igUserId,
      actionType: input.actionType,
      summary: {
        ...summary,
        delivery: canPrivateReply ? "private_reply(comment_id)" : "dm(id)",
        messageId: result.data?.message_id ?? null,
      },
      responseStatus: result.status,
    });
    return { status: "sent" };
  }

  const errorText = truncate(result.error, 300);
  await logAction({
    runId: ctx.run.id,
    automationId: ctx.automation.id,
    igUserId: ctx.run.igUserId,
    actionType: "error",
    summary: { ...summary, retryable: result.retryable, metaCode: result.code ?? null },
    responseStatus: result.status,
    errorMessage: errorText,
  });

  if (result.retryable) {
    const scheduled = await scheduleRetry(ctx, ctx.nodeId, errorText);
    if (scheduled) return { status: "scheduled" };
  }
  return { status: "failed", error: errorText };
}

async function deliverPublicReply(
  ctx: EngineContext,
  text: string,
): Promise<{ ok: boolean; error?: string }> {
  const commentId = ctx.state.vars.comment_id;
  if (!commentId) return { ok: false, error: "No comment id available for public reply." };
  const rendered = truncateMessage(renderTemplate(text, buildVariables(ctx)), 2200);
  const result = await ctx.api.publicReply(commentId, rendered);
  if (result.ok) {
    await logAction({
      runId: ctx.run.id,
      automationId: ctx.automation.id,
      igUserId: ctx.run.igUserId,
      actionType: "public_reply",
      summary: { label: "Public comment reply", textPreview: rendered.slice(0, 180), commentId },
      responseStatus: result.status,
    });
    return { ok: true };
  }
  await logAction({
    runId: ctx.run.id,
    automationId: ctx.automation.id,
    igUserId: ctx.run.igUserId,
    actionType: "error",
    summary: { label: "Public comment reply failed", commentId, retryable: result.retryable },
    responseStatus: result.status,
    errorMessage: truncate(result.error, 300),
  });
  return { ok: false, error: result.error };
}

/* -------------------------------------------------------------------------- */
/*  Flow navigation                                                           */
/* -------------------------------------------------------------------------- */

export function nextNodeId(flow: AutomationFlow, nodeId: string, handle?: string | null): string | null {
  const outgoing = flow.edges.filter((e) => e.source === nodeId);
  if (outgoing.length === 0) return null;
  if (handle) {
    const exact = outgoing.find((e) => (e.sourceHandle ?? "") === handle);
    if (exact) return exact.target;
    const fallback = outgoing.find((e) => !e.sourceHandle);
    return fallback?.target ?? null;
  }
  const plain = outgoing.find((e) => !e.sourceHandle) ?? outgoing[0];
  return plain?.target ?? null;
}

/* -------------------------------------------------------------------------- */
/*  Waiting-node reply handling                                               */
/* -------------------------------------------------------------------------- */

function extractEmail(text: string): string | null {
  const match = EMAIL_REGEX.exec(text.trim());
  return match ? match[0].toLowerCase() : null;
}

function extractPhone(text: string): string | null {
  const cleaned = text.replace(/[()\s-]/g, "");
  const match = /\+?\d{8,15}/.exec(cleaned);
  if (!match) return null;
  const normalized = normalizePhone(match[0]);
  return isValidPhone(normalized) ? normalized : null;
}

type WaitingResolution =
  | { kind: "wait" }
  | { kind: "continue"; nodeId: string; handle: string }
  | { kind: "failed"; error: string };

async function handleWaitingReply(
  ctx: EngineContext,
  incomingText: string,
  incomingPayload: string | null,
): Promise<WaitingResolution> {
  const waiting = ctx.state.waiting;
  const node = waiting ? ctx.flow.nodes.find((n) => n.id === waiting.nodeId) : undefined;
  if (!waiting || !node) {
    ctx.state.waiting = undefined;
    return { kind: "failed", error: "Waiting state was missing its node." };
  }
  ctx.state.lastUserMessage = truncate(incomingText, 1000);
  ctx.nodeId = node.id;

  if (waiting.kind === "lead" && node.type === "collect_lead") {
    const cfg = node.data.config;
    const field = waiting.field;
    const value = field === "email" ? extractEmail(incomingText) : extractPhone(incomingText);

    if (value) {
      if (field === "email") ctx.state.collected.email = value;
      else ctx.state.collected.phone = value;
      try {
        await upsertIgLead({
          profileId: ctx.automation.profileId,
          igUserId: ctx.run.igUserId,
          igUsername: ctx.run.igUsername,
          email: ctx.state.collected.email ?? null,
          phone: ctx.state.collected.phone ?? null,
          name: ctx.state.collected.name ?? null,
          tags: ["dm", ...cfg.tags],
          sourceRefId: ctx.automation.id,
        });
      } catch (error) {
        return { kind: "failed", error: `Could not save lead: ${error instanceof Error ? error.message : "unknown error"}` };
      }
      await logAction({
        runId: ctx.run.id,
        automationId: ctx.automation.id,
        igUserId: ctx.run.igUserId,
        actionType: "lead_capture",
        summary: {
          field,
          igUsername: ctx.state.vars.username ?? null,
          tags: cfg.tags,
          automation: ctx.automation.name,
        },
      });
      ctx.state.waiting = undefined;
      return { kind: "continue", nodeId: node.id, handle: "valid" };
    }

    // Invalid input: ask once more politely, then follow the "invalid" branch.
    waiting.attempts = (waiting.attempts ?? 0) + 1;
    const prompt = cfg.invalidPrompt?.trim()
      ? cfg.invalidPrompt
      : field === "email"
        ? "That doesn't look like a valid email. Please send it again (e.g. name@example.com)."
        : "That doesn't look like a valid WhatsApp number. Please send it with country code (e.g. +91 98765 43210).";
    const delivery = await deliverDm(ctx, {
      actionType: "private_dm",
      text: prompt,
      summaryLabel: "Lead capture retry prompt",
    });
    if (delivery.status === "failed") return { kind: "failed", error: delivery.error };
    if (waiting.attempts < 2) {
      ctx.state.waiting = waiting;
      return { kind: "wait" };
    }
    ctx.state.waiting = undefined;
    return { kind: "continue", nodeId: node.id, handle: "invalid" };
  }

  if (waiting.kind === "follow" && node.type === "follow_gate") {
    const payload = (incomingPayload ?? "").trim();
    const normalized = incomingText.trim().toLowerCase();
    const isSkip =
      payload === INTERNAL_PAYLOADS.followSkip ||
      (!payload && /^(skip|no|later|not now|nope)\b/.test(normalized));
    const handle = isSkip ? "skip" : "followed";
    await logAction({
      runId: ctx.run.id,
      automationId: ctx.automation.id,
      igUserId: ctx.run.igUserId,
      actionType: "follow_gate",
      summary: {
        result: isSkip ? "skipped" : "confirmed",
        via: payload ? "quick_reply" : "text",
        igUsername: ctx.state.vars.username ?? null,
      },
    });
    ctx.state.waiting = undefined;
    return { kind: "continue", nodeId: node.id, handle };
  }

  // Generic wait (reserved)
  ctx.state.waiting = undefined;
  return { kind: "continue", nodeId: node.id, handle: "valid" };
}

/* -------------------------------------------------------------------------- */
/*  Node execution                                                            */
/* -------------------------------------------------------------------------- */

async function executeNode(
  ctx: EngineContext,
  node: FlowNode,
  retryAttempt: number,
): Promise<NodeResult> {
  ctx.nodeId = node.id;
  ctx.retryAttempt = retryAttempt;
  const vars = buildVariables(ctx);

  switch (node.type) {
    case "trigger":
      return { kind: "continue", summary: "Triggered" };

    case "condition": {
      const cfg = node.data.config;
      const text =
        cfg.field === "last_reply"
          ? ctx.state.lastUserMessage ?? ctx.state.vars.trigger_text ?? ""
          : ctx.state.vars.trigger_text ?? "";
      const check: TriggerMatchResult = matchTriggerText({ text, keywords: cfg.keywords, mode: cfg.matchMode });
      return {
        kind: "continue",
        handle: check.matched ? "true" : "false",
        summary: check.matched ? `Matched "${check.matchedKeyword ?? "any"}"` : "No keyword match",
      };
    }

    case "delay": {
      const cfg = node.data.config;
      const targetId = nextNodeId(ctx.flow, node.id, null);
      if (!targetId) return { kind: "end", summary: "Delay with no next node" };
      const unitMs = cfg.unit === "seconds" ? 1000 : cfg.unit === "minutes" ? 60_000 : 3_600_000;
      const runAt = new Date(ctx.now.getTime() + cfg.amount * unitMs);
      await db.insert(automationJobs).values({
        id: newId("job"),
        kind: "resume_run",
        payloadJson: { runId: ctx.run.id, nodeId: targetId, delay: `${cfg.amount}${cfg.unit}` },
        runAt,
        attempts: 0,
        status: "pending",
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      ctx.state.waiting = undefined;
      await saveRun(ctx.run.id, { status: "running", state: ctx.state, currentNodeId: targetId, lastActionAt: new Date() });
      return { kind: "scheduled", summary: `Delayed for ${cfg.amount} ${cfg.unit}` };
    }

    case "public_reply": {
      const replies = node.data.config.replies;
      const picked = pickRandom(replies);
      if (!picked) return { kind: "continue", summary: "No public reply variants configured" };
      if (!ctx.state.vars.comment_id) {
        await logAction({
          runId: ctx.run.id,
          automationId: ctx.automation.id,
          igUserId: ctx.run.igUserId,
          actionType: "public_reply",
          summary: { skipped: true, reason: "Trigger is not a comment" },
        });
        return { kind: "continue", summary: "Public reply skipped (not a comment trigger)" };
      }
      const res = await deliverPublicReply(ctx, picked);
      // A failed public reply should not block the private DM that follows.
      return { kind: "continue", summary: res.ok ? "Public reply posted" : "Public reply failed (continuing to DM)" };
    }

    case "send_dm": {
      const cfg = node.data.config;
      const quickReplies: { title: string; payload: string }[] = [];
      for (const button of cfg.buttons.slice(0, 3)) {
        if (button.type === "url") {
          if (!button.linkSlug) continue;
          quickReplies.push({
            title: button.title.slice(0, 20),
            payload: buildInternalUrlPayload(button.linkSlug),
          });
        } else {
          quickReplies.push({
            title: button.title.slice(0, 20),
            payload: (button.payload || button.title).slice(0, 1000),
          });
        }
      }
      const delivery = await deliverDm(ctx, {
        actionType: "private_dm",
        text: cfg.text,
        quickReplies,
        imageUrl: cfg.imageUrl || undefined,
        summaryLabel: "Automated DM",
      });
      if (delivery.status === "sent") return { kind: "continue", summary: "DM sent" };
      if (delivery.status === "scheduled") return { kind: "scheduled", summary: "DM scheduled for retry" };
      return { kind: "fail", error: delivery.error };
    }

    case "follow_gate": {
      const cfg = node.data.config;
      if (cfg.checkApi) {
        const check = await ctx.api.checkFollow(ctx.run.igUserId);
        if (check.known && check.following === true) {
          await logAction({
            runId: ctx.run.id,
            automationId: ctx.automation.id,
            igUserId: ctx.run.igUserId,
            actionType: "follow_gate",
            summary: { result: "confirmed_via_api" },
          });
          return { kind: "continue", handle: "followed", summary: "Follow confirmed via API" };
        }
      }
      const delivery = await deliverDm(ctx, {
        actionType: "follow_gate",
        text: cfg.message,
        quickReplies: [
          { title: cfg.followedLabel, payload: INTERNAL_PAYLOADS.followConfirmed },
          { title: cfg.skipLabel, payload: INTERNAL_PAYLOADS.followSkip },
        ],
        summaryLabel: "Follow gate prompt",
      });
      if (delivery.status === "failed") return { kind: "fail", error: delivery.error };
      if (delivery.status === "scheduled") return { kind: "scheduled", summary: "Follow gate scheduled for retry" };
      ctx.state.waiting = { kind: "follow", nodeId: node.id, attempts: 0 };
      return { kind: "wait", summary: "Waiting for follow confirmation" };
    }

    case "collect_lead": {
      const cfg = node.data.config;
      const delivery = await deliverDm(ctx, {
        actionType: "private_dm",
        text: cfg.prompt,
        summaryLabel: `Lead capture prompt (${cfg.field})`,
      });
      if (delivery.status === "failed") return { kind: "fail", error: delivery.error };
      if (delivery.status === "scheduled") return { kind: "scheduled", summary: "Lead prompt scheduled for retry" };
      ctx.state.waiting = { kind: "lead", nodeId: node.id, field: cfg.field, attempts: 0, tags: cfg.tags };
      return { kind: "wait", summary: "Waiting for lead details" };
    }

    case "ai_reply": {
      const cfg = node.data.config;
      const userMessage = ctx.state.lastUserMessage || ctx.state.vars.trigger_text || "";
      const context = [
        `Instagram username: ${vars.username}`,
        `Lead collected: email=${ctx.state.collected.email ?? "unknown"}, phone=${ctx.state.collected.phone ?? "unknown"}`,
        "Business facts: reply helpfully and briefly; do not invent offers or links.",
      ].join("\n");
      const ai = await generateAiReply({
        profileId: ctx.automation.profileId,
        systemPrompt: renderTemplate(cfg.systemPrompt, vars),
        userMessage,
        context: cfg.includeRecentLead ? context : "",
      });
      let text: string;
      if (ai.ok) {
        text = ai.text;
      } else {
        if (ai.reason === "not_configured") {
          await logAction({
            runId: ctx.run.id,
            automationId: ctx.automation.id,
            igUserId: ctx.run.igUserId,
            actionType: "error",
            summary: { label: "AI provider not configured", fallbackUsed: Boolean(cfg.fallbackMessage) },
            errorMessage: "AI provider is not configured. Falling back to the static message.",
          });
        } else if (ai.reason === "provider_error") {
          await logAction({
            runId: ctx.run.id,
            automationId: ctx.automation.id,
            igUserId: ctx.run.igUserId,
            actionType: "error",
            summary: { label: "AI provider error", fallbackUsed: Boolean(cfg.fallbackMessage) },
            errorMessage: ai.error ?? "AI provider error",
          });
        }
        text = cfg.fallbackMessage?.trim() || "";
        if (!text) return { kind: "fail", error: "AI reply failed and no static fallback message is configured." };
      }
      const delivery = await deliverDm(ctx, {
        actionType: "ai_reply",
        text,
        summaryLabel: ai.ok ? "AI reply" : "AI fallback reply",
      });
      if (delivery.status === "sent") return { kind: "continue", summary: ai.ok ? "AI reply sent" : "AI fallback sent" };
      if (delivery.status === "scheduled") return { kind: "scheduled", summary: "AI reply scheduled for retry" };
      return { kind: "fail", error: delivery.error };
    }

    case "webhook": {
      const cfg = node.data.config;
      const url = cfg.url.trim();
      if (url) {
        const allowed = isAllowedWebhookUrl(url);
        if (!allowed.ok) return { kind: "fail", error: `Webhook URL blocked: ${allowed.reason}` };
      }
      const payload = {
        runId: ctx.run.id,
        automationId: ctx.automation.id,
        automationName: ctx.automation.name,
        igUserId: ctx.run.igUserId,
        igUsername: ctx.run.igUsername,
        triggerText: ctx.run.triggerText,
        collected: cfg.includeLead ? ctx.state.collected : undefined,
        vars: ctx.state.vars,
        history: ctx.state.history.slice(-10),
      };
      const res = await sendN8nEvent(ctx.automation.profileId, "automation.webhook", payload, {
        url: url || undefined,
        timeoutMs: 6000,
      });
      if (res.skipped) return { kind: "continue", summary: "Webhook skipped (no URL configured)" };
      return { kind: "continue", summary: res.ok ? "Outbound webhook delivered" : "Outbound webhook failed" };
    }

    case "end":
      return { kind: "end", summary: "Flow ended" };

    default:
      return { kind: "fail", error: "Unknown node type." };
  }
}

/* -------------------------------------------------------------------------- */
/*  Run loop                                                                  */
/* -------------------------------------------------------------------------- */

async function runLoop(
  ctx: EngineContext,
  startNodeId: string,
  retryAttempt: number,
): Promise<RunOutcome> {
  let nodeId: string | null = startNodeId;
  let steps = 0;
  ctx.flow = ctx.flow;

  while (nodeId && steps < MAX_STEPS) {
    steps++;
    const node = ctx.flow.nodes.find((n) => n.id === nodeId);
    if (!node) {
      await failRun(ctx, `Flow node "${nodeId}" was not found.`, nodeId);
      return { ok: false, error: "Flow node missing" };
    }
    ctx.nodeId = node.id;
    ctx.now = new Date();

    const result = await executeNode(ctx, node, retryAttempt);

    if (result.kind === "wait") {
      pushHistory(ctx.state, node, result.summary ?? "Waiting for reply", ctx.now);
      await saveRun(ctx.run.id, {
        status: "waiting_reply",
        state: ctx.state,
        currentNodeId: node.id,
        lastActionAt: new Date(),
      });
      return { ok: true, waiting: true };
    }
    if (result.kind === "scheduled") {
      pushHistory(ctx.state, node, result.summary ?? "Scheduled", ctx.now);
      // Delay already persisted its cursor; failed sends keep this node for retry.
      if (node.type !== "delay") {
        await saveRun(ctx.run.id, {
          status: "running",
          state: ctx.state,
          currentNodeId: node.id,
          lastActionAt: new Date(),
        });
      }
      return { ok: true, scheduled: true };
    }
    if (result.kind === "fail") {
      await failRun(ctx, result.error, node.id);
      return { ok: false, error: result.error };
    }
    if (result.kind === "end") {
      pushHistory(ctx.state, node, result.summary ?? "Ended", ctx.now);
      await completeRun(ctx, node.id);
      return { ok: true, completed: true };
    }

    pushHistory(ctx.state, node, result.summary ?? node.data.label, ctx.now);
    const nextId = nextNodeId(ctx.flow, node.id, result.handle ?? null);
    if (!nextId) {
      await completeRun(ctx, node.id);
      return { ok: true, completed: true };
    }
    nodeId = nextId;
    await saveRun(ctx.run.id, { status: "running", state: ctx.state, currentNodeId: nodeId, lastActionAt: new Date() });
  }

  if (steps >= MAX_STEPS) {
    const error = "Flow exceeded the maximum step count (possible loop).";
    await failRun(ctx, error, nodeId);
    return { ok: false, error };
  }
  await completeRun(ctx, null);
  return { ok: true, completed: true };
}

/* -------------------------------------------------------------------------- */
/*  Public entry point                                                        */
/* -------------------------------------------------------------------------- */

export async function executeRun(
  runId: string,
  options?: {
    incomingText?: string;
    incomingPayload?: string | null;
    startNodeId?: string;
    retryAttempt?: number;
  },
): Promise<RunOutcome> {
  const runRows = await db.select().from(automationRuns).where(eq(automationRuns.id, runId)).limit(1);
  const run = runRows[0];
  if (!run) return { ok: false, error: "Run not found." };
  if (run.status === "completed" || run.status === "failed") {
    return { ok: true, skipped: true };
  }

  const automationRows = await db.select().from(automations).where(eq(automations.id, run.automationId)).limit(1);
  const automation = automationRows[0];
  if (!automation) {
    await db.update(automationRuns).set({ status: "failed" }).where(eq(automationRuns.id, run.id));
    return { ok: false, error: "Automation not found." };
  }
  if (!automation.igAccountId) {
    await db.update(automationRuns).set({ status: "failed", lastActionAt: new Date() }).where(eq(automationRuns.id, run.id));
    await logAction({
      runId: run.id,
      automationId: automation.id,
      igUserId: run.igUserId,
      actionType: "error",
      summary: { context: "no_ig_account" },
      errorMessage: "No Instagram account is connected to this automation.",
    });
    return { ok: false, error: "No Instagram account connected." };
  }
  const accountRows = await db.select().from(igAccounts).where(eq(igAccounts.id, automation.igAccountId)).limit(1);
  const account = accountRows[0];
  if (!account || !account.isActive) {
    await db.update(automationRuns).set({ status: "failed", lastActionAt: new Date() }).where(eq(automationRuns.id, run.id));
    await logAction({
      runId: run.id,
      automationId: automation.id,
      igUserId: run.igUserId,
      actionType: "error",
      summary: { context: "ig_account_inactive" },
      errorMessage: "The connected Instagram account is missing or inactive.",
    });
    return { ok: false, error: "Instagram account inactive." };
  }

  const { flow, issues } = parseFlow(automation.flowJson);
  if (!flow) {
    await db.update(automationRuns).set({ status: "failed" }).where(eq(automationRuns.id, run.id));
    await logAction({
      runId: run.id,
      automationId: automation.id,
      igUserId: run.igUserId,
      actionType: "error",
      summary: { context: "invalid_flow", errors: issues.filter((i) => i.level === "error").slice(0, 5) },
      errorMessage: "The automation flow is invalid.",
    });
    return { ok: false, error: "Invalid flow." };
  }

  let token: string;
  try {
    token = decryptString(account.accessTokenEncrypted);
  } catch {
    await db.update(automationRuns).set({ status: "failed" }).where(eq(automationRuns.id, run.id));
    await logAction({
      runId: run.id,
      automationId: automation.id,
      igUserId: run.igUserId,
      actionType: "error",
      summary: { context: "token_decrypt_failed" },
      errorMessage: "Could not decrypt the Instagram access token. Check ENCRYPTION_KEY and reconnect the account.",
    });
    return { ok: false, error: "Token decrypt failed." };
  }

  let api: GraphApiClient;
  try {
    api = new GraphApiClient({
      igUserId: account.igUserId,
      pageId: account.pageId,
      apiBase: account.apiBase,
      accessToken: token,
    });
  } catch (error) {
    await db.update(automationRuns).set({ status: "failed" }).where(eq(automationRuns.id, run.id));
    await logAction({
      runId: run.id,
      automationId: automation.id,
      igUserId: run.igUserId,
      actionType: "error",
      summary: { context: "meta_config_error" },
      errorMessage: error instanceof Error ? error.message : "Meta API is not configured.",
    });
    return { ok: false, error: "Meta API is not configured." };
  }

  const ctx: EngineContext = {
    run,
    automation,
    account,
    api,
    state: normalizeState(run.stateJson),
    flow,
    now: new Date(),
    retryAttempt: options?.retryAttempt ?? 0,
    nodeId: run.currentNodeId ?? "",
    accountToken: token,
  };

  // Case 1: waiting for a user reply and an incoming DM just arrived.
  if (run.status === "waiting_reply" && options?.incomingText !== undefined) {
    if (!isWindowOpen(run, ctx.now)) {
      await logAction({
        runId: run.id,
        automationId: automation.id,
        igUserId: run.igUserId,
        actionType: "error",
        summary: { context: "waiting_window_expired" },
        errorMessage: "The 24-hour window expired before the user replied.",
      });
      await failRun(ctx, "24-hour window expired before reply.", run.currentNodeId);
      return { ok: false, error: "Window expired." };
    }
    const resolution = await handleWaitingReply(ctx, options.incomingText, options.incomingPayload ?? null);
    if (resolution.kind === "wait") {
      await saveRun(run.id, { status: "waiting_reply", state: ctx.state, lastActionAt: new Date() });
      return { ok: true, waiting: true };
    }
    if (resolution.kind === "failed") {
      await failRun(ctx, resolution.error, run.currentNodeId);
      return { ok: false, error: resolution.error };
    }
    const waitingNode = ctx.flow.nodes.find((n) => n.id === resolution.nodeId);
    if (waitingNode) pushHistory(ctx.state, waitingNode, `Reply handled → ${resolution.handle}`, ctx.now);
    const nextId = nextNodeId(ctx.flow, resolution.nodeId, resolution.handle);
    if (!nextId) {
      await completeRun(ctx, resolution.nodeId);
      return { ok: true, completed: true };
    }
    await saveRun(run.id, { status: "running", state: ctx.state, currentNodeId: nextId, lastActionAt: new Date() });
    return runLoop(ctx, nextId, 0);
  }

  // Waiting runs cannot execute without a reply; nothing to do.
  if (run.status === "waiting_reply") {
    return { ok: true, waiting: true };
  }

  // Case 2: resume at a specific node (delay resume or retry) or the run cursor.
  const trigger = flow.nodes.find((n) => n.type === "trigger");
  const startNodeId =
    options?.startNodeId ??
    ((run.currentNodeId && flow.nodes.some((n) => n.id === run.currentNodeId)) ? run.currentNodeId : null) ??
    trigger?.id;
  if (!startNodeId) {
    await failRun(ctx, "Flow has no trigger node.", null);
    return { ok: false, error: "Flow has no trigger node." };
  }
  if (run.status !== "running") {
    await saveRun(run.id, { status: "running", lastActionAt: new Date() });
  }
  return runLoop(ctx, startNodeId, options?.retryAttempt ?? 0);
}

/* -------------------------------------------------------------------------- */
/*  Run creation (called by the webhook processor)                            */
/* -------------------------------------------------------------------------- */

export type CreateRunInput = {
  automation: AutomationRow;
  webhookEventId: string | null;
  igUserId: string;
  igUsername?: string | null;
  triggerText: string;
  vars: Record<string, string>;
  windowHours?: number;
  fireCount?: number;
};

export async function createAutomationRun(input: CreateRunInput): Promise<AutomationRunRow | null> {
  const { flow } = parseFlow(input.automation.flowJson);
  if (!flow) return null;
  const trigger = flow.nodes.find((n) => n.type === "trigger");
  const now = new Date();
  const state = emptyState(input.vars);
  state.collected.igUsername = input.igUsername ?? undefined;
  state.vars.ig_user_id = input.igUserId;
  if (input.igUsername) state.vars.username = input.igUsername;

  const [run] = await db
    .insert(automationRuns)
    .values({
      id: newId("run"),
      automationId: input.automation.id,
      webhookEventId: input.webhookEventId,
      igUserId: input.igUserId,
      igUsername: input.igUsername ?? null,
      triggerText: truncate(input.triggerText, 1000),
      currentNodeId: trigger?.id ?? null,
      stateJson: state,
      status: "running",
      lastActionAt: now,
      expiresAt: new Date(now.getTime() + (input.windowHours ?? 24) * 3_600_000),
      createdAt: now,
    })
    .returning();
  if (!run) return null;
  await db
    .update(automations)
    .set({ statsTriggers: sql`${automations.statsTriggers} + 1` })
    .where(eq(automations.id, input.automation.id));
  return run;
}

export async function findRunForEvent(webhookEventId: string, automationId: string): Promise<AutomationRunRow | null> {
  const rows = await db
    .select()
    .from(automationRuns)
    .where(and(eq(automationRuns.webhookEventId, webhookEventId), eq(automationRuns.automationId, automationId)))
    .limit(1);
  return rows[0] ?? null;
}

export type { FlowNodeType };
