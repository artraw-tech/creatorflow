import { NextResponse } from "next/server";
import { resolveDownloadToken, consumeDownload } from "@/lib/data/orders";
import { isR2Configured, getSignedR2Url } from "@/lib/storage";
import { safeHttpUrl } from "@/lib/safe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store, max-age=0" };

function fail(error: string, status: number) {
  return NextResponse.json({ ok: false, error }, { status, headers: NO_STORE });
}

/**
 * Signed download gate.
 * - Validates the signed, expiring token and order state server-side.
 * - Enforces download limits atomically before releasing anything.
 * - r2_file: redirects to a short-lived presigned R2 URL.
 * - external_url: redirects to the stored URL.
 * - text_secret: redirects back to the private download page.
 */
export async function GET(request: Request, context: { params: Promise<{ token: string }> }) {
  const { token: rawToken } = await context.params;
  let token: string;
  try {
    token = decodeURIComponent(rawToken);
  } catch {
    return fail("Invalid download link.", 400);
  }

  const resolved = await resolveDownloadToken(token);
  if (!resolved.ok) {
    return fail(resolved.error, resolved.code === "not_found" ? 404 : 410);
  }
  const { order, payload } = resolved.data;

  if (payload.type === "text_secret") {
    return NextResponse.redirect(new URL(`/download/${encodeURIComponent(token)}`, request.url), {
      status: 302,
      headers: NO_STORE,
    });
  }

  if (payload.type === "r2_file") {
    if (!isR2Configured()) {
      return fail("File storage is not configured yet. Please contact the creator for your file.", 503);
    }
    const consumed = await consumeDownload(order.id);
    if (consumed === null) {
      return fail("This link has reached its download limit. Contact the creator for a fresh link.", 410);
    }
    try {
      const signedUrl = await getSignedR2Url(payload.value, {
        expiresInSeconds: 600,
        filename: payload.filename || undefined,
      });
      return NextResponse.redirect(signedUrl, { status: 302, headers: NO_STORE });
    } catch (error) {
      console.error("[download] R2 presign failed:", error instanceof Error ? error.message : error);
      return fail("Could not prepare your download right now. Please try again in a moment.", 502);
    }
  }

  // external_url
  const target = safeHttpUrl(payload.value, false);
  if (!target || target.startsWith("/")) {
    return fail("The delivery link for this product is not configured correctly.", 500);
  }
  const consumed = await consumeDownload(order.id);
  if (consumed === null) {
    return fail("This link has reached its download limit. Contact the creator for a fresh link.", 410);
  }
  return NextResponse.redirect(target, { status: 302, headers: NO_STORE });
}
