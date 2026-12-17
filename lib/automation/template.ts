import { siteConfig } from "@/lib/config";

/**
 * Renders `{{var}}` placeholders in automation messages.
 * Supported built-ins:
 *   {{username}}, {{first_name}}, {{trigger_text}}, {{email}}, {{phone}}
 *   {{link:slug}} -> absolute /go/<slug> tracked short link
 * Unknown placeholders are replaced with an empty string (never leaked raw).
 */
export function renderTemplate(template: string, vars: Record<string, string | undefined>): string {
  if (!template) return "";
  return template.replace(/\{\{\s*([a-zA-Z0-9_:-]+)\s*\}\}/g, (_match, rawKey: string) => {
    const key = rawKey.trim();
    if (key.startsWith("link:")) {
      const slug = key.slice(5).trim().replace(/[^a-zA-Z0-9_-]/g, "");
      if (!slug) return "";
      return `${siteConfig.url}/go/${slug}`;
    }
    if (key === "first_name") {
      const name = vars.name || vars.username || "";
      return (name.split(/\s+/)[0] ?? "").slice(0, 60);
    }
    const value = vars[key];
    return typeof value === "string" ? value.slice(0, 300) : "";
  });
}

/** Truncates to a maximum length without cutting a surrogate pair. */
export function truncateMessage(text: string, max: number): string {
  if (text.length <= max) return text;
  if (max <= 0) return "";
  let cut = text.slice(0, Math.max(0, max - 1));
  if (/[\uD800-\uDBFF]$/.test(cut)) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}

/** Picks one value at random; optional rng lets tests be deterministic. */
export function pickRandom<T>(items: T[], rng: () => number = Math.random): T | null {
  if (items.length === 0) return null;
  const index = Math.min(items.length - 1, Math.max(0, Math.floor(rng() * items.length)));
  return items[index] ?? null;
}
