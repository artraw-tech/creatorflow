import type { IgApiBase } from "@/lib/domain";

/**
 * Official Meta Graph API client for Instagram Messaging + Comments.
 * ONLY public Graph API endpoints are used. No private/mobile APIs, no
 * scraping, no password/session flows.
 */

export type MetaApiError = {
  ok: false;
  status: number;
  error: string;
  code?: number;
  subcode?: number;
  retryable: boolean;
};

export type MetaApiSuccess<T> = { ok: true; status: number; data: T };
export type MetaApiResult<T> = MetaApiSuccess<T> | MetaApiError;

export type QuickReplyInput = { title: string; payload: string };

export type MetaOutboundMessage = {
  text: string;
  quickReplies?: QuickReplyInput[];
  imageUrl?: string;
};

export type MetaSendResult = MetaApiResult<{ message_id?: string; id?: string; recipient_id?: string }>;

export type FollowCheckResult = { known: boolean; following: boolean | null; error?: string };

/** Reads the Graph API version from env. Never hardcoded. */
export function metaGraphVersion(): string {
  const version = process.env.META_GRAPH_API_VERSION?.trim();
  if (!version) {
    throw new Error("META_GRAPH_API_VERSION is not set. Add it to your environment (e.g. v23.0).");
  }
  if (!/^v\d+\.\d+$/.test(version)) {
    throw new Error("META_GRAPH_API_VERSION must look like v23.0.");
  }
  return version;
}

export function metaAppSecret(): string {
  const secret = process.env.META_APP_SECRET?.trim();
  if (!secret) throw new Error("META_APP_SECRET is not configured.");
  return secret;
}

const RETRYABLE_CODES = new Set([1, 2, 4, 17, 32, 613]);
const REQUEST_TIMEOUT_MS = 10_000;

function isRetryable(status: number, code?: number): boolean {
  if (status === 0 || status === 429 || status >= 500) return true;
  if (code !== undefined && RETRYABLE_CODES.has(code)) return true;
  return false;
}

function parseGraphError(body: unknown): { message: string; code?: number; subcode?: number } {
  if (body && typeof body === "object" && "error" in body) {
    const err = (body as { error?: { message?: string; code?: number; error_subcode?: number } }).error;
    if (err) {
      return {
        message: (err.message ?? "Meta API error").toString().slice(0, 300),
        code: typeof err.code === "number" ? err.code : undefined,
        subcode: typeof err.error_subcode === "number" ? err.error_subcode : undefined,
      };
    }
  }
  return { message: "Meta API request failed." };
}

export class GraphApiClient {
  readonly igUserId: string;
  readonly pageId: string | null;
  readonly apiBase: IgApiBase;
  private readonly accessToken: string;
  private readonly version: string;

  constructor(account: {
    igUserId: string;
    pageId?: string | null;
    apiBase: IgApiBase;
    accessToken: string;
  }) {
    this.igUserId = account.igUserId;
    this.pageId = account.pageId ?? null;
    this.apiBase = account.apiBase;
    this.accessToken = account.accessToken;
    this.version = metaGraphVersion();
  }

  /** Instagram Login uses the IG user id; Facebook Login uses the linked Page id. */
  get messagingSenderId(): string {
    return this.apiBase === "graph.facebook.com" ? this.pageId || this.igUserId : this.igUserId;
  }

  private url(path: string, query?: Record<string, string>): string {
    const normalizedPath = path.startsWith("/") ? path : `/${path}`;
    const base = `https://${this.apiBase}/${this.version}${normalizedPath}`;
    if (!query) return base;
    const params = new URLSearchParams(query);
    return `${base}?${params.toString()}`;
  }

