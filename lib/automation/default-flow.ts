import type { AutomationFlow, FlowEdge, FlowNode, MatchMode, PostScope, TriggerType } from "@/lib/automation/types";

/** Ready-made flows used by the seed script and the "Start from a template" gallery. */

const edge = (source: string, target: string, sourceHandle: string | null = null, targetHandle: string | null = null): FlowEdge => ({
  id: `e-${source}-${sourceHandle ?? "out"}-${target}`,
  source,
  target,
  ...(sourceHandle ? { sourceHandle } : {}),
  ...(targetHandle ? { targetHandle } : {}),
});

export const PUBLIC_REPLY_VARIANTS = [
  "Just sent it to your DMs! 📩 Check your message requests.",
  "Done! Sent the link to your inbox 📩 (check message requests just in case).",
  "Check your DMs — it's on the way! ✨",
  "Sent you a message with the link! Let me know if you don't see it 🙌",
];

export type SampleFlowOptions = {
  /** Short-link slug for the main CTA button. */
  linkSlug?: string;
  /** Bio username used inside prompt copy. */
  username?: string;
  /** Product/resource name shown in messages. */
  resourceName?: string;
  triggerType?: TriggerType;
};

/** Comment keyword → public reply → DM with link → end. */
export function buildCommentDmFlow(options: SampleFlowOptions = {}): AutomationFlow {
  const linkSlug = options.linkSlug || "guide";
  const resource = options.resourceName || "free guide";
  const triggerType = options.triggerType || "comment";
  const nodes: FlowNode[] = [
    {
      id: "trigger-1",
      type: "trigger",
      position: { x: 40, y: 180 },
      data: { label: "Comment Trigger", config: { triggerType } },
    },
    {
      id: "condition-1",
      type: "condition",
      position: { x: 300, y: 180 },
      data: {
        label: "Keyword Filter",
        config: { keywords: ["LINK", "GUIDE", "FREE"], matchMode: "contains", field: "trigger_text" },
      },
    },
    {
      id: "public-reply-1",
      type: "public_reply",
      position: { x: 580, y: 90 },
      data: {
        label: "Public Reply",
        config: { replies: PUBLIC_REPLY_VARIANTS.slice(0, 4) },
      },
    },
    {
      id: "send-dm-1",
      type: "send_dm",
      position: { x: 860, y: 90 },
      data: {
        label: "Send Guide DM",
        config: {
          text: `Hey {{first_name}} 👋\n\nHere's the ${resource} I promised — tap the button below to open it.\n\nEnjoy!`,
          buttons: [
            { type: "url", title: "Open the guide", payload: "", linkSlug },
            { type: "postback", title: "Ask a question", payload: "QUESTION" },
          ],
          imageUrl: "",
        },
      },
    },
    {
      id: "end-1",
      type: "end",
      position: { x: 1140, y: 90 },
      data: { label: "End", config: {} },
    },
    {
      id: "end-2",
      type: "end",
      position: { x: 580, y: 300 },
      data: { label: "End (no match)", config: {} },
    },
  ];
  const edges: FlowEdge[] = [
    edge("trigger-1", "condition-1"),
    edge("condition-1", "public-reply-1", "true"),
    edge("condition-1", "end-2", "false"),
    edge("public-reply-1", "send-dm-1"),
    edge("send-dm-1", "end-1"),
  ];
  return { version: 1, nodes, edges };
}

