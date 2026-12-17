import { safeEqual, signToken, verifyToken } from "@/lib/crypto";
import { siteConfig } from "@/lib/config";
import { metaGraphVersion } from "@/lib/instagram/api";
import type { IgApiBase, MetaLoginMode } from "@/lib/domain";

/* -------------------------------------------------------------------------- */
/*  OAuth configuration                                                       */
/* -------------------------------------------------------------------------- */

export type MetaOAuthConfig = {
  appId: string;
  appSecret: string;
  version: string;
  mode: MetaLoginMode;
  redirectUri: string;
  scopes: string[];
};

const IG_SCOPES = [
  "instagram_business_basic",
  "instagram_business_manage_messages",
  "instagram_business_manage_comments",
];

const FB_SCOPES = [
  "instagram_basic",
  "instagram_manage_comments",
  "instagram_manage_messages",
  "pages_show_list",
  "pages_manage_metadata",
  "pages_read_engagement",
  "business_management",
];

export function getMetaOAuthConfig(): MetaOAuthConfig {
  const appId = process.env.META_APP_ID?.trim();
  const appSecret = process.env.META_APP_SECRET?.trim();
  if (!appId || !appSecret) {
    throw new Error("META_APP_ID and META_APP_SECRET must be configured before connecting Instagram.");
  }
  const rawMode = (process.env.META_LOGIN_MODE || "instagram").trim().toLowerCase();
  const mode: MetaLoginMode = rawMode === "facebook" ? "facebook" : "instagram";
  const redirectUri =
    process.env.META_OAUTH_REDIRECT_URI?.trim() || `${siteConfig.url}/api/auth/instagram/callback`;
  const override = process.env.META_OAUTH_SCOPES?.trim();
  const scopes = override
    ? override.split(",").map((s) => s.trim()).filter(Boolean)
    : mode === "facebook"
      ? FB_SCOPES
      : IG_SCOPES;
  return { appId, appSecret, version: metaGraphVersion(), mode, redirectUri, scopes };
}

/* -------------------------------------------------------------------------- */
/*  State (CSRF protection)                                                   */
/* -------------------------------------------------------------------------- */

export const OAUTH_STATE_COOKIE = "cf_ig_oauth_state";
export const OAUTH_STATE_TTL_SECONDS = 600;

function stateSecret(): string {
  const secret = process.env.AUTH_SECRET?.trim();
  if (!secret || secret.length < 32) throw new Error("AUTH_SECRET must be at least 32 characters.");
  return secret;
}

export function createOAuthState(mode: MetaLoginMode): string {
  return signToken({ mode, n: crypto.randomUUID() }, stateSecret(), OAUTH_STATE_TTL_SECONDS);
}

export function verifyOAuthState(
  stateFromQuery: string | null | undefined,
  stateFromCookie: string | null | undefined,
): { mode: MetaLoginMode } | null {
  if (!stateFromQuery || !stateFromCookie) return null;
  if (!safeEqual(stateFromQuery, stateFromCookie)) return null;
  const payload = verifyToken<{ mode?: string }>(stateFromCookie, stateSecret());
  if (!payload) return null;
  return { mode: payload.mode === "facebook" ? "facebook" : "instagram" };
}

/* -------------------------------------------------------------------------- */
/*  Authorize URL                                                             */
/* -------------------------------------------------------------------------- */

export function buildAuthorizeUrl(state: string, config: MetaOAuthConfig = getMetaOAuthConfig()): string {
  if (config.mode === "facebook") {
    const params = new URLSearchParams({
      client_id: config.appId,
      redirect_uri: config.redirectUri,
      state,
      response_type: "code",
      scope: config.scopes.join(","),
    });
    return `https://www.facebook.com/${config.version}/dialog/oauth?${params.toString()}`;
  }
  const params = new URLSearchParams({
    client_id: config.appId,
    redirect_uri: config.redirectUri,
    state,
    response_type: "code",
    scope: config.scopes.join(","),
  });
  return `https://www.instagram.com/oauth/authorize?${params.toString()}`;
}

/* -------------------------------------------------------------------------- */
/*  Token exchange                                                            */
/* -------------------------------------------------------------------------- */

export type ConnectedAccountData = {
  igUserId: string;
  igUsername: string;
  apiBase: IgApiBase;
  accessToken: string;
  tokenExpiresAt: Date | null;
  pageId: string | null;
};

export type ExchangeResult =
  | { ok: true; account: ConnectedAccountData }
  | { ok: false; error: string };

async function fetchJson(url: string, init?: RequestInit): Promise<{ status: number; data: Record<string, unknown> }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal, cache: "no-store" });
    const text = await response.text();
    let data: Record<string, unknown> = {};
    try {
      data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
    } catch {
      data = {};
    }
    return { status: response.status, data };
  } finally {
    clearTimeout(timer);
  }
}

