import { NextResponse } from "next/server";
import {
  OAUTH_STATE_COOKIE,
  exchangeCodeForAccount,
  subscribeWebhooks,
  verifyOAuthState,
} from "@/lib/instagram/oauth";
import { getAdminProfile } from "@/lib/data/profile";
import { upsertIgAccount } from "@/lib/data/automations";
import { siteConfig } from "@/lib/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function redirectWith(request: Request, params: Record<string, string>): NextResponse {
  const url = new URL("/admin/settings", siteConfig.url);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const response = NextResponse.redirect(url);
  response.cookies.set(OAUTH_STATE_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
  void request;
  return response;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const error = url.searchParams.get("error_description") || url.searchParams.get("error");
  if (error) return redirectWith(request, { ig_error: error.slice(0, 300) });

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const cookieState = request.headers.get("cookie")
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${OAUTH_STATE_COOKIE}=`))
    ?.slice(OAUTH_STATE_COOKIE.length + 1);

  const verified = verifyOAuthState(state, cookieState ? decodeURIComponent(cookieState) : null);
  if (!verified) return redirectWith(request, { ig_error: "OAuth state check failed. Please try connecting again." });
  if (!code) return redirectWith(request, { ig_error: "Instagram did not return an authorization code." });

  const profile = await getAdminProfile();
  if (!profile) return redirectWith(request, { ig_error: "No creator profile found. Run db:setup first." });

  const exchanged = await exchangeCodeForAccount(code, verified.mode);
  if (!exchanged.ok) return redirectWith(request, { ig_error: exchanged.error.slice(0, 300) });
  const account = exchanged.account;

  try {
    await upsertIgAccount({
      profileId: profile.id,
      igUserId: account.igUserId,
      igUsername: account.igUsername,
      apiBase: account.apiBase,
      accessToken: account.accessToken,
      tokenExpiresAt: account.tokenExpiresAt,
      pageId: account.pageId,
    });
  } catch (err) {
    return redirectWith(request, {
      ig_error: err instanceof Error ? err.message.slice(0, 300) : "Could not store the Instagram account.",
    });
  }

  const subscribed = await subscribeWebhooks(account);
  return redirectWith(request, {
    ig: "connected",
    ig_user: account.igUsername || account.igUserId,
    ...(subscribed.ok ? {} : { ig_warning: subscribed.error?.slice(0, 200) ?? "Webhook subscription failed." }),
  });
}
