import { NextResponse } from "next/server";
import { createHmac } from "node:crypto";
import { db } from "@/lib/db";
import { dataDeletionRequests } from "@/lib/db/schema";
import { newId, randomDigits, safeEqual } from "@/lib/crypto";
import { siteConfig } from "@/lib/config";
import { notifyAdmin } from "@/lib/email";

export const runtime = "nodejs";

/**
 * Meta Data Deletion Callback.
 * Meta POSTs application/x-www-form-urlencoded with `signed_request`.
 * Docs: https://developers.facebook.com/docs/development/create-an-app/app-dashboard/data-deletion-callback
 * Verify: base64url(HMAC-SHA256(payload, APP_SECRET)) must equal the signature part.
 */
function parseSignedRequest(signedRequest: string, secret: string): Record<string, unknown> | null {
  const parts = signedRequest.split(".", 2);
  const encodedSig = parts[0];
  const payload = parts[1];
  if (!encodedSig || !payload) return null;
  const expected = createHmac("sha256", secret).update(payload).digest("base64url");
  if (!safeEqual(encodedSig, expected)) return null;
  try {
    const json = Buffer.from(payload.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
    const parsed = JSON.parse(json) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  const secret = process.env.META_APP_SECRET?.trim();
  if (!secret) return NextResponse.json({ ok: false, error: "META_APP_SECRET is not configured." }, { status: 503 });

  let signedRequest = "";
  try {
    const contentType = request.headers.get("content-type") ?? "";
    if (contentType.includes("application/json")) {
      const body = (await request.json()) as { signed_request?: unknown };
      signedRequest = typeof body.signed_request === "string" ? body.signed_request : "";
    } else {
      const form = await request.formData();
      const value = form.get("signed_request");
      signedRequest = typeof value === "string" ? value : "";
    }
  } catch {
    return NextResponse.json({ ok: false, error: "Could not read signed_request." }, { status: 400 });
  }

  const data = parseSignedRequest(signedRequest, secret);
  if (!data) return NextResponse.json({ ok: false, error: "Invalid signed_request signature." }, { status: 400 });

  const igUserId = data.user_id !== undefined && data.user_id !== null ? String(data.user_id) : null;
  const confirmationCode = `CFD-${Date.now().toString(36).toUpperCase()}-${randomDigits(4)}`;
  try {
    await db.insert(dataDeletionRequests).values({
      id: newId("ddr"),
      confirmationCode,
      igUserId,
      email: null,
      source: "meta_callback",
      detailsJson: {
        algorithm: data.algorithm ?? null,
        issued_at: data.issued_at ?? null,
      },
    });
  } catch (error) {
    console.error("[meta-data-deletion] failed to save request:", error instanceof Error ? error.message : error);
    return NextResponse.json({ ok: false, error: "Could not record the deletion request." }, { status: 500 });
  }

  // Owner follow-up: remove/redact the matching lead + disconnect the IG account when applicable.
  void notifyAdmin(
    "Meta data deletion callback",
    `Instagram user id: ${igUserId ?? "unknown"}\nConfirmation code: ${confirmationCode}\nRemove stored leads and disconnect the IG account if needed.`,
  ).catch(() => undefined);

  return NextResponse.json({
    url: `${siteConfig.url}/data-deletion?code=${encodeURIComponent(confirmationCode)}`,
    confirmation_code: confirmationCode,
  });
}