function graphError(data: Record<string, unknown>, fallback: string): string {
  const err = data.error as { message?: string } | string | undefined;
  if (typeof err === "string") return err;
  if (err && typeof err.message === "string") return err.message.slice(0, 300);
  if (typeof data.error_message === "string") return data.error_message.slice(0, 300);
  return fallback;
}

async function exchangeInstagramCode(code: string, config: MetaOAuthConfig): Promise<ExchangeResult> {
  const form = new URLSearchParams({
    client_id: config.appId,
    client_secret: config.appSecret,
    grant_type: "authorization_code",
    redirect_uri: config.redirectUri,
    code,
  });
  let shortToken: string | undefined;
  let userIdFromToken: string | undefined;
  try {
    const tokenRes = await fetchJson("https://api.instagram.com/oauth/access_token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form.toString(),
    });
    if (tokenRes.status >= 400 || typeof tokenRes.data.access_token !== "string") {
      return { ok: false, error: graphError(tokenRes.data, `Instagram token exchange failed (HTTP ${tokenRes.status}).`) };
    }
    shortToken = tokenRes.data.access_token;
    userIdFromToken = tokenRes.data.user_id ? String(tokenRes.data.user_id) : undefined;
  } catch {
    return { ok: false, error: "Could not reach Instagram to exchange the authorization code." };
  }

  // Exchange for a long-lived token (60 days).
  let longToken = shortToken;
  let expiresAt: Date | null = null;
  try {
    const longUrl = `https://graph.instagram.com/access_token?${new URLSearchParams({
      grant_type: "ig_exchange_token",
      client_secret: config.appSecret,
      access_token: shortToken,
    }).toString()}`;
    const longRes = await fetchJson(longUrl);
    if (longRes.status < 400 && typeof longRes.data.access_token === "string") {
      longToken = longRes.data.access_token;
      const expiresIn = Number(longRes.data.expires_in);
      if (Number.isFinite(expiresIn) && expiresIn > 0) {
        expiresAt = new Date(Date.now() + expiresIn * 1000);
      }
    }
  } catch {
    // Fall through with the short-lived token; user can reconnect.
  }

  let igUserId: string | undefined = userIdFromToken;
  let igUsername = "";
  try {
    const meUrl = `https://graph.instagram.com/${config.version}/me?${new URLSearchParams({
      fields: "user_id,username,account_type",
      access_token: longToken,
    }).toString()}`;
    const meRes = await fetchJson(meUrl);
    if (meRes.status < 400) {
      if (meRes.data.user_id) igUserId = String(meRes.data.user_id);
      else if (meRes.data.id) igUserId = String(meRes.data.id);
      if (typeof meRes.data.username === "string") igUsername = meRes.data.username;
    }
  } catch {
    // Non-fatal; fall back to user id from token exchange.
  }

  if (!igUserId) return { ok: false, error: "Instagram did not return an account id. Try connecting again." };
  return {
    ok: true,
    account: {
      igUserId,
      igUsername,
      apiBase: "graph.instagram.com",
      accessToken: longToken,
      tokenExpiresAt: expiresAt,
      pageId: null,
    },
  };
}