  private async request<T>(
    method: "GET" | "POST",
    path: string,
    options?: { query?: Record<string, string>; body?: Record<string, unknown> },
  ): Promise<MetaApiResult<T>> {
    const url = this.url(path, options?.query);
    const init: RequestInit = {
      method,
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        ...(method === "POST" ? { "Content-Type": "application/json" } : {}),
      },
      body: method === "POST" ? JSON.stringify(options?.body ?? {}) : undefined,
      cache: "no-store",
    };
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const response = await fetch(url, { ...init, signal: controller.signal });
      let parsed: unknown = null;
      const textBody = await response.text();
      try {
        parsed = textBody ? JSON.parse(textBody) : {};
      } catch {
        parsed = {};
      }
      if (!response.ok) {
        const err = parseGraphError(parsed);
        return {
          ok: false,
          status: response.status,
          error: err.message,
          code: err.code,
          subcode: err.subcode,
          retryable: isRetryable(response.status, err.code),
        };
      }
      return { ok: true, status: response.status, data: parsed as T };
    } catch (error) {
      const aborted = error instanceof Error && error.name === "AbortError";
      return {
        ok: false,
        status: 0,
        error: aborted ? "Meta API request timed out." : "Could not reach the Meta Graph API.",
        retryable: true,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  private buildMessageObject(message: MetaOutboundMessage): Record<string, unknown> {
    const text = (message.text ?? "").slice(0, 1000);
    const quickReplies = (message.quickReplies ?? [])
      .slice(0, 13)
      .filter((q) => q.title.trim() && q.payload.trim())
      .map((q) => ({
        content_type: "text",
        title: q.title.trim().slice(0, 20),
        payload: q.payload.trim().slice(0, 1000),
      }));
    return {
      text,
      ...(quickReplies.length > 0 ? { quick_replies: quickReplies } : {}),
    };
  }

  private async postMessage(recipient: Record<string, string>, message: MetaOutboundMessage): Promise<MetaSendResult> {
    let last: MetaSendResult = { ok: false, status: 0, error: "Nothing to send.", retryable: false };
    const text = (message.text ?? "").trim().slice(0, 1000);
    const quickReplies = (message.quickReplies ?? []).slice(0, 13);
    const imageUrl = message.imageUrl?.trim();

    if (imageUrl && /^https:\/\//i.test(imageUrl)) {
      const attachment = await this.request<{ message_id?: string; recipient_id?: string }>(
        "POST",
        `/${this.messagingSenderId}/messages`,
        {
          body: {
            recipient,
            message: { attachment: { type: "image", payload: { url: imageUrl } } },
          },
        },
      );
      if (!attachment.ok) return attachment;
      last = { ok: true, status: attachment.status, data: attachment.data };
    }

    if (text || quickReplies.length > 0) {
      const body = {
        recipient,
        messaging_type: "RESPONSE",
        message: this.buildMessageObject({ text, quickReplies }),
      };
      const result = await this.request<{ message_id?: string; recipient_id?: string }>(
        "POST",
        `/${this.messagingSenderId}/messages`,
        { body },
      );
      if (!result.ok) return result;
      last = { ok: true, status: result.status, data: result.data };
    }
    return last;
  }

  /**
   * Replies privately to a comment. Meta allows ONE private reply per comment,
   * within 7 days, using recipient: { comment_id }. This opens the DM thread.
   */
  async sendPrivateReply(commentId: string, message: MetaOutboundMessage): Promise<MetaSendResult> {
    if (!commentId) return { ok: false, status: 0, error: "Missing comment id for private reply.", retryable: false };
    return this.postMessage({ comment_id: commentId }, message);
  }

  /**
   * Sends a follow-up DM inside an active 24-hour user-initiated window using
   * recipient: { id: <IGSID> }. Callers MUST enforce the 24h window first.
   */
  async sendDm(igsid: string, message: MetaOutboundMessage): Promise<MetaSendResult> {
    if (!igsid) return { ok: false, status: 0, error: "Missing Instagram user id for DM.", retryable: false };
    return this.postMessage({ id: igsid }, message);
  }

  /** Public reply under a comment (only allowed before private reply? Meta allows both within limits). */
  async publicReply(commentId: string, text: string): Promise<MetaSendResult> {
    if (!commentId) return { ok: false, status: 0, error: "Missing comment id for public reply.", retryable: false };
    return this.request<{ id?: string }>("POST", `/${encodeURIComponent(commentId)}/replies`, {
      body: { message: (text || "").slice(0, 2200) },
    });
  }

  /**
   * Best-effort follow status check. The is_user_follow_business field is not
   * available for every app/permission; when unknown the engine falls back to
   * the "Tap I followed" confirmation button.
   */
  async checkFollow(igsid: string): Promise<FollowCheckResult> {
    const result = await this.request<{ is_user_follow_business?: boolean }>("GET", `/${encodeURIComponent(igsid)}`, {
      query: { fields: "is_user_follow_business" },
    });
    if (!result.ok) return { known: false, following: null, error: result.error };
    if (typeof result.data.is_user_follow_business === "boolean") {
      return { known: true, following: result.data.is_user_follow_business };
    }
    return { known: false, following: null, error: "Follow status not returned." };
  }

  /** Refreshes a long-lived Instagram Login token (valid 60 days). */
  async refreshLongLivedToken(): Promise<{ ok: boolean; accessToken?: string; expiresIn?: number; error?: string }> {
    if (this.apiBase !== "graph.instagram.com") {
      return { ok: false, error: "Token refresh is only supported for Instagram Login tokens." };
    }
    const url = `https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(this.accessToken)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const response = await fetch(url, { signal: controller.signal, cache: "no-store" });
      const data = (await response.json().catch(() => ({}))) as {
        access_token?: string;
        expires_in?: number;
        error?: { message?: string };
      };
      if (!response.ok || !data.access_token) {
        return { ok: false, error: data.error?.message ?? `Refresh failed (HTTP ${response.status}).` };
      }
      return { ok: true, accessToken: data.access_token, expiresIn: data.expires_in };
    } catch {
      return { ok: false, error: "Token refresh request failed." };
    } finally {
      clearTimeout(timer);
    }
  }
}

/** Parse a raw outbound payload summary for logging (never logs access tokens). */
export function summarizeOutbound(message: MetaOutboundMessage): Record<string, unknown> {
  return {
    textPreview: (message.text ?? "").slice(0, 180),
    textLength: (message.text ?? "").length,
    hasImage: Boolean(message.imageUrl),
    quickReplies: (message.quickReplies ?? []).map((q) => ({ title: q.title.slice(0, 20), payload: q.payload.slice(0, 60) })),
  };
}
