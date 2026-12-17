import { NextResponse } from "next/server";
import { getShortLinkBySlug, incrementShortLinkClicks, buildTrackedTarget } from "@/lib/data/links";
import { recordAnalyticsEvent } from "@/lib/data/analytics";
import { escapeHtml } from "@/lib/safe";
import { deviceCategory } from "@/lib/utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store, max-age=0" };

function isSocialInAppBrowser(ua: string): boolean {
  return /instagram|fbav|fban|fbios|messenger/i.test(ua);
}

/**
 * Tracked short-link redirect: /go/<slug>
 * - Increments click count + records a short_click analytics event.
 * - Appends configured UTM parameters to the target.
 * - Uses an interstitial for Instagram/Facebook in-app browsers, which
 *   otherwise often block or mishandle plain 302 redirects.
 */
export async function GET(request: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug: rawSlug } = await context.params;
  const slug = decodeURIComponent(rawSlug).trim().toLowerCase();
  const fallback = new URL("/", request.url);

  const link = slug ? await getShortLinkBySlug(slug) : null;
  if (!link || !link.isActive) {
    return NextResponse.redirect(fallback, { status: 302, headers: NO_STORE });
  }

  const target = buildTrackedTarget(link);
  // Only redirect to http(s); buildTrackedTarget preserves stored validated URLs.
  if (!/^https?:\/\//i.test(target)) {
    return NextResponse.redirect(fallback, { status: 302, headers: NO_STORE });
  }

  const ua = request.headers.get("user-agent") ?? "";
  const referrer = request.headers.get("referer");
  try {
    await Promise.all([
      incrementShortLinkClicks(link.id),
      recordAnalyticsEvent({
        profileId: link.profileId,
        eventType: "short_click",
        refId: link.slug,
        referrer: referrer ?? null,
        utmSource: link.utmSource,
        utmMedium: link.utmMedium,
        utmCampaign: link.utmCampaign,
        deviceType: deviceCategory(ua),
      }),
    ]);
  } catch (error) {
    console.error("[go] tracking failed:", error instanceof Error ? error.message : error);
  }

  if (isSocialInAppBrowser(ua)) {
    const safeHref = escapeHtml(target);
    const safeTitle = escapeHtml(link.title?.trim() || "your link");
    const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>Opening ${safeTitle}…</title>
<meta http-equiv="refresh" content="1;url=${safeHref}">
<style>
  body{margin:0;min-height:100vh;display:grid;place-items:center;background:#09090c;color:#f5f5f5;font-family:system-ui,-apple-system,sans-serif;text-align:center;padding:24px;box-sizing:border-box}
  .card{max-width:380px;width:100%;border:1px solid #26262e;border-radius:20px;padding:28px 22px;background:#121218}
  .spinner{width:34px;height:34px;margin:0 auto 16px;border-radius:50%;border:3px solid rgba(255,255,255,.14);border-top-color:#f04444;animation:spin .8s linear infinite}
  h1{font-size:17px;margin:0 0 8px;font-weight:600}
  p{font-size:13px;line-height:1.55;color:#a1a1aa;margin:0 0 18px}
  a.btn{display:inline-block;background:#f04444;color:#fff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 22px;border-radius:12px}
  @keyframes spin{to{transform:rotate(360deg)}}
</style>
</head>
<body>
  <main class="card">
    <div class="spinner" aria-hidden="true"></div>
    <h1>Opening ${safeTitle}…</h1>
    <p>If you aren&apos;t redirected automatically in a moment, tap the button below.</p>
    <a class="btn" href="${safeHref}" rel="noopener noreferrer">Continue</a>
  </main>
  <script>setTimeout(function(){window.location.replace(${JSON.stringify(target).replace(/</g, "\\u003c")});},900);</script>
</body>
</html>`;
    return new NextResponse(html, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store, max-age=0",
        "X-Robots-Tag": "noindex, nofollow",
      },
    });
  }

  return NextResponse.redirect(target, { status: 302, headers: NO_STORE });
}
