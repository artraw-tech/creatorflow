import { describe, expect, it } from "vitest";
import {
  buildCommentDmFlow,
  buildStoryLeadFlow,
  FLOW_TEMPLATES,
  PUBLIC_REPLY_VARIANTS,
} from "@/lib/automation/default-flow";
import {
  buildInternalUrlPayload,
  checkSafeRegexes,
  createEmptyFlow,
  META_LIMITS,
  parseFlow,
  validateFlow,
  type AutomationFlow,
  type FlowEdge,
  type FlowNode,
} from "@/lib/automation/types";
import { simulateFlow } from "@/lib/automation/simulator";
import { pickRandom, renderTemplate, truncateMessage } from "@/lib/automation/template";

describe("Flow templates", () => {
  it("every template builds a parseable flow with no validation errors", () => {
    expect(FLOW_TEMPLATES.length).toBeGreaterThanOrEqual(3);
    for (const template of FLOW_TEMPLATES) {
      const flow = template.build({ linkSlug: "guide", username: "aaravcreates" });
      const parsed = parseFlow(flow);
      expect(parsed.flow, `${template.id} should parse`).not.toBeNull();
      const errors = validateFlow(parsed.flow!).filter((issue) => issue.level === "error");
      expect(errors, `${template.id} should have no errors`).toEqual([]);
    }
  });

  it("comment-dm template has a public reply with 3–5 variants and URL button", () => {
    const flow = buildCommentDmFlow({ linkSlug: "guide", resourceName: "Reel Hook Vault" });
    const reply = flow.nodes.find((n) => n.type === "public_reply");
    expect(reply && reply.type === "public_reply" ? reply.data.config.replies.length : 0).toBeGreaterThanOrEqual(3);
    expect(PUBLIC_REPLY_VARIANTS.length).toBeGreaterThanOrEqual(3);
    const dm = flow.nodes.find((n) => n.type === "send_dm");
    expect(dm && dm.type === "send_dm" ? dm.data.config.buttons[0]?.linkSlug : null).toBe("guide");
  });
});

