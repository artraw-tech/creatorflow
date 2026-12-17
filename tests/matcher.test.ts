import { describe, expect, it } from "vitest";
import {
  cooldownRemainingMs,
  compileSafeRegex,
  isInCooldown,
  isSelfEcho,
  matchTriggerText,
  matchesKeyword,
  normalizeText,
} from "@/lib/automation/matcher";
import type { MatchMode } from "@/lib/automation/types";

describe("normalizeText", () => {
  it("lowercases, collapses whitespace and trims", () => {
    expect(normalizeText("   Hello   WORLD\t\nagain  ")).toBe("hello world again");
  });

  it("normalizes compatibility characters (NFKC)", () => {
    expect(normalizeText("ＦＲＥＥ")).toBe("free");
  });
});

describe("keyword matcher modes", () => {
  it("contains is case-insensitive and whitespace-tolerant", () => {
    expect(matchesKeyword("Can I get the   FREE guide?", "free guide", "contains")).toBe(true);
    expect(matchesKeyword("LINK", "link", "contains")).toBe(true);
    expect(matchesKeyword("No match here", "link", "contains")).toBe(false);
  });

  it("exact requires the whole normalized text to equal the keyword", () => {
    expect(matchesKeyword("  FREE  ", "free", "exact")).toBe(true);
    expect(matchesKeyword("free guide", "free", "exact")).toBe(false);
  });

  it("starts_with matches only at the beginning", () => {
    expect(matchesKeyword("GUIDE please", "guide", "starts_with")).toBe(true);
    expect(matchesKeyword("please GUIDE", "guide", "starts_with")).toBe(false);
  });

  it("regex compiles case-insensitively and matches anywhere", () => {
    expect(matchesKeyword("Send me the Guide!", "guide|link", "regex")).toBe(true);
    expect(matchesKeyword("nothing here", "^guide$", "regex")).toBe(false);
    expect(matchesKeyword("guiiiiide", "g(u+)i+d+e", "regex")).toBe(true);
  });

  it("any mode always matches, including empty text", () => {
    expect(matchesKeyword("", "", "any")).toBe(true);
    expect(matchesKeyword("anything at all", "", "any")).toBe(true);
  });

  it("never matches on an empty keyword for non-any modes", () => {
    const modes: MatchMode[] = ["contains", "exact", "starts_with", "regex"];
    for (const mode of modes) {
      expect(matchesKeyword("some text", "   ", mode)).toBe(false);
    }
  });
});

describe("compileSafeRegex", () => {
  it("rejects invalid regex syntax", () => {
    const result = compileSafeRegex("([a-z]");
    expect(result.ok).toBe(false);
  });

  it("rejects regexes exceeding the max length", () => {
    const result = compileSafeRegex("a".repeat(250));
    expect(result.ok).toBe(false);
  });

  it("rejects catastrophic backtracking patterns (ReDoS)", () => {
    const result = compileSafeRegex("(a+)+$");
    expect(result.ok).toBe(false);
  });

  it("accepts ordinary safe patterns", () => {
    const result = compileSafeRegex("^(guide|link)\\s*$");
    expect(result.ok).toBe(true);
  });
});

describe("matchTriggerText", () => {
  it("returns the matched keyword using OR semantics", () => {
    const result = matchTriggerText({ text: "Send the guide please", keywords: ["LINK", "guide", "free"], mode: "contains" });
    expect(result.matched).toBe(true);
    expect(result.matchedKeyword).toBe("guide");
  });

  it("skips invalid regex keywords but still matches valid ones", () => {
    const result = matchTriggerText({ text: "I want the free guide", keywords: ["([bad", "free"], mode: "regex" });
    expect(result.matched).toBe(true);
    expect(result.matchedKeyword).toBe("free");
    expect(result.skippedRegex?.length).toBe(1);
  });

  it("reports no match when keywords are empty or none match", () => {
    expect(matchTriggerText({ text: "hello", keywords: [], mode: "contains" }).matched).toBe(false);
    expect(matchTriggerText({ text: "hello", keywords: ["bye"], mode: "contains" }).matched).toBe(false);
  });

  it("mode any matches even without keywords", () => {
    expect(matchTriggerText({ text: "hello", keywords: [], mode: "any" }).matched).toBe(true);
  });
});

describe("per-user cooldown", () => {
  const now = Date.UTC(2026, 0, 5, 12, 0, 0);

  it("blocks a repeat trigger inside the cooldown window", () => {
    const last = new Date(now - 4 * 60_000);
    expect(cooldownRemainingMs(last, 10, now)).toBe(6 * 60_000);
    expect(isInCooldown(last, 10, now)).toBe(true);
  });

  it("allows triggers once the cooldown has elapsed", () => {
    const last = new Date(now - 10 * 60_000);
    expect(cooldownRemainingMs(last, 10, now)).toBe(0);
    expect(isInCooldown(last, 10, now)).toBe(false);
  });

  it("treats zero/negative cooldown as disabled and missing timestamps as allowed", () => {
    expect(isInCooldown(new Date(now - 1000), 0, now)).toBe(false);
    expect(isInCooldown(new Date(now - 1000), -5, now)).toBe(false);
    expect(cooldownRemainingMs(null, 30, now)).toBe(0);
    expect(cooldownRemainingMs(undefined, 30, now)).toBe(0);
  });

  it("accepts ISO strings as well as Date instances", () => {
    const iso = new Date(now - 2 * 60_000).toISOString();
    expect(cooldownRemainingMs(iso, 5, now)).toBe(3 * 60_000);
  });
});

describe("isSelfEcho", () => {
  it("ignores events authored by the connected account itself", () => {
    expect(isSelfEcho({ fromId: "178414", accountIgUserId: "178414" })).toBe(true);
    expect(isSelfEcho({ senderId: "178414", accountIgUserId: "178414" })).toBe(true);
    expect(isSelfEcho({ fromId: "999", accountIgUserId: "178414", isEcho: true })).toBe(true);
  });

  it("accepts events from other users", () => {
    expect(isSelfEcho({ fromId: "999", accountIgUserId: "178414" })).toBe(false);
    expect(isSelfEcho({ accountIgUserId: "178414" })).toBe(false);
  });
});
