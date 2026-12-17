import { clientIpFromHeaders } from "@/lib/rate-limit";

/**
 * Cloudflare Turnstile verification.
 * When TURNSTILE_SECRET_KEY is not configured (local dev, self-hosters who
 * prefer not to use it), verification is skipped and the call is allowed.
 */
export type TurnstileResult = { ok: boolean; skipped: boolean; error?: string };

export async function verifyTurnstile(
  token: string | undefined | null,
  remoteIp?: string | null,
): Promise<TurnstileResult> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret) return { ok: true, skipped: true };
  if (!token) return { ok: false, skipped: false, error: "Please complete the human verification." };

  try {
    const body = new URLSearchParams();
    body.set("secret", secret);
    body.set("response", token);
    if (remoteIp) body.set("remoteip", remoteIp);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    let response: Response;
    try {
      response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
        signal: controller.signal,
        cache: "no-store",
      });
    } finally {
      clearTimeout(timer);
    }
    if (!response.ok) return { ok: false, skipped: false, error: "Verification service unavailable. Try again." };
    const data = (await response.json()) as { success?: boolean; "error-codes"?: string[] };
    if (data.success) return { ok: true, skipped: false };
    return { ok: false, skipped: false, error: "Human verification failed. Please retry." };
  } catch {
    return { ok: false, skipped: false, error: "Could not verify the challenge. Check your connection." };
  }
}

export function isTurnstileEnabled(): boolean {
  return Boolean(process.env.TURNSTILE_SECRET_KEY?.trim());
}

export function turnstileIp(headers: Headers): string {
  return clientIpFromHeaders(headers);
}