describe("validateFlow", () => {
  it("flags flows without a trigger, with a cycle, or with missing branches", () => {
    const noTrigger: AutomationFlow = {
      version: 1,
      nodes: [{ id: "end-1", type: "end", position: { x: 0, y: 0 }, data: { label: "End", config: {} } }],
      edges: [],
    };
    expect(validateFlow(noTrigger).some((i) => i.level === "error" && /Trigger/i.test(i.message))).toBe(true);

    const cycle: AutomationFlow = {
      version: 1,
      nodes: [
        { id: "trigger-1", type: "trigger", position: { x: 0, y: 0 }, data: { label: "Trigger", config: {} } },
        { id: "cond-1", type: "condition", position: { x: 200, y: 0 }, data: { label: "Filter", config: { keywords: ["free"], matchMode: "contains", field: "trigger_text" } } },
        { id: "cond-2", type: "condition", position: { x: 400, y: 0 }, data: { label: "Filter 2", config: { keywords: ["free"], matchMode: "contains", field: "trigger_text" } } },
      ],
      edges: [
        { id: "e1", source: "trigger-1", target: "cond-1" },
        { id: "e2", source: "cond-1", target: "cond-2", sourceHandle: "true" },
        { id: "e3", source: "cond-2", target: "cond-1", sourceHandle: "true" },
      ],
    };
    const issues = validateFlow(cycle);
    expect(issues.some((i) => i.level === "error" && /loop/i.test(i.message))).toBe(true);

    const missingTrue = buildCommentDmFlow();
    missingTrue.edges = missingTrue.edges.filter(
      (edge) => !(edge.source === "condition-1" && edge.sourceHandle === "true"),
    );
    expect(validateFlow(missingTrue).some((i) => i.level === "error" && /TRUE branch/.test(i.message))).toBe(true);

    const noKeywords: AutomationFlow = {
      version: 1,
      nodes: [
        { id: "trigger-1", type: "trigger", position: { x: 0, y: 0 }, data: { label: "Trigger", config: {} } },
        { id: "cond-1", type: "condition", position: { x: 240, y: 0 }, data: { label: "Filter", config: { keywords: [], matchMode: "contains", field: "trigger_text" } } },
        { id: "end-1", type: "end", position: { x: 480, y: 0 }, data: { label: "End", config: {} } },
      ],
      edges: [
        { id: "e1", source: "trigger-1", target: "cond-1" },
        { id: "e2", source: "cond-1", target: "end-1", sourceHandle: "true" },
        { id: "e3", source: "cond-1", target: "end-1", sourceHandle: "false" },
      ],
    };
    expect(validateFlow(noKeywords).some((i) => i.level === "error" && /keyword/i.test(i.message))).toBe(true);
  });

  it("enforces Meta limits on DM text, buttons, delay hours and regex safety", () => {
    const tooLongDm = "x".repeat(META_LIMITS.dmTextMax + 1);
    const flow: AutomationFlow = {
      version: 1,
      nodes: [
        { id: "trigger-1", type: "trigger", position: { x: 0, y: 0 }, data: { label: "Trigger", config: {} } },
        { id: "cond-1", type: "condition", position: { x: 200, y: 0 }, data: { label: "Filter", config: { keywords: ["(a+)+$"], matchMode: "regex", field: "trigger_text" } } },
        { id: "dm-1", type: "send_dm", position: { x: 400, y: 0 }, data: { label: "DM", config: { text: tooLongDm, buttons: [], imageUrl: "" } } },
        { id: "delay-1", type: "delay", position: { x: 600, y: 0 }, data: { label: "Wait", config: { amount: 600, unit: "hours" } } },
        { id: "end-1", type: "end", position: { x: 800, y: 0 }, data: { label: "End", config: {} } },
      ],
      edges: [
        { id: "e1", source: "trigger-1", target: "cond-1" },
        { id: "e2", source: "cond-1", target: "dm-1", sourceHandle: "true" },
        { id: "e3", source: "cond-1", target: "end-1", sourceHandle: "false" },
        { id: "e4", source: "dm-1", target: "delay-1" },
        { id: "e5", source: "delay-1", target: "end-1" },
      ],
    };
    const issues = validateFlow(flow);
    expect(issues.some((i) => /DM text exceeds/.test(i.message))).toBe(true);
    expect(issues.some((i) => /Delay exceeds/.test(i.message))).toBe(true);
    expect(issues.some((i) => /ReDoS|catastrophic/.test(i.message))).toBe(true);
  });

  it("warns about short public reply variants and unreachable nodes", () => {
    const flow = buildCommentDmFlow();
    const isolated: FlowNode = { id: "end-orphan", type: "end", position: { x: 0, y: 400 }, data: { label: "Orphan", config: {} } };
    flow.nodes.push(isolated);
    const reply = flow.nodes.find((n) => n.type === "public_reply");
    if (reply && reply.type === "public_reply") reply.data.config.replies = ["Sent!"];
    const issues = validateFlow(flow);
    expect(issues.some((i) => i.level === "warning" && /3–5 reply variations/.test(i.message))).toBe(true);
    expect(issues.some((i) => i.level === "warning" && /Orphan/.test(i.message) && /not reachable/.test(i.message))).toBe(true);
  });

  it("createEmptyFlow passes parsing with a warning about the unconnected trigger", () => {
    const parsed = parseFlow(createEmptyFlow());
    expect(parsed.flow).not.toBeNull();
    expect(parsed.issues.some((i) => i.level === "error")).toBe(false);
    expect(parsed.issues.some((i) => /not connected/i.test(i.message))).toBe(true);
  });

  it("checkSafeRegexes reports invalid, oversized and ReDoS patterns", () => {
    const { regexProblems } = checkSafeRegexes(["^ok$", "([bad", "a".repeat(201), "(a+)+$"]);
    expect(regexProblems.length).toBe(3);
  });

  it("buildInternalUrlPayload prefixes the internal marker", () => {
    expect(buildInternalUrlPayload("guide")).toBe("CF_URL:guide");
  });
});

