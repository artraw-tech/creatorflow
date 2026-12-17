import { DOWNLOAD_TOKEN_TTL_SECONDS, randomToken, signToken, verifyToken, type SignedToken } from "@/lib/crypto";

export type DownloadTokenPayload = SignedToken<{ o: string; j: string }>;

function secret(): string {
  const value = process.env.DOWNLOAD_SIGNING_SECRET?.trim();
  if (!value || value.length < 32) {
    throw new Error('DOWNLOAD_SIGNING_SECRET must be set to at least 32 characters. Run "npm run keys:generate".');
  }
  return value;
}

export function generateDownloadJti(): string {
  return randomToken(12);
}

/**
 * Signed, time-limited download token. `j` (jti) must match orders.download_token
 * so tokens can be rotated/revoked and download counts enforced server-side.
 */
export function createDownloadToken(
  orderId: string,
  jti: string,
  nowMs: number = Date.now(),
  ttlSeconds: number = DOWNLOAD_TOKEN_TTL_SECONDS,
): string {
  return signToken({ o: orderId, j: jti }, secret(), ttlSeconds, nowMs);
}

export function verifyDownloadToken(
  token: string | null | undefined,
  nowMs: number = Date.now(),
): DownloadTokenPayload | null {
  const payload = verifyToken<{ o: string; j: string }>(token, secret(), nowMs);
  if (!payload || typeof payload.o !== "string" || typeof payload.j !== "string") return null;
  return payload;
}

export function downloadTtlSeconds(): number {
  return DOWNLOAD_TOKEN_TTL_SECONDS;
}
