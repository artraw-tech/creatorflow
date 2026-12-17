import { NextResponse } from "next/server";
import {
  OAUTH_STATE_COOKIE,
  buildAuthorizeUrl,
  createOAuthState,
  getMetaOAuthConfig,
} from "@/lib/instagram/oauth";
import { siteConfig } from "@/lib/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function settingsRedirect(params: Record<string, string>): NextResponse {
  const url = new URL("/admin/settings", siteConfig.url);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return NextResponse.redirect(url);
}

/** Starts the official Meta OAuth flow (?mode=instagram | facebook). */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const requested = url.searchParams.get("mode")?.toLowerCase();
  try {
    const config = getMetaOAuthConfig();
    const mode = requested === "facebook" ? "facebook" : requested === "instagram" ? "instagram" : config.mode;
    const state = createOAuthState(mode);
    const authorizeUrl = buildAuthorizeUrl(state, { ...config, mode });
    const response = NextResponse.redirect(authorizeUrl);
    response.cookies.set(OAUTH_STATE_COOKIE, state, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 600,
    });
    return response;
  } catch (error) {
    return settingsRedirect({
      ig_error: error instanceof Error ? error.message.slice(0, 300) : "Could not start Instagram OAuth.",
    });
  }
}
