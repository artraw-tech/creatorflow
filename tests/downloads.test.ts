import { afterEach, describe, expect, it } from "vitest";
import { createDownloadToken, generateDownloadJti, verifyDownloadToken } from "@/lib/downloads";

const ORIGINAL_SECRET = process.env.DOWNLOAD_SIGNING_SECRET;

afterEach(() => {
  process.env.DOWNLOAD_SIGNING_SECRET = ORIGINAL_SECRET;
});

describe("signed download tokens", () => {
  it("round-trips an order id + jti and rejects tampering/rotation", () => {
    const jti = generateDownloadJti();
    const now = Date.UTC(2026, 0, 1, 0, 0, 0);
    const token = createDownloadToken("ord_123", jti, now, 3600);

    expect(token).not.toContain(jti);
    const payload = verifyDownloadToken(token, now + 5000);
    expect(payload?.o).toBe("ord_123");
    expect(payload?.j).toBe(jti);

    // Tampered token
    expect(verifyDownloadToken(`${token}0`, now + 5000)).toBeNull();
    expect(verifyDownloadToken("", now + 5000)).toBeNull();
    expect(verifyDownloadToken(null, now + 5000)).toBeNull();

    // Expired token
    expect(verifyDownloadToken(token, now + 3600 * 1000 + 1)).toBeNull();

    // Rotated signing secret invalidates old links
    process.env.DOWNLOAD_SIGNING_SECRET = "another-secret-that-is-at-least-32-characters";
    expect(verifyDownloadToken(token, now + 5000)).toBeNull();
  });

  it("fails loudly when the signing secret is too short or missing", () => {
    process.env.DOWNLOAD_SIGNING_SECRET = "too-short";
    expect(() => createDownloadToken("ord_1", "jti")).toThrow(/DOWNLOAD_SIGNING_SECRET/);
    expect(() => verifyDownloadToken("whatever")).toThrow(/DOWNLOAD_SIGNING_SECRET/);
    process.env.DOWNLOAD_SIGNING_SECRET = "";
    expect(() => verifyDownloadToken("whatever")).toThrow(/DOWNLOAD_SIGNING_SECRET/);
  });

  it("generates unique jti values", () => {
    const a = generateDownloadJti();
    const b = generateDownloadJti();
    expect(a).not.toBe(b);
    expect(a.length).toBeGreaterThanOrEqual(12);
  });
});
