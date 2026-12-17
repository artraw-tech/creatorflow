import { hmacSha256 } from "@/lib/crypto";
import { db } from "@/lib/db";
import { automationLogs } from "@/lib/db/schema";
import { getCheckoutConfig } from "@/lib/data/settings";
import { newId } from "@/lib/crypto";
import { isAllowedWebhookUrl } from "@/lib/safe";

export type N8nEventResult = { ok: boolean; skipped?: boolean; error?: string };

/**
 * Sends an event to a self-hosted n8n (or any) webhook with an HMAC-SHA256
 * signature header `X-CreatorFlow-Signature: sha256=<hex>`. The signature is
 * computed over the exact raw JSON body. Every attempt is logged to
 * automation_logs so it shows up in the admin inbox.
 */
export async function sendN8nEvent(
  profileId: string,
  event: string,
  data: Record<string, unknown>,
  options?: { url?: string; timeoutMs?: number },
): Promise<N8nEventResult> {
  const config = await getCheckoutConfig(profileId);
  const url = (options?.url || config.n8nWebhookUrl || "").trim();
  if (!url) return { ok: false, skipped: true, error: "No n8n webhook URL configured." };

  const allowed = isAllowedWebhookUrl(url);
  if (!allowed.ok) {
    await logN8n(profileId, null, null, { event, url, skipped: true, reason: allowed.reason ?? null }, null, allowed.reason ?? null);
    return { ok: false, error: allowed.reason };
  }

  const body = JSON.stringify({
    event,
    timestamp: new Date().toISOString(),
    data,
  });
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "User-Agent": "CreatorFlow-Webhook/1.0",
    "X-CreatorFlow-Event": event,
  };
  if (config.n8nSharedSecret) {
    headers["X-CreatorFlow-Signature"] = `sha256=${hmacSha256(body, config.n8nSharedSecret)}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options?.timeoutMs ?? 8000);
  try {
    const response = await fetch(url, { method: "POST", headers, body, signal: controller.signal, cache: "no-store" });
    const ok = response.ok;
    const error = ok ? null : `Webhook returned HTTP ${response.status}`;
    await logN8n(profileId, null, null, { event, url, status: response.status }, response.status, error);
    return ok ? { ok: true } : { ok: false, error: error ?? undefined };
  } catch (error) {
    const message = error instanceof Error && error.name === "AbortError" ? "Webhook request timed out." : "Webhook request failed.";
    await logN8n(profileId, null, null, { event, url, error: message }, null, message);
    return { ok: false, error: message };
  } finally {
    clearTimeout(timer);
  }
}

export async function logN8n(
  profileId: string,
  runId: string | null,
  automationId: string | null,
  requestSummary: Record<string, unknown>,
  responseStatus: number | null,
  errorMessage: string | null,
): Promise<void> {
  try {
    // automationId may reference a non-existent automation when profileId is passed directly;
    // keep the column null in that case to avoid FK violations.
    const safeAutomationId = automationId && profileId ? automationId : null;
    await db.insert(automationLogs).values({
      id: newId("log"),
      runId,
      automationId: safeAutomationId,
      igUserId: null,
      actionType: responseStatus !== null && responseStatus >= 400 ? "error" : "n8n_webhook",
      requestSummaryJson: requestSummary,
      responseStatus,
      errorMessage,
    });
  } catch (error) {
    console.error("[n8n] failed to write log:", error instanceof Error ? error.message : error);
  }
}
