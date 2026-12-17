"use client";

/** Fire-and-forget analytics + click tracking. Never throws. */

const SESSION_KEY = "cf_sid";

function sessionId(): string {
  try {
    let id = sessionStorage.getItem(SESSION_KEY);
    if (!id) {
      id = Math.random().toString(36).slice(2) + Date.now().toString(36);
      sessionStorage.setItem(SESSION_KEY, id);
    }
    return id;
  } catch {
    return "anon";
  }
}

function post(body: Record<string, unknown>): void {
  try {
    const payload = JSON.stringify(body);
    void fetch("/api/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // never break the UI for analytics
  }
}

export function trackBioView(profileUsername: string): void {
  if (typeof window === "undefined") return;
  const params = new URLSearchParams(window.location.search);
  post({
    eventType: "bio_view",
    profileUsername,
    path: window.location.pathname,
    referrer: document.referrer || undefined,
    utmSource: params.get("utm_source") ?? undefined,
    utmMedium: params.get("utm_medium") ?? undefined,
    utmCampaign: params.get("utm_campaign") ?? undefined,
    sid: sessionId(),
  });
}

export function trackClick(input: {
  profileUsername: string;
  eventType: "block_click" | "product_view";
  refId: string;
}): void {
  post({
    eventType: input.eventType,
    profileUsername: input.profileUsername,
    refId: input.refId,
    path: typeof window !== "undefined" ? window.location.pathname : undefined,
  });
}
