import safeRegex from "safe-regex2";
import type { MatchMode } from "@/lib/automation/types";
import { META_LIMITS } from "@/lib/automation/types";

const MAX_INPUT_LENGTH = 2000;

/** Case-insensitive, whitespace-collapsed normalization used for keyword matching. */
export function normalizeText(input: string): string {
  return input
    .normalize("NFKC")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export type RegexCompileResult =
  | { ok: true; regex: RegExp }
  | { ok: false; reason: string };

/**
 * Compiles a user-supplied regex after validating length and checking for
 * catastrophic backtracking with safe-regex2. ReDoS patterns are rejected.
 */
export function compileSafeRegex(pattern: string): RegexCompileResult {
  const trimmed = pattern.trim();
  if (!trimmed) return { ok: false, reason: "Empty regex pattern." };
  if (trimmed.length > META_LIMITS.maxRegexLength) {
    return { ok: false, reason: `Regex exceeds ${META_LIMITS.maxRegexLength} characters.` };
  }
  try {
    new RegExp(trimmed, "i");
  } catch {
    return { ok: false, reason: "Invalid regular expression." };
  }
  if (!safeRegex(trimmed, { limit: 25 })) {
    return { ok: false, reason: "Regex rejected: it may cause catastrophic backtracking (ReDoS)." };
  }
  return { ok: true, regex: new RegExp(trimmed, "i") };
}

/** Matches a single keyword according to the mode. */
export function matchesKeyword(text: string, keyword: string, mode: MatchMode): boolean {
  if (mode === "any") return true;
  const keywordTrimmed = keyword.trim();
  if (!keywordTrimmed) return false;
  const bounded = text.slice(0, MAX_INPUT_LENGTH);

  if (mode === "regex") {
    const compiled = compileSafeRegex(keywordTrimmed);
    if (!compiled.ok) return false;
    try {
      return compiled.regex.test(bounded);
    } catch {
      return false;
    }
  }

  const normalizedText = normalizeText(bounded);
  const normalizedKeyword = normalizeText(keywordTrimmed);
  if (!normalizedKeyword) return false;
  switch (mode) {
    case "contains":
      return normalizedText.includes(normalizedKeyword);
    case "exact":
      return normalizedText === normalizedKeyword;
    case "starts_with":
      return normalizedText.startsWith(normalizedKeyword);
    default:
      return false;
  }
}

export type TriggerMatchResult = {
  matched: boolean;
  matchedKeyword?: string;
  reason?: string;
  skippedRegex?: string[];
};

/** Evaluates a list of keywords in the given mode (OR semantics, except "any"). */
export function matchTriggerText(input: {
  text: string;
  keywords: string[];
  mode: MatchMode;
}): TriggerMatchResult {
  const text = input.text ?? "";
  if (input.mode === "any") return { matched: true };
  const keywords = input.keywords.map((k) => k.trim()).filter(Boolean);
  if (keywords.length === 0) return { matched: false, reason: "No keywords configured." };

  const skippedRegex: string[] = [];
  for (const keyword of keywords) {
    if (input.mode === "regex") {
      const compiled = compileSafeRegex(keyword);
      if (!compiled.ok) {
        skippedRegex.push(`${keyword}: ${compiled.reason}`);
        continue;
      }
      try {
        if (compiled.regex.test(text.slice(0, MAX_INPUT_LENGTH))) {
          return { matched: true, matchedKeyword: keyword, skippedRegex };
        }
      } catch {
        skippedRegex.push(`${keyword}: runtime error`);
      }
      continue;
    }
    if (matchesKeyword(text, keyword, input.mode)) {
      return { matched: true, matchedKeyword: keyword, skippedRegex };
    }
  }
  return {
    matched: false,
    reason: skippedRegex.length ? "No valid keyword matched." : "No keyword matched.",
    skippedRegex,
  };
}

/**
 * Cooldown guard per (automation_id, ig_user_id). Returns the remaining ms,
 * or 0 when a new trigger is allowed.
 */
export function cooldownRemainingMs(
  lastTriggerAt: Date | string | number | null | undefined,
  cooldownMinutes: number,
  nowMs: number = Date.now(),
): number {
  if (!lastTriggerAt) return 0;
  if (!Number.isFinite(cooldownMinutes) || cooldownMinutes <= 0) return 0;
  const last = lastTriggerAt instanceof Date ? lastTriggerAt.getTime() : new Date(lastTriggerAt).getTime();
  if (!Number.isFinite(last)) return 0;
  const windowMs = Math.min(cooldownMinutes, 60 * 24 * 7) * 60_000;
  const remaining = last + windowMs - nowMs;
  return remaining > 0 ? remaining : 0;
}

export function isInCooldown(
  lastTriggerAt: Date | string | number | null | undefined,
  cooldownMinutes: number,
  nowMs: number = Date.now(),
): boolean {
  return cooldownRemainingMs(lastTriggerAt, cooldownMinutes, nowMs) > 0;
}

/** True when the webhook echo comes from the business account itself. */
export function isSelfEcho(input: {
  fromId?: string | null;
  senderId?: string | null;
  accountIgUserId: string;
  isEcho?: boolean;
}): boolean {
  if (input.isEcho) return true;
  const actor = input.fromId ?? input.senderId ?? null;
  return Boolean(actor && actor === input.accountIgUserId);
}
