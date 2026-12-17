import { z } from "zod";
import safeRegex from "safe-regex2";

/* -------------------------------------------------------------------------- */
/*  Primitives                                                                */
/* -------------------------------------------------------------------------- */

export const triggerTypeSchema = z.enum(["comment", "dm", "story_reply"]);
export type TriggerType = z.infer<typeof triggerTypeSchema>;

export const matchModeSchema = z.enum(["contains", "exact", "starts_with", "regex", "any"]);
export type MatchMode = z.infer<typeof matchModeSchema>;

export const postScopeSchema = z.enum(["any", "specific"]);
export type PostScope = z.infer<typeof postScopeSchema>;

export const automationStatusSchema = z.enum(["draft", "active", "paused"]);
export type AutomationStatus = z.infer<typeof automationStatusSchema>;

export const flowNodeTypeSchema = z.enum([
  "trigger",
  "condition",
  "delay",
  "public_reply",
  "send_dm",
  "follow_gate",
  "collect_lead",
  "ai_reply",
  "webhook",
  "end",
]);
export type FlowNodeType = z.infer<typeof flowNodeTypeSchema>;

/* -------------------------------------------------------------------------- */
/*  Meta platform limits (kept in one place for UI warnings + validation)     */
/* -------------------------------------------------------------------------- */

export const META_LIMITS = {
  dmTextMax: 1000,
  publicReplyMax: 2200,
  buttonsMax: 3,
  buttonTitleMax: 20,
  quickRepliesMax: 13,
  maxNodes: 40,
  maxEdges: 80,
  maxDelayHours: 24 * 7,
  maxRegexLength: 200,
} as const;

/* -------------------------------------------------------------------------- */
/*  Node configs                                                              */
/* -------------------------------------------------------------------------- */

export const triggerConfigSchema = z.object({
  triggerType: triggerTypeSchema.optional(),
});

export const conditionConfigSchema = z.object({
  keywords: z.array(z.string().trim().min(1).max(80)).max(30).default([]),
  matchMode: matchModeSchema.default("contains"),
  /** Which incoming text to test. Defaults to the latest user message. */
  field: z.enum(["trigger_text", "last_reply"]).default("trigger_text"),
});
export type ConditionConfig = z.infer<typeof conditionConfigSchema>;

export const delayConfigSchema = z.object({
  amount: z.number().int().min(1).max(600).default(5),
  unit: z.enum(["seconds", "minutes", "hours"]).default("seconds"),
});
export type DelayConfig = z.infer<typeof delayConfigSchema>;

export const publicReplyConfigSchema = z.object({
  /** 3–5 variants recommended; one is picked at random per trigger. */
  replies: z.array(z.string().trim().min(1).max(META_LIMITS.publicReplyMax)).min(1).max(5).default([]),
});

export const dmButtonSchema = z.object({
  type: z.enum(["postback", "url"]),
  title: z.string().trim().min(1).max(META_LIMITS.buttonTitleMax),
  /** For postback buttons: payload sent back by the user. */
  payload: z.string().trim().max(200).optional(),
  /** For url buttons: short-link slug resolved to /go/<slug> for click tracking. */
  linkSlug: z.string().trim().max(80).regex(/^[a-z0-9-]*$/i).optional(),
});
export type DmButton = z.infer<typeof dmButtonSchema>;

export const sendDmConfigSchema = z.object({
  text: z.string().trim().min(1).max(META_LIMITS.dmTextMax).default(""),
  imageUrl: z.string().trim().url().max(2000).optional().or(z.literal("")),
  buttons: z.array(dmButtonSchema).max(META_LIMITS.buttonsMax).default([]),
});
export type SendDmConfig = z.infer<typeof sendDmConfigSchema>;

export const followGateConfigSchema = z.object({
  message: z.string().trim().min(1).max(META_LIMITS.dmTextMax).default(""),
  followedLabel: z.string().trim().min(1).max(META_LIMITS.buttonTitleMax).default("I followed ✅"),
  skipLabel: z.string().trim().min(1).max(META_LIMITS.buttonTitleMax).default("Skip for now"),
  /** Attempts Meta's is_user_follow_business field when available. */
  checkApi: z.boolean().default(false),
});
export type FollowGateConfig = z.infer<typeof followGateConfigSchema>;

export const collectLeadConfigSchema = z.object({
  field: z.enum(["email", "phone"]).default("email"),
  prompt: z.string().trim().min(1).max(META_LIMITS.dmTextMax).default(""),
  invalidPrompt: z.string().trim().min(1).max(META_LIMITS.dmTextMax).default(""),
  tags: z.array(z.string().trim().min(1).max(40)).max(10).default([]),
});
export type CollectLeadConfig = z.infer<typeof collectLeadConfigSchema>;

