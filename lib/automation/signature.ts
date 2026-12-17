import { verifyHmacSha256Hex, safeEqual } from "@/lib/crypto";

/**
 * Verifies Meta's `X-Hub-Signature-256` header against the raw request body.
 * The raw bytes must be read with req.text()/arrayBuffer BEFORE any JSON.parse.
 */
export function verifyMetaWebhookSignature(
  rawBody: string | Buffer,
  signatureHeader: string | null | undefined,
  appSecret: string | undefined = process.env.META_APP_SECRET,
): boolean {
  const secret = appSecret?.trim();
  if (!secret) return false;
  return verifyHmacSha256Hex(rawBody, signatureHeader, secret);
}

/** Meta webhook GET verification challenge. */
export function verifyMetaSubscription(
  params: { mode: string | null; token: string | null; challenge: string | null },
  expectedToken: string | undefined = process.env.META_WEBHOOK_VERIFY_TOKEN,
): { ok: boolean; challenge?: string; reason?: string } {
  const expected = expectedToken?.trim();
  if (!expected) return { ok: false, reason: "META_WEBHOOK_VERIFY_TOKEN is not configured." };
  if (params.mode !== "subscribe") return { ok: false, reason: "Unsupported hub.mode." };
  if (!params.token || !safeEqual(params.token, expected)) return { ok: false, reason: "Verify token mismatch." };
  if (!params.challenge) return { ok: false, reason: "Missing hub.challenge." };
  return { ok: true, challenge: params.challenge };
}

/** Generic HMAC header verification for n8n / payment adapters. */
export function verifySignedHeader(
  rawBody: string | Buffer,
  header: string | null | undefined,
  secret: string | undefined,
  prefix = "sha256=",
): boolean {
  if (!secret) return false;
  const value = header?.startsWith(prefix) ? header.slice(prefix.length) : header;
  return verifyHmacSha256Hex(rawBody, value, secret);
}
