/** URL + HTML safety helpers used on the public site and in emails. */

export function safeHttpUrl(input: string | null | undefined, allowMailto = true): string | null {
  if (!input) return null;
  const value = input.trim();
  if (!value) return null;
  if (value.startsWith("/") && !value.startsWith("//")) return value;
  if (value.startsWith("#")) return value;
  try {
    const parsed = new URL(value);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") return parsed.toString();
    if (allowMailto && parsed.protocol === "mailto:") return parsed.toString();
    if (parsed.protocol === "tel:") return parsed.toString();
    return null;
  } catch {
    return null;
  }
}

export function safeImageUrl(input: string | null | undefined): string | null {
  const url = safeHttpUrl(input, false);
  if (!url) return null;
  if (url.startsWith("data:")) return null;
  return url;
}

/** Absolute http(s) URL, ensuring protocol for admin-entered targets. */
export function normalizeHttpUrl(input: string): string | null {
  const value = input.trim();
  if (!value) return null;
  try {
    const withProto = /^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`;
    const parsed = new URL(withProto);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function safeEmbedUrl(input: string | null | undefined): string | null {
  if (!input) return null;
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  const host = url.hostname.replace(/^www\./, "").toLowerCase();
  if (host === "youtu.be") {
    const id = url.pathname.split("/").filter(Boolean)[0];
    return id ? `https://www.youtube.com/embed/${encodeURIComponent(id)}` : null;
  }
  if (host === "youtube.com" || host === "m.youtube.com" || host === "music.youtube.com") {
    const id = url.searchParams.get("v") ?? url.pathname.split("/").filter(Boolean).pop();
    return id && /^[a-zA-Z0-9_-]{6,20}$/.test(id) ? `https://www.youtube.com/embed/${encodeURIComponent(id)}` : null;
  }
  if (host === "vimeo.com") {
    const id = url.pathname.split("/").filter(Boolean)[0];
    return id && /^\d+$/.test(id) ? `https://player.vimeo.com/video/${encodeURIComponent(id)}` : null;
  }
  if (host === "player.vimeo.com" || host === "www.youtube.com") return url.toString();
  return null;
}

export function escapeHtml(input: string): string {
  return input
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/** Removes control characters and trims to a max length. */
export function cleanText(input: unknown, maxLength = 1000): string {
  if (typeof input !== "string") return "";
  return input
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim()
    .slice(0, maxLength);
}

const PRIVATE_HOST_REGEX =
  /^(localhost|127\.|0\.0\.0\.0|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|\[?::1\]?|\[?fc|\[?fd|\[?fe80)/i;

/**
 * Webhook targets are SSRF-sensitive. Block private ranges and non-http(s)
 * unless ALLOW_PRIVATE_WEBHOOKS=true (needed for local n8n).
 */
export function isAllowedWebhookUrl(input: string): { ok: boolean; reason?: string } {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    return { ok: false, reason: "Invalid URL." };
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return { ok: false, reason: "Only http(s) webhook URLs are allowed." };
  }
  const allowPrivate = process.env.ALLOW_PRIVATE_WEBHOOKS === "true";
  if (!allowPrivate) {
    if (url.protocol !== "https:") return { ok: false, reason: "Webhook URL must use HTTPS." };
    const host = url.hostname.toLowerCase();
    if (
      PRIVATE_HOST_REGEX.test(host) ||
      host.endsWith(".local") ||
      host.endsWith(".internal") ||
      !host.includes(".")
    ) {
      return {
        ok: false,
        reason: "Private/internal hosts are blocked. Set ALLOW_PRIVATE_WEBHOOKS=true for a local n8n instance.",
      };
    }
  }
  return { ok: true };
}

/** Escapes markdown control characters for plain text templates if needed. */
export function stripHtml(input: string): string {
  return input.replace(/<[^>]*>/g, "");
}
