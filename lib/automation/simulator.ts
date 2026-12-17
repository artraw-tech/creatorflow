import {
  INTERNAL_PAYLOADS,
  buildInternalUrlPayload,
  parseFlow,
  type AutomationFlow,
  type FlowNode,
  type FlowNodeType,
} from "@/lib/automation/types";
import { matchTriggerText } from "@/lib/automation/matcher";
import { renderTemplate, truncateMessage } from "@/lib/automation/template";

/**
 * Dry-run simulator. NEVER performs network calls, NEVER writes to the
 * database and NEVER touches real Instagram accounts. It walks the same
 * branching rules as the runtime engine so you can test flows safely.
 */

export type SimulationStep = {
  index: number;
  nodeId: string;
  type: FlowNodeType;
  label: string;
  summary: string;
  detail?: string;
  quickReplies?: { title: string; payload: string }[];
  branch?: string | null;
};

export type SimulationResult = {
  ok: boolean;
  finalStatus: "completed" | "waiting_reply" | "failed";
  steps: SimulationStep[];
  collected: { email?: string; phone?: string; name?: string; igUsername?: string };
  error?: string;
  waitingFor?: { nodeId: string; prompt: string };
};

export type SimulationInput = {
  flow: AutomationFlow;
  triggerText: string;
  username?: string;
  igUserId?: string;
  /** Scripted user replies used by collect_lead / follow_gate / wait nodes. */
  replies?: { nodeId?: string; text: string }[];
};