async function exchangeFacebookCode(code: string, config: MetaOAuthConfig): Promise<ExchangeResult> {
  const version = config.version;
  // 1. Short-lived user token
  let userToken: string | undefined;
  try {
    const url = `https://graph.facebook.com/${version}/oauth/access_token?${new URLSearchParams({
      client_id: config.appId,
      redirect_uri: config.redirectUri,
      client_secret: config.appSecret,
      code,
    }).toString()}`;
    const res = await fetchJson(url);
    if (res.status >= 400 || typeof res.data.access_token !== "string") {
      return { ok: false, error: graphError(res.data, `Facebook token exchange failed (HTTP ${res.status}).`) };
    }
    userToken = res.data.access_token;
  } catch {
    return { ok: false, error: "Could not reach Facebook to exchange the authorization code." };
  }

  // 2. Long-lived user token (best effort)
  try {
    const longUrl = `https://graph.facebook.com/${version}/oauth/access_token?${new URLSearchParams({
      grant_type: "fb_exchange_token",
      client_id: config.appId,
      client_secret: config.appSecret,
      fb_exchange_token: userToken,
    }).toString()}`;
    const longRes = await fetchJson(longUrl);
    if (longRes.status < 400 && typeof longRes.data.access_token === "string") {
      userToken = longRes.data.access_token;
    }
  } catch {
    // continue with existing user token
  }

  // 3. Find the Page with a linked Instagram professional account
  type PageAccount = {
    id?: string;
    name?: string;
    access_token?: string;
    instagram_business_account?: { id?: string; username?: string };
  };
  let pages: PageAccount[] = [];
  try {
    const pagesUrl = `https://graph.facebook.com/${version}/me/accounts?${new URLSearchParams({
      fields: "id,name,access_token,instagram_business_account{id,username}",
      access_token: userToken,
    }).toString()}`;
    const pagesRes = await fetchJson(pagesUrl);
    if (pagesRes.status >= 400) {
      return { ok: false, error: graphError(pagesRes.data, "Could not list Facebook Pages for this account.") };
    }
    pages = Array.isArray(pagesRes.data.data) ? (pagesRes.data.data as PageAccount[]) : [];
  } catch {
    return { ok: false, error: "Could not load Facebook Pages." };
  }

  const page = pages.find((p) => p.instagram_business_account?.id && p.access_token);
  if (!page || !page.instagram_business_account?.id || !page.access_token) {
    return {
      ok: false,
      error:
        "No Facebook Page with a linked Instagram professional account was found. Link your IG account to a Page and grant all requested permissions.",
    };
  }

  return {
    ok: true,
    account: {
      igUserId: String(page.instagram_business_account.id),
      igUsername: page.instagram_business_account.username ?? "",
      apiBase: "graph.facebook.com",
      accessToken: page.access_token,
      tokenExpiresAt: null,
      pageId: page.id ?? null,
    },
  };
}

export async function exchangeCodeForAccount(
  code: string,
  mode: MetaLoginMode,
  config: MetaOAuthConfig = getMetaOAuthConfig(),
): Promise<ExchangeResult> {
  if (!code || code.length > 2048) return { ok: false, error: "Missing authorization code." };
  return mode === "facebook" ? exchangeFacebookCode(code, config) : exchangeInstagramCode(code, config);
}

/**
 * Best-effort webhook subscription for the connected account. The Meta App
 * Dashboard webhook configuration is still required (callback URL + verify
 * token + subscribing to `comments` and `messages` fields).
 */
export async function subscribeWebhooks(account: ConnectedAccountData): Promise<{ ok: boolean; error?: string }> {
  try {
    const version = metaGraphVersion();
    if (account.apiBase === "graph.facebook.com") {
      if (!account.pageId) return { ok: false, error: "Missing Page id." };
      const url = `https://graph.facebook.com/${version}/${encodeURIComponent(account.pageId)}/subscribed_apps?${new URLSearchParams({
        subscribed_fields: "comments,messages",
        access_token: account.accessToken,
      }).toString()}`;
      const res = await fetchJson(url, { method: "POST" });
      return res.status < 400 ? { ok: true } : { ok: false, error: graphError(res.data, "Page webhook subscription failed.") };
    }
    const url = `https://graph.instagram.com/${version}/${encodeURIComponent(account.igUserId)}/subscribed_apps?${new URLSearchParams({
      subscribed_fields: "comments,messages",
      access_token: account.accessToken,
    }).toString()}`;
    const res = await fetchJson(url, { method: "POST" });
    return res.status < 400 ? { ok: true } : { ok: false, error: graphError(res.data, "Instagram webhook subscription failed.") };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Webhook subscription failed." };
  }
}

/**
 * Validates a manually supplied token by calling the Graph API for the given
 * Instagram user, then returns the resolved username. Used by the self-hosted
 * "manual token" option in /admin/settings.
 */
export async function verifyManualToken(input: {
  igUserId: string;
  apiBase: IgApiBase;
  accessToken: string;
  pageId?: string | null;
}): Promise<{ ok: true; username: string } | { ok: false; error: string }> {
  const version = metaGraphVersion();
  const targetId = input.apiBase === "graph.facebook.com" ? input.pageId || input.igUserId : input.igUserId;
  const attempts = [
    `https://${input.apiBase}/${version}/${encodeURIComponent(targetId)}?fields=id,username&access_token=${encodeURIComponent(input.accessToken)}`,
    `https://${input.apiBase}/${version}/me?fields=id,username,user_id&access_token=${encodeURIComponent(input.accessToken)}`,
  ];
  let lastError = "Token validation failed.";
  for (const url of attempts) {
    try {
      const res = await fetchJson(url);
      if (res.status < 400 && (res.data.id || res.data.user_id || res.data.username)) {
        return { ok: true, username: typeof res.data.username === "string" ? res.data.username : "" };
      }
      lastError = graphError(res.data, `Token validation failed (HTTP ${res.status}).`);
    } catch {
      lastError = "Could not reach the Meta Graph API to validate the token.";
    }
  }
  return { ok: false, error: lastError };
}