export const aiReplyConfigSchema = z.object({
  systemPrompt: z.string().trim().max(4000).default(""),
  fallbackMessage: z.string().trim().min(1).max(META_LIMITS.dmTextMax).default(""),
  includeRecentLead: z.boolean().default(false),
});
export type AiReplyConfig = z.infer<typeof aiReplyConfigSchema>;

export const webhookConfigSchema = z.object({
  url: z.string().trim().max(2000).default(""),
  /** Sign with N8N_WEBHOOK_SECRET / N8N_INBOUND_SECRET instead of a per-node key. */
  useGlobalSecret: z.boolean().default(true),
  includeLead: z.boolean().default(true),
});
export type WebhookConfig = z.infer<typeof webhookConfigSchema>;

export const endConfigSchema = z.object({});

/* -------------------------------------------------------------------------- */
/*  Flow nodes                                                                */
/* -------------------------------------------------------------------------- */

export const positionSchema = z.object({ x: z.number().finite(), y: z.number().finite() });

const nodeBase = {
  id: z.string().min(1).max(64),
  position: positionSchema,
};

export const flowNodeSchema = z.discriminatedUnion("type", [
  z.object({
    ...nodeBase,
    type: z.literal("trigger"),
    data: z.object({ label: z.string().max(80).default("Trigger"), config: triggerConfigSchema.default({}) }),
  }),
  z.object({
    ...nodeBase,
    type: z.literal("condition"),
    data: z.object({ label: z.string().max(80).default("Keyword Filter"), config: conditionConfigSchema }),
  }),
  z.object({
    ...nodeBase,
    type: z.literal("delay"),
    data: z.object({ label: z.string().max(80).default("Delay"), config: delayConfigSchema }),
  }),
  z.object({
    ...nodeBase,
    type: z.literal("public_reply"),
    data: z.object({ label: z.string().max(80).default("Public Reply"), config: publicReplyConfigSchema }),
  }),
  z.object({
    ...nodeBase,
    type: z.literal("send_dm"),
    data: z.object({ label: z.string().max(80).default("Send DM"), config: sendDmConfigSchema }),
  }),
  z.object({
    ...nodeBase,
    type: z.literal("follow_gate"),
    data: z.object({ label: z.string().max(80).default("Follow Gate"), config: followGateConfigSchema }),
  }),
  z.object({
    ...nodeBase,
    type: z.literal("collect_lead"),
    data: z.object({ label: z.string().max(80).default("Collect Lead"), config: collectLeadConfigSchema }),
  }),
  z.object({
    ...nodeBase,
    type: z.literal("ai_reply"),
    data: z.object({ label: z.string().max(80).default("AI Reply"), config: aiReplyConfigSchema }),
  }),
  z.object({
    ...nodeBase,
    type: z.literal("webhook"),
    data: z.object({ label: z.string().max(80).default("Outbound Webhook"), config: webhookConfigSchema }),
  }),
  z.object({
    ...nodeBase,
    type: z.literal("end"),
    data: z.object({ label: z.string().max(80).default("End"), config: endConfigSchema.default({}) }),
  }),
]);

export type FlowNode = z.infer<typeof flowNodeSchema>;
export type FlowNodeOf<T extends FlowNodeType> = Extract<FlowNode, { type: T }>;
export type AnyNodeConfig = FlowNode["data"]["config"];

export const flowEdgeSchema = z.object({
  id: z.string().min(1).max(96),
  source: z.string().min(1).max(64),
  target: z.string().min(1).max(64),
  sourceHandle: z.string().max(32).nullable().optional(),
  targetHandle: z.string().max(32).nullable().optional(),
});
export type FlowEdge = z.infer<typeof flowEdgeSchema>;

export const flowSchema = z.object({
  version: z.literal(1),
  nodes: z.array(flowNodeSchema).max(META_LIMITS.maxNodes),
  edges: z.array(flowEdgeSchema).max(META_LIMITS.maxEdges),
});
export type AutomationFlow = z.infer<typeof flowSchema>;

/* -------------------------------------------------------------------------- */
/*  Runtime state                                                             */
/* -------------------------------------------------------------------------- */

export type LeadField = "email" | "phone";

export type WaitingState =
  | { kind: "lead"; nodeId: string; field: LeadField; attempts: number; tags: string[] }
  | { kind: "follow"; nodeId: string; attempts: number }
  | { kind: "reply"; nodeId: string; attempts: number };

export type AutomationState = {
  vars: Record<string, string>;
  collected: { email?: string; phone?: string; name?: string; igUsername?: string };
  lastUserMessage?: string;
  waiting?: WaitingState;
  fireCount?: number;
  history: Array<{ nodeId: string; type: FlowNodeType; at: string; summary: string }>;
};

export const emptyState = (vars: Record<string, string> = {}): AutomationState => ({
  vars: { ...vars },
  collected: {},
  history: [],
});