describe("dry-run simulator", () => {
  it("walks the comment-dm flow on a keyword match and sends DM with link", () => {
    const flow = buildCommentDmFlow({ linkSlug: "guide", resourceName: "Reel Hook Vault" });
    const result = simulateFlow({ flow, triggerText: "I want the free GUIDE please", username: "priya" });
    expect(result.ok).toBe(true);
    expect(result.finalStatus).toBe("completed");
    const summaries = result.steps.map((s) => s.summary);
    expect(summaries.some((s) => /Matched "GUIDE"|Matched "guide"/.test(s))).toBe(true);
    expect(summaries).toContain("Flow ended");
    const dm = result.steps.find((s) => s.type === "send_dm");
    expect(dm?.detail).toContain("Reel Hook Vault");
    expect(dm?.quickReplies?.[0]?.payload).toContain("/go/guide");
  });

  it("follows the FALSE branch when no keyword matches", () => {
    const result = simulateFlow({ flow: buildCommentDmFlow(), triggerText: "love this reel" });
    expect(result.finalStatus).toBe("completed");
    expect(result.steps.some((s) => s.type === "send_dm")).toBe(false);
    const condition = result.steps.find((s) => s.type === "condition");
    expect(condition?.branch).toBe("false");
    expect(result.steps.filter((s) => s.type === "end")).toHaveLength(1);
  });

  it("waits for a reply when collect_lead has no scripted answer", () => {
    const result = simulateFlow({ flow: buildStoryLeadFlow(), triggerText: "GUIDE", username: "rohan" });
    expect(result.finalStatus).toBe("waiting_reply");
    expect(result.waitingFor?.nodeId).toBe("collect-lead-1");
  });

  it("captures a valid email, then follows the skip branch of the follow gate", () => {
    const flow = buildStoryLeadFlow({ linkSlug: "guide", username: "aaravcreates" });
    const result = simulateFlow({
      flow,
      triggerText: "GUIDE",
      username: "rohan",
      replies: [
        { nodeId: "collect-lead-1", text: "not-an-email" },
        { nodeId: "collect-lead-1", text: "rohan@example.com" },
        { nodeId: "follow-gate-1", text: "Skip for now" },
      ],
    });
    expect(result.finalStatus).toBe("completed");
    expect(result.collected.email).toBe("rohan@example.com");
    const gate = result.steps.find((s) => s.type === "follow_gate");
    expect(gate?.branch).toBe("skip");
    const dm = result.steps.find((s) => s.type === "send_dm");
    expect(dm?.detail).toContain("Thanks rohan!");
    expect(dm?.quickReplies?.[0]?.payload).toContain("/go/guide");
  });

  it("takes the INVALID branch after two invalid email attempts", () => {
    const result = simulateFlow({
      flow: buildStoryLeadFlow(),
      triggerText: "GUIDE",
      replies: [
        { nodeId: "collect-lead-1", text: "nope" },
        { nodeId: "collect-lead-1", text: "still nope" },
      ],
    });
    expect(result.finalStatus).toBe("completed");
    expect(result.collected.email).toBeUndefined();
    const collect = result.steps.find((s) => s.type === "collect_lead");
    expect(collect?.branch).toBe("invalid");
    expect(result.steps.some((s) => s.type === "follow_gate")).toBe(false);
  });

  it("rejects invalid flows safely", () => {
    const bad = { ...buildCommentDmFlow(), nodes: [] };
    const result = simulateFlow({ flow: bad as AutomationFlow, triggerText: "GUIDE" });
    expect(result.ok).toBe(false);
    expect(result.finalStatus).toBe("failed");
    expect(result.error).toBeTruthy();
  });
});

describe("template helpers", () => {
  it("renders variables, first_name and link shortcodes; unknown vars become empty", () => {
    const vars = { username: "aaravcreates", name: "Priya Sharma", trigger_text: "GUIDE" };
    expect(renderTemplate("Hi {{first_name}} (@{{username}}) → {{link:guide}}", vars)).toBe(
      "Hi Priya (@aaravcreates) → http://localhost:3000/go/guide",
    );
    expect(renderTemplate("Hello {{missing_var}}!", vars)).toBe("Hello !");
    expect(renderTemplate("Hi {{first_name}}", { username: "rohan" })).toBe("Hi rohan");
    expect(renderTemplate("", vars)).toBe("");
  });

  it("truncates messages with an ellipsis within the limit", () => {
    expect(truncateMessage("short", 20)).toBe("short");
    const cut = truncateMessage("a".repeat(100), 10);
    expect(cut.length).toBeLessThanOrEqual(10);
    expect(cut.endsWith("…")).toBe(true);
    // Does not split a surrogate pair (emoji).
    const emoji = truncateMessage("abcdefgh😀ijkl", 9);
    expect(emoji).toBe("abcdefgh…");
  });

  it("pickRandom is deterministic with a seeded rng and handles empty lists", () => {
    expect(pickRandom(["a", "b", "c"], () => 0)).toBe("a");
    expect(pickRandom(["a", "b", "c"], () => 0.99)).toBe("c");
    expect(pickRandom([], () => 0.5)).toBeNull();
  });
});
