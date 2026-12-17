import { getSettings } from "@/lib/data/settings";
import { cleanText } from "@/lib/safe";

/**
 * Optional AI reply adapter for the automation "AI Fallback / Reply" node.
 * Only free-tier OpenAI-compatible providers + Google Gemini are supported.
 * Every call is server-side, capped in tokens, and returns a safe fallback on
 * any failure so automations never stall on quota exhaustion.
 */

export type AiProviderId = "gemini" | "groq" | "openrouter" | "nvidia";

type ProviderSpec = {
  id: AiProviderId;
  settingKey: "gemini_api_key" | "groq_api_key" | "openrouter_api_key" | "nvidia_api_key";
  envKey: string;
  defaultModel: string;
  endpoint: (model: string) => string;
  openAiCompatible: boolean;
};

const PROVIDERS: Record<AiProviderId, ProviderSpec> = {
  gemini: {
    id: "gemini",
    settingKey: "gemini_api_key",
    envKey: "GEMINI_API_KEY",
    defaultModel: "gemini-2.0-flash",
    endpoint: (model) =>
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    openAiCompatible: false,
  },
  groq: {
    id: "groq",
    settingKey: "groq_api_key",
    envKey: "GROQ_API_KEY",
    defaultModel: "llama-3.3-70b-versatile",
    endpoint: () => "https://api.groq.com/openai/v1/chat/completions",
    openAiCompatible: true,
  },
  openrouter: {
    id: "openrouter",
    settingKey: "openrouter_api_key",
    envKey: "OPENROUTER_API_KEY",
    defaultModel: "meta-llama/llama-3.3-70b-instruct:free",
    endpoint: () => "https://openrouter.ai/api/v1/chat/completions",
    openAiCompatible: true,
  },
  nvidia: {
    id: "nvidia",
    settingKey: "nvidia_api_key",
    envKey: "NVIDIA_API_KEY",
    defaultModel: "meta/llama-3.3-70b-instruct",
    endpoint: () => "https://integrate.api.nvidia.com/v1/chat/completions",
    openAiCompatible: true,
  },
};

const GEMINI_KEY_SETTING: Record<AiProviderId, "gemini_api_key" | "groq_api_key" | "openrouter_api_key" | "nvidia_api_key"> = {
  gemini: "gemini_api_key",
  groq: "groq_api_key",
  openrouter: "openrouter_api_key",
  nvidia: "nvidia_api_key",
};

export type AiConfigStatus = {
  provider: AiProviderId | "none";
  model: string;
  configured: boolean;
  maxTokens: number;
};

function maxTokens(): number {
  const value = Number(process.env.AI_MAX_TOKENS);
  if (!Number.isFinite(value)) return 220;
  return Math.max(40, Math.min(600, Math.floor(value)));
}

function isProvider(value: string): value is AiProviderId {
  return value === "gemini" || value === "groq" || value === "openrouter" || value === "nvidia";
}

export async function getAiConfig(profileId: string): Promise<AiConfigStatus> {
  const settings = await getSettings(profileId);
  const provider = settings.ai_provider.trim().toLowerCase();
  if (!isProvider(provider)) return { provider: "none", model: "", configured: false, maxTokens: maxTokens() };
  const spec = PROVIDERS[provider];
  const model = settings.ai_model.trim() || spec.defaultModel;
  const key = settings[GEMINI_KEY_SETTING[provider]] || process.env[spec.envKey] || "";
  return { provider, model, configured: Boolean(key), maxTokens: maxTokens() };
}

export type AiReplyResult =
  | { ok: true; text: string; provider: AiProviderId; model: string }
  | { ok: false; reason: "not_configured" | "provider_error" | "empty_response"; error?: string };

const CLEAN_SYSTEM_SUFFIX =
  "You are replying inside an Instagram direct message. Keep the reply under 600 characters, plain text only, no markdown, no links except those provided in the context. Never invent prices, links or promises. If unsure, ask one short clarifying question.";

export async function generateAiReply(input: {
  profileId: string;
  systemPrompt: string;
  userMessage: string;
  context?: string;
  timeoutMs?: number;
}): Promise<AiReplyResult> {
  const config = await getAiConfig(input.profileId);
  if (config.provider === "none" || !config.configured) {
    return { ok: false, reason: "not_configured" };
  }
  const provider = config.provider;
  const spec = PROVIDERS[provider];
  const settings = await getSettings(input.profileId);
  const apiKey = settings[GEMINI_KEY_SETTING[provider]] || process.env[spec.envKey] || "";
  const model = config.model;

  const system = [input.systemPrompt.trim(), CLEAN_SYSTEM_SUFFIX].filter(Boolean).join("\n\n");
  const userContent = input.context
    ? `Context:\n${input.context.slice(0, 1500)}\n\nUser message:\n${input.userMessage.slice(0, 1000)}`
    : input.userMessage.slice(0, 1000);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), input.timeoutMs ?? 12_000);
  try {
    let response: Response;
    if (spec.openAiCompatible) {
      response = await fetch(spec.endpoint(model), {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          ...(provider === "openrouter" ? { "X-Title": "CreatorFlow IG Automation" } : {}),
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: "system", content: system },
            { role: "user", content: userContent },
          ],
          max_tokens: config.maxTokens,
          temperature: 0.6,
        }),
        signal: controller.signal,
        cache: "no-store",
      });
    } else {
      response = await fetch(`${spec.endpoint(model)}?key=${encodeURIComponent(apiKey)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts: [{ text: userContent }] }],
          generationConfig: {
            maxOutputTokens: config.maxTokens,
            temperature: 0.6,
          },
        }),
        signal: controller.signal,
        cache: "no-store",
      });
    }

    if (!response.ok) {
      const body = await response.text().catch(() => "");
      console.error(`[ai] ${provider} returned ${response.status}: ${body.slice(0, 240)}`);
      return { ok: false, reason: "provider_error", error: `Provider returned HTTP ${response.status}.` };
    }

    const data = (await response.json()) as unknown;
    let text = "";
    if (spec.openAiCompatible) {
      const parsed = data as { choices?: { message?: { content?: string } }[] };
      text = parsed.choices?.[0]?.message?.content ?? "";
    } else {
      const parsed = data as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
      text = (parsed.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("");
    }
    const cleaned = cleanText(
      text
        .replace(/```[\s\S]*?```/g, " ")
        .replace(/[*_#`>]/g, "")
        .replace(/\s+/g, " "),
      900,
    );
    if (!cleaned) return { ok: false, reason: "empty_response" };
    return { ok: true, text: cleaned, provider, model };
  } catch (error) {
    const message = error instanceof Error && error.name === "AbortError" ? "AI request timed out." : "AI request failed.";
    console.error(`[ai] ${provider} error:`, error instanceof Error ? error.message : error);
    return { ok: false, reason: "provider_error", error: message };
  } finally {
    clearTimeout(timer);
  }
}