/** Story reply / DM keyword → capture email → follow gate → deliver guide. */
export function buildStoryLeadFlow(options: SampleFlowOptions = {}): AutomationFlow {
  const linkSlug = options.linkSlug || "guide";
  const username = options.username || "yourhandle";
  const resource = options.resourceName || "free guide";
  const nodes: FlowNode[] = [
    {
      id: "trigger-1",
      type: "trigger",
      position: { x: 40, y: 180 },
      data: { label: "Story Reply Trigger", config: { triggerType: "story_reply" } },
    },
    {
      id: "collect-lead-1",
      type: "collect_lead",
      position: { x: 300, y: 180 },
      data: {
        label: "Collect Email",
        config: {
          field: "email",
          prompt: `Love that you're interested! 💌 Where should I send the ${resource}? Reply with your best email.`,
          invalidPrompt: "Hmm, that doesn't look like an email 🤔 Try again like this: name@example.com",
          tags: ["story-lead", "guide"],
        },
      },
    },
    {
      id: "follow-gate-1",
      type: "follow_gate",
      position: { x: 620, y: 180 },
      data: {
        label: "Follow Gate",
        config: {
          message: `You're on the list! ✅\n\nOne quick thing — are you following @${username}? Tap the button so I can keep sending you free resources like this.`,
          followedLabel: "I followed ✅",
          skipLabel: "Skip for now",
          checkApi: false,
        },
      },
    },
    {
      id: "send-dm-1",
      type: "send_dm",
      position: { x: 940, y: 180 },
      data: {
        label: "Deliver Guide",
        config: {
          text: `Thanks {{first_name}}! 🎉\n\nHere's your ${resource}. Tap below to grab it.`,
          buttons: [{ type: "url", title: "Get my guide", payload: "", linkSlug }],
          imageUrl: "",
        },
      },
    },
    {
      id: "end-1",
      type: "end",
      position: { x: 1220, y: 180 },
      data: { label: "End", config: {} },
    },
  ];
  const edges: FlowEdge[] = [
    edge("trigger-1", "collect-lead-1"),
    edge("collect-lead-1", "follow-gate-1", "valid"),
    edge("collect-lead-1", "end-1", "invalid"),
    edge("follow-gate-1", "send-dm-1", "followed"),
    edge("follow-gate-1", "send-dm-1", "skip"),
    edge("send-dm-1", "end-1"),
  ];
  return { version: 1, nodes, edges };
}

/** DM keyword → AI answer with a safe static fallback. */
export function buildAiReplyFlow(): AutomationFlow {
  const nodes: FlowNode[] = [
    {
      id: "trigger-1",
      type: "trigger",
      position: { x: 40, y: 160 },
      data: { label: "DM Trigger", config: { triggerType: "dm" } },
    },
    {
      id: "ai-1",
      type: "ai_reply",
      position: { x: 320, y: 160 },
      data: {
        label: "AI Reply",
        config: {
          systemPrompt:
            "You are the friendly assistant of a creator. Answer questions about their free resources and services using only the context provided. Keep answers under 3 sentences and always invite them to ask for pricing.",
          fallbackMessage:
            "Thanks for your message! I'm having trouble answering right now — reply with PRICING and I'll send the details as soon as I'm back.",
          includeRecentLead: true,
        },
      },
    },
    {
      id: "end-1",
      type: "end",
      position: { x: 620, y: 160 },
      data: { label: "End", config: {} },
    },
  ];
  return { version: 1, nodes, edges: [edge("trigger-1", "ai-1"), edge("ai-1", "end-1")] };
}

export type FlowTemplate = {
  id: "comment-dm" | "story-lead" | "ai-support";
  name: string;
  description: string;
  triggerType: TriggerType;
  keywords: string[];
  matchMode: MatchMode;
  postScope: PostScope;
  build: (options?: SampleFlowOptions) => AutomationFlow;
};

export const FLOW_TEMPLATES: FlowTemplate[] = [
  {
    id: "comment-dm",
    name: "Comment → Public Reply → DM",
    description: "Comment on a post triggers a public reply and a private DM with your link. The classic ManyChat growth loop.",
    triggerType: "comment",
    keywords: ["LINK", "GUIDE", "FREE"],
    matchMode: "contains",
    postScope: "any",
    build: buildCommentDmFlow,
  },
  {
    id: "story-lead",
    name: "Story Reply → Email → Follow Gate",
    description: "Collect an email inside DMs, ask for a follow (soft gate), then deliver the resource link.",
    triggerType: "story_reply",
    keywords: ["GUIDE", "LINK", "FREE"],
    matchMode: "contains",
    postScope: "any",
    build: buildStoryLeadFlow,
  },
  {
    id: "ai-support",
    name: "DM → AI Reply with fallback",
    description: "Answer common DMs automatically with an optional free-tier AI provider and a static fallback.",
    triggerType: "dm",
    keywords: [],
    matchMode: "any",
    postScope: "any",
    build: buildAiReplyFlow,
  },
];
