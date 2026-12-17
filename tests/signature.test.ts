import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  verifyMetaSubscription,
  verifyMetaWebhookSignature,
  verifySignedHeader,
} from "@/lib/automation/signature";

const SECRET = "test-meta-app-secret";

function sign(body: string, secret = SECRET): string {
  return `sha256=${createHmac("sha256", secret).update(body, "utf8").digest("hex")}`;
}

describe("Meta webhook signature verification", () => {
  const rawBody = JSON.stringify({
    object: "instagram",
    entry: [
      {
        id: "17841400000000000",
        time: 1766000000,
        changes: [{ field: "comments", value: { id: "cmt_1", text: "GUIDE" } }],
      },
    ],
  });

  it("accepts a valid X-Hub-Signature-256 over the raw body", () => {
    expect(verifyMetaWebhookSignature(rawBody, sign(rawBody), SECRET)).toBe(true);
  });

  it("accepts Buffer bodies and computes over exact bytes", () => {
    const buf = Buffer.from(rawBody, "utf8");
    expect(verifyMetaWebhookSignature(buf, sign(rawBody), SECRET)).toBe(true);
  });

  it("accepts the hex signature without the sha256= prefix", () => {
    const hex = createHmac("sha256", SECRET).update(rawBody).digest("hex");
    expect(verifyMetaWebhookSignature(rawBody, hex, SECRET)).toBe(true);
  });

  it("rejects a tampered body even with a previously valid signature", () => {
    const signature = sign(rawBody);
    const tampered = rawBody.replace("GUIDE", "GUIDE!");
    expect(verifyMetaWebhookSignature(tampered, signature, SECRET)).toBe(false);
  });

  it("rejects signatures computed with the wrong secret", () => {
    expect(verifyMetaWebhookSignature(rawBody, sign(rawBody, "wrong-secret"), SECRET)).toBe(false);
  });

  it("rejects missing, malformed, or truncated signatures", () => {
    expect(verifyMetaWebhookSignature(rawBody, null, SECRET)).toBe(false);
    expect(verifyMetaWebhookSignature(rawBody, "", SECRET)).toBe(false);
    expect(verifyMetaWebhookSignature(rawBody, "sha256=not-hex", SECRET)).toBe(false);
    expect(verifyMetaWebhookSignature(rawBody, sign(rawBody).slice(0, -2), SECRET)).toBe(false);
  });

  it("fails closed when the app secret is empty or missing", () => {
    expect(verifyMetaWebhookSignature(rawBody, sign(rawBody), "")).toBe(false);
    const previous = process.env.META_APP_SECRET;
    try {
      delete process.env.META_APP_SECRET;
      expect(verifyMetaWebhookSignature(rawBody, sign(rawBody))).toBe(false);
    } finally {
      process.env.META_APP_SECRET = previous;
    }
  });
});

describe("Meta webhook GET subscription challenge", () => {
  const params = { mode: "subscribe", token: "verify-me", challenge: "1234567890" };

  it("returns the challenge when mode and verify token match", () => {
    const result = verifyMetaSubscription(params, "verify-me");
    expect(result).toEqual({ ok: true, challenge: "1234567890" });
  });

  it("rejects wrong token, wrong mode, or missing challenge", () => {
    expect(verifyMetaSubscription({ ...params, token: "nope" }, "verify-me").ok).toBe(false);
    expect(verifyMetaSubscription({ ...params, mode: "unsubscribe" }, "verify-me").ok).toBe(false);
    expect(verifyMetaSubscription({ ...params, challenge: null }, "verify-me").ok).toBe(false);
  });

  it("fails closed when no verify token is configured", () => {
    expect(verifyMetaSubscription(params, "").ok).toBe(false);
    expect(verifyMetaSubscription(params, undefined).ok).toBe(false);
  });
});

describe("Generic signed header verification (n8n / payment bridges)", () => {
  const body = '{"hello":"world"}';
  const secret = "n8n-shared-secret";

  it("accepts a valid sha256= header", () => {
    const header = `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;
    expect(verifySignedHeader(body, header, secret)).toBe(true);
  });

  it("accepts a raw hex header with custom prefix", () => {
    const hex = createHmac("sha256", secret).update(body).digest("hex");
    expect(verifySignedHeader(body, hex, secret, "")).toBe(true);
  });

  it("rejects invalid signatures and unset secrets", () => {
    expect(verifySignedHeader(body, "sha256=deadbeef", secret)).toBe(false);
    expect(verifySignedHeader(body, null, secret)).toBe(false);
    expect(verifySignedHeader(body, "sha256=abc", "")).toBe(false);
  });
});