/** System-reserved quick-reply payloads used internally by the engine. */
export const INTERNAL_PAYLOADS = {
  followConfirmed: "CF_FOLLOWED",
  followSkip: "CF_SKIP",
  urlPrefix: "CF_URL:",
} as const;

export function buildInternalUrlPayload(slug: string): string {
  return `${INTERNAL_PAYLOADS.urlPrefix}${slug}`;
}

/* -------------------------------------------------------------------------- */
/*  Validation                                                                */
/* -------------------------------------------------------------------------- */

export type FlowIssue = { level: "error" | "warning"; message: string; nodeId?: string };

export function validateFlow(flow: AutomationFlow): FlowIssue[] {
  const issues: FlowIssue[] = [];
  const nodeIds = new Set<string>();
  for (const node of flow.nodes) {
    if (nodeIds.has(node.id)) {
      issues.push({ level: "error", message: `Duplicate node id "${node.id}".`, nodeId: node.id });
    }
    nodeIds.add(node.id);
  }
  const triggers = flow.nodes.filter((n) => n.type === "trigger");
  if (triggers.length !== 1) {
    issues.push({ level: "error", message: "A flow needs exactly one Trigger node." });
  }
  const triggerId = triggers[0]?.id;

  const outgoing = new Map<string, FlowEdge[]>();
  const incoming = new Map<string, FlowEdge[]>();
  for (const edge of flow.edges) {
    if (!nodeIds.has(edge.source) || !nodeIds.has(edge.target)) {
      issues.push({ level: "error", message: `Edge ${edge.id} references a missing node.` });
      continue;
    }
    if (edge.source === edge.target) {
      issues.push({ level: "error", message: "A node cannot connect to itself.", nodeId: edge.source });
    }
    outgoing.set(edge.source, [...(outgoing.get(edge.source) ?? []), edge]);
    incoming.set(edge.target, [...(incoming.get(edge.target) ?? []), edge]);
  }

  if (triggerId && (incoming.get(triggerId)?.length ?? 0) > 0) {
    issues.push({ level: "error", message: "The Trigger node cannot have incoming connections.", nodeId: triggerId });
  }

  for (const node of flow.nodes) {
    const edges = outgoing.get(node.id) ?? [];
    switch (node.type) {
      case "trigger":
        if (edges.length === 0) {
          issues.push({ level: "warning", message: "Trigger is not connected to any action.", nodeId: node.id });
        }
        break;
      case "condition":
        if (!edges.some((e) => e.sourceHandle === "true")) {
          issues.push({ level: "error", message: "Condition needs a TRUE branch.", nodeId: node.id });
        }
        if (!edges.some((e) => e.sourceHandle === "false")) {
          issues.push({ level: "warning", message: "Condition has no FALSE branch; unmatched messages will stop.", nodeId: node.id });
        }
        if (node.data.config.matchMode !== "any" && node.data.config.keywords.length === 0) {
          issues.push({ level: "error", message: "Add at least one keyword or choose match mode 'any'.", nodeId: node.id });
        }
        if (node.data.config.matchMode === "regex") {
          const { regexProblems } = checkSafeRegexes(node.data.config.keywords);
          for (const p of regexProblems) issues.push({ level: "error", message: p, nodeId: node.id });
        }
        break;
      case "delay": {
        const { amount, unit } = node.data.config;
        const seconds = unit === "seconds" ? amount : unit === "minutes" ? amount * 60 : amount * 3600;
        if (seconds > META_LIMITS.maxDelayHours * 3600) {
          issues.push({ level: "error", message: `Delay exceeds ${META_LIMITS.maxDelayHours / 24} days.`, nodeId: node.id });
        }
        if (edges.length === 0) issues.push({ level: "warning", message: "Delay has nothing connected after it.", nodeId: node.id });
        break;
      }
      case "public_reply":
        if (node.data.config.replies.length < 3) {
          issues.push({ level: "warning", message: "Add 3–5 reply variations to look human and avoid duplicate-comment throttling.", nodeId: node.id });
        }
        if (edges.length === 0) issues.push({ level: "warning", message: "Public reply is not connected to a DM.", nodeId: node.id });
        break;
      case "send_dm": {
        const cfg = node.data.config;
        if (!cfg.text.trim()) issues.push({ level: "error", message: "DM text is empty.", nodeId: node.id });
        if (cfg.text.length > META_LIMITS.dmTextMax) issues.push({ level: "error", message: `DM text exceeds ${META_LIMITS.dmTextMax} characters (Meta limit).`, nodeId: node.id });
        if (cfg.buttons.length > META_LIMITS.buttonsMax) issues.push({ level: "error", message: `Max ${META_LIMITS.buttonsMax} buttons per DM.`, nodeId: node.id });
        for (const b of cfg.buttons) {
          if (b.title.length > META_LIMITS.buttonTitleMax) issues.push({ level: "error", message: `Button title "${b.title}" exceeds ${META_LIMITS.buttonTitleMax} chars.`, nodeId: node.id });
          if (b.type === "url" && !b.linkSlug) issues.push({ level: "error", message: `URL button "${b.title}" needs a short-link slug.`, nodeId: node.id });
          if (b.type === "postback" && !b.payload) issues.push({ level: "error", message: `Postback button "${b.title}" needs a payload.`, nodeId: node.id });
        }
        if (edges.length === 0) issues.push({ level: "warning", message: "Send DM has no next node.", nodeId: node.id });
        break;
      }
      case "follow_gate":
        if (!node.data.config.message.trim()) issues.push({ level: "error", message: "Follow gate message is empty.", nodeId: node.id });
        if (edges.length === 0) issues.push({ level: "warning", message: "Follow gate has nothing connected after it.", nodeId: node.id });
        break;
      case "collect_lead":
        if (!node.data.config.prompt.trim()) issues.push({ level: "error", message: "Lead prompt is empty.", nodeId: node.id });
        if (edges.length === 0) issues.push({ level: "warning", message: "Lead capture has nothing connected after it.", nodeId: node.id });
        break;
      case "ai_reply":
        if (!node.data.config.fallbackMessage.trim()) issues.push({ level: "warning", message: "Add a static AI fallback message in case the provider quota is exhausted.", nodeId: node.id });
        if (edges.length === 0) issues.push({ level: "warning", message: "AI reply has no next node.", nodeId: node.id });
        break;
      case "webhook":
        if (node.data.config.url && !/^https?:\/\//i.test(node.data.config.url)) {
          issues.push({ level: "error", message: "Webhook URL must start with http:// or https://.", nodeId: node.id });
        }
        break;
      case "end":
      default:
        break;
    }
  }

  // Cycle detection (simple DFS) — prevents infinite loops.
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const hasCycle = (id: string, stack: string[]): boolean => {
    if (visiting.has(id)) {
      issues.push({ level: "error", message: `Flow contains a loop: ${[...stack, id].join(" → ")}.`, nodeId: id });
      return true;
    }
    if (visited.has(id)) return false;
    visiting.add(id);
    for (const edge of outgoing.get(id) ?? []) {
      if (hasCycle(edge.target, [...stack, id])) {
        visiting.delete(id);
        return true;
      }
    }
    visiting.delete(id);
    visited.add(id);
    return false;
  };
  for (const node of flow.nodes) hasCycle(node.id, []);

  // Unreachable nodes
  if (triggerId) {
    const reachable = new Set<string>();
    const stack = [triggerId];
    while (stack.length) {
      const current = stack.pop()!;
      if (reachable.has(current)) continue;
      reachable.add(current);
      for (const edge of outgoing.get(current) ?? []) stack.push(edge.target);
    }
    for (const node of flow.nodes) {
      if (!reachable.has(node.id)) {
        issues.push({ level: "warning", message: `"${node.data.label}" is not reachable from the Trigger.`, nodeId: node.id });
      }
    }
  }

  return issues;
}