const MAX_STEPS = 60;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function simulateFlow(input: SimulationInput): SimulationResult {
  const parsed = parseFlow(input.flow);
  const steps: SimulationStep[] = [];
  const collected: SimulationResult["collected"] = {};
  if (!parsed.flow) {
    return {
      ok: false,
      finalStatus: "failed",
      steps,
      collected,
      error: parsed.issues[0]?.message ?? "The flow is invalid.",
    };
  }
  const flow = parsed.flow;
  const vars: Record<string, string> = {
    username: (input.username || "test_creator").replace(/^@/, ""),
    trigger_text: input.triggerText,
    ig_user_id: input.igUserId || "dryrun_user_1",
    source: "simulator",
  };
  collected.igUsername = vars.username;
  let lastUserMessage = "";
  let waitingFor: SimulationResult["waitingFor"];

  const replies = input.replies ?? [];
  const usedReplies = new Set<number>();
  const takeReply = (nodeId: string): string | null => {
    for (let i = 0; i < replies.length; i++) {
      if (!usedReplies.has(i) && replies[i]?.nodeId === nodeId) {
        usedReplies.add(i);
        return replies[i]!.text;
      }
    }
    for (let i = 0; i < replies.length; i++) {
      if (!usedReplies.has(i) && !replies[i]?.nodeId) {
        usedReplies.add(i);
        return replies[i]!.text;
      }
    }
    return null;
  };

  const buildVars = (): Record<string, string> => ({
    ...vars,
    name: collected.name || "",
    email: collected.email || "",
    phone: collected.phone || "",
    last_reply: lastUserMessage,
  });
  const render = (text: string) => renderTemplate(text, buildVars());

  const nextNode = (nodeId: string, handle: string | null): string | null => {
    const outgoing = flow.edges.filter((e) => e.source === nodeId);
    if (outgoing.length === 0) return null;
    if (handle) {
      const exact = outgoing.find((e) => (e.sourceHandle ?? "") === handle);
      if (exact) return exact.target;
      return outgoing.find((e) => !e.sourceHandle)?.target ?? null;
    }
    return (outgoing.find((e) => !e.sourceHandle) ?? outgoing[0])?.target ?? null;
  };

  const addStep = (node: FlowNode, summary: string, extra?: Partial<SimulationStep>) => {
    steps.push({
      index: steps.length,
      nodeId: node.id,
      type: node.type,
      label: node.data.label,
      summary,
      ...extra,
    });
  };

  const finish = (status: SimulationResult["finalStatus"], error?: string): SimulationResult => ({
    ok: status !== "failed" || Boolean(waitingFor),
    finalStatus: status,
    steps,
    collected,
    ...(error ? { error } : {}),
    ...(waitingFor ? { waitingFor } : {}),
  });

  const trigger = flow.nodes.find((n) => n.type === "trigger");
  if (!trigger) return finish("failed", "Flow has no Trigger node.");
  let nodeId: string | null = trigger.id;
  let count = 0;

  while (nodeId && count < MAX_STEPS) {
    count++;
    const node = flow.nodes.find((n) => n.id === nodeId);
    if (!node) return finish("failed", `Node "${nodeId}" not found in flow.`);

    switch (node.type) {
      case "trigger": {
        addStep(node, `Triggered by ${input.triggerText ? `"${input.triggerText}"` : "test input"}`, {
          detail: `Dry-run user @${vars.username}`,
        });
        nodeId = nextNode(node.id, null);
        break;
      }

      case "condition": {
        const cfg = node.data.config;
        const textToCheck = cfg.field === "last_reply" ? lastUserMessage || vars.trigger_text || "" : vars.trigger_text || "";
        const result = matchTriggerText({ text: textToCheck, keywords: cfg.keywords, mode: cfg.matchMode });
        const branch = result.matched ? "true" : "false";
        addStep(node, result.matched ? `Matched "${result.matchedKeyword ?? "any"}" → TRUE` : "No keyword matched → FALSE", {
          branch,
          detail: `Mode: ${cfg.matchMode.replaceAll("_", " ")} · Input: "${textToCheck.slice(0, 120)}"`,
        });
        nodeId = nextNode(node.id, branch);
        break;
      }

      case "delay": {
        const cfg = node.data.config;
        addStep(node, `Delay ${cfg.amount} ${cfg.unit} skipped in dry run (would resume asynchronously)`, {
          detail: "Real runs enqueue a durable job and resume at the next node when the timer fires.",
        });
        nodeId = nextNode(node.id, null);
        break;
      }

      case "public_reply": {
        const repliesList = node.data.config.replies.map((r) => truncateMessage(render(r), 2200)).filter(Boolean);
        if (repliesList.length === 0) {
          addStep(node, "No public reply variants configured — skipped");
        } else {
          addStep(node, "Would post a public comment reply", {
            detail: repliesList[0],
            branch: "preview of 1 of " + repliesList.length + " random variants",
          });
        }
        nodeId = nextNode(node.id, null);
        break;
      }

      case "send_dm": {
        const cfg = node.data.config;
        const text = truncateMessage(render(cfg.text), 1000);
        const quickReplies = cfg.buttons
          .slice(0, 3)
          .map((b) => ({
            title: truncateMessage(render(b.title), 20),
            payload:
              b.type === "url"
                ? `→ ${b.linkSlug ? `/go/${b.linkSlug}` : "(missing slug)"}`
                : render(b.payload || b.title),
          }));
        addStep(node, "Would send DM", {
          detail: text,
          quickReplies,
        });
        nodeId = nextNode(node.id, null);
        break;
      }

      case "follow_gate": {
        const cfg = node.data.config;
        const message = truncateMessage(render(cfg.message), 1000);
        const reply = takeReply(node.id);
        const quickReplies = [
          { title: cfg.followedLabel, payload: INTERNAL_PAYLOADS.followConfirmed },
          { title: cfg.skipLabel, payload: INTERNAL_PAYLOADS.followSkip },
        ];
        if (reply === null) {
          addStep(node, "Would ask the user to follow, then wait for a button tap", {
            detail: message,
            quickReplies,
          });
          waitingFor = { nodeId: node.id, prompt: "Add a scripted reply (e.g. 'I followed' or 'Skip') to continue the dry run." };
          return finish("waiting_reply");
        }
        lastUserMessage = reply;
        const normalized = reply.trim().toLowerCase();
        const skipLabelLower = cfg.skipLabel.trim().toLowerCase();
        const isSkip =
          normalized === skipLabelLower ||
          normalized.startsWith(skipLabelLower) ||
          /^(skip|later|not now|no)\b/.test(normalized);
        const branch = isSkip ? "skip" : "followed";
        addStep(node, `Follow gate → user replied "${reply}" → ${isSkip ? "SKIP branch" : "FOLLOWED branch"}`, {
          detail: message,
          quickReplies,
          branch,
        });
        nodeId = nextNode(node.id, branch);
        break;
      }

      case "collect_lead": {
        const cfg = node.data.config;
        const prompt = truncateMessage(render(cfg.prompt), 1000);
        let attempts = 0;
        let resolved: { handle: "valid" | "invalid"; value?: string } | null = null;
        const transcript: string[] = [];
        while (attempts < 2) {
          const reply = takeReply(node.id);
          if (reply === null) {
            addStep(node, `Would ask for ${cfg.field} and wait for a reply`, {
              detail: prompt,
            });
            waitingFor = {
              nodeId: node.id,
              prompt: `Add a scripted reply with a ${cfg.field === "email" ? "valid email" : "valid phone number"} to continue.`,
            };
            return finish("waiting_reply");
          }
          attempts++;
          lastUserMessage = reply;
          const value =
            cfg.field === "email"
              ? (EMAIL_RE.exec(reply.trim())?.[0]?.toLowerCase() ?? null)
              : ((reply.match(/\+?\d[\d\s\-()]{7,17}/)?.[0]?.replace(/\D/g, "") ?? null) as string | null);
          const valid = value ? (cfg.field === "email" ? EMAIL_RE.test(value) : value.length >= 8 && value.length <= 15) : false;
          transcript.push(`User: "${reply}"`);
          if (valid && value) {
            if (cfg.field === "email") collected.email = value;
            else collected.phone = value;
            resolved = { handle: "valid", value };
            break;
          }
          transcript.push(`Invalid ${cfg.field}: ${cfg.invalidPrompt || `"That doesn't look right, try again."`}`);
        }
        const branch = resolved?.handle ?? "invalid";
        addStep(
          node,
          branch === "valid"
            ? `Captured ${cfg.field}: ${resolved?.value}`
            : `Could not capture a valid ${cfg.field} after 2 attempts → INVALID branch`,
          {
            detail: [prompt, ...transcript].join("\n"),
            branch,
          },
        );
        nodeId = nextNode(node.id, branch);
        break;
      }

      case "ai_reply": {
        const cfg = node.data.config;
        const fallback = truncateMessage(render(cfg.fallbackMessage), 1000);
        addStep(node, "Would call the configured AI provider (skipped in dry run)", {
          detail: fallback
            ? `Static fallback if the AI fails or is not configured:\n${fallback}`
            : "No static fallback configured — the run would fail if the AI provider errors.",
          branch: "preview",
        });
        nodeId = nextNode(node.id, null);
        break;
      }

      case "webhook": {
        const cfg = node.data.config;
        addStep(node, cfg.url ? `Would POST event to ${cfg.url}` : "No webhook URL configured — would be skipped", {
          detail: `Payload includes run info${cfg.includeLead ? ", collected lead fields" : ""} and the last 10 history steps. Not sent in dry run.`,
        });
        nodeId = nextNode(node.id, null);
        break;
      }

      case "end": {
        addStep(node, "Flow ended");
        return finish("completed");
      }

      default: {
        addStep(node, "Unsupported node type");
        return finish("failed", "Unsupported node type in flow.");
      }
    }
  }

  if (count >= MAX_STEPS) return finish("failed", "Flow exceeded 60 steps — check for an accidental loop.");
  return finish("completed");
}

/** Exposed for quick UI hints. */
export function describeInternalPayloads(): { slug: string; payload: string }[] {
  return [{ slug: "guide", payload: buildInternalUrlPayload("guide") }];
}