export function checkSafeRegexes(patterns: string[]): { regexProblems: string[] } {
  const regexProblems: string[] = [];
  for (const p of patterns) {
    if (p.length > META_LIMITS.maxRegexLength) {
      regexProblems.push(`Regex pattern is longer than ${META_LIMITS.maxRegexLength} characters.`);
      continue;
    }
    try {
      new RegExp(p, "i");
    } catch {
      regexProblems.push(`Invalid regex: "${p}".`);
      continue;
    }
    // Reject patterns vulnerable to catastrophic backtracking (ReDoS).
    let safe = false;
    try {
      safe = safeRegex(p, { limit: 25 });
    } catch {
      safe = false;
    }
    if (!safe) {
      regexProblems.push(`Regex may cause catastrophic backtracking (ReDoS risk): "${p}".`);
    }
  }
  return { regexProblems };
}

export function parseFlow(input: unknown): { flow: AutomationFlow | null; issues: FlowIssue[] } {
  const parsed = flowSchema.safeParse(input);
  if (!parsed.success) {
    return {
      flow: null,
      issues: parsed.error.issues.map((i) => ({
        level: "error" as const,
        message: `${i.path.join(".") || "flow"}: ${i.message}`,
      })),
    };
  }
  return { flow: parsed.data, issues: validateFlow(parsed.data) };
}

export function createEmptyFlow(): AutomationFlow {
  return {
    version: 1,
    nodes: [
      { id: "trigger-1", type: "trigger", position: { x: 40, y: 160 }, data: { label: "Trigger", config: {} } },
      {
        id: "end-1",
        type: "end",
        position: { x: 420, y: 160 },
        data: { label: "End", config: {} },
      },
    ],
    edges: [],
  };
}
