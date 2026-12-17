import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  decryptJson,
  decryptString,
  encryptJson,
  encryptString,
  isEncrypted,
  newId,
  safeEqual,
  signToken,
  verifyHmacSha256Hex,
  verifyToken,
} from "@/lib/crypto";
import { hashPassword, passwordPolicyError, verifyPassword } from "@/lib/auth/password";

describe("AES-256-GCM encryption at rest", () => {
  const key = Buffer.alloc(32, 7);

  it("round-trips UTF-8 plaintext including emoji and long tokens", () => {
    const plaintext = "IGQVJYb1234567890😀|access_token=abc.def-ghi_klm";
    const encrypted = encryptString(plaintext, key);
    expect(encrypted).not.toContain(plaintext);
    expect(isEncrypted(encrypted)).toBe(true);
    expect(encrypted.startsWith("v1.")).toBe(true);
    expect(decryptString(encrypted, key)).toBe(plaintext);
  });

  it("uses a fresh random IV so identical plaintexts produce different ciphertexts", () => {
    const a = encryptString("same-secret", key);
    const b = encryptString("same-secret", key);
    expect(a).not.toBe(b);
    expect(decryptString(a, key)).toBe("same-secret");
    expect(decryptString(b, key)).toBe("same-secret");
  });

  it("rejects tampered ciphertext or auth tag", () => {
    const encrypted = encryptString("sensitive-token", key);
    const parts = encrypted.split(".");
    expect(parts).toHaveLength(4);

    // Flip one character in the ciphertext body.
    const body = parts[3]!;
    const tamperedBody = `${body.slice(0, -1)}${body.endsWith("A") ? "B" : "A"}`;
    expect(() => decryptString([parts[0], parts[1], parts[2], tamperedBody].join("."), key)).toThrow();

    // Flip one character in the auth tag.
    const tag = parts[2]!;
    const tamperedTag = `${tag.slice(0, -1)}${tag.endsWith("A") ? "B" : "A"}`;
    expect(() => decryptString([parts[0], parts[1], tamperedTag, parts[3]].join("."), key)).toThrow();
  });

  it("rejects decryption with the wrong key", () => {
    const encrypted = encryptString("sensitive-token", key);
    expect(() => decryptString(encrypted, randomBytes(32))).toThrow();
  });

  it("rejects malformed payloads and unknown versions", () => {
    expect(() => decryptString("not-encrypted", key)).toThrow(/malformed|Unsupported/i);
    const valid = encryptString("abc", key);
    expect(() => decryptString(valid.replace(/^v1\./, "v2."), key)).toThrow(/Unsupported|malformed/i);
    expect(isEncrypted("plain text")).toBe(false);
    expect(isEncrypted(null)).toBe(false);
  });

  it("encrypts and decrypts JSON payloads", () => {
    const obj = { type: "text", value: "secret notes", note: "₹499" };
    const payload = encryptJson(obj, key);
    expect(isEncrypted(payload)).toBe(true);
    expect(decryptJson<typeof obj>(payload, key)).toEqual(obj);
  });

  it("uses the ENCRYPTION_KEY env fallback when no key is passed", () => {
    const encrypted = encryptString("env-key-roundtrip");
    expect(decryptString(encrypted)).toBe("env-key-roundtrip");
  });
});

describe("scrypt admin password hashing", () => {
  it("verifies the correct password and rejects the wrong one", async () => {
    const stored = await hashPassword("CreatorFlow@2026");
    expect(stored.startsWith("scrypt$16384$8$1$")).toBe(true);
    expect(stored).not.toContain("CreatorFlow@2026");
    expect(await verifyPassword("CreatorFlow@2026", stored)).toBe(true);
    expect(await verifyPassword("creatorflow@2026", stored)).toBe(false);
  });

  it("salts hashes so two identical passwords differ", async () => {
    const a = await hashPassword("SamePassword!23");
    const b = await hashPassword("SamePassword!23");
    expect(a).not.toBe(b);
    expect(await verifyPassword("SamePassword!23", b)).toBe(true);
  });

  it("returns false for malformed stored hashes and enforces the password policy", async () => {
    expect(await verifyPassword("anything", "bcrypt$bad")).toBe(false);
    expect(await verifyPassword("anything", "scrypt$999999999$8$1$c2FsdA$aGFzaA")).toBe(false);
    expect(passwordPolicyError("short")).toMatch(/10 characters/);
    expect(passwordPolicyError("aaaaaaaaaaaa")).toMatch(/repetitive/);
    expect(passwordPolicyError("CreatorFlow@2026")).toBeNull();
  });
});

describe("signed tokens and HMAC helpers", () => {
  const secret = "unit-test-secret-at-least-32-characters-long";
  const now = Date.UTC(2026, 0, 1, 0, 0, 0);

  it("signs and verifies tamper-proof tokens with expiry", () => {
    const token = signToken({ sub: "usr_1", role: "admin" }, secret, 3600, now);
    const payload = verifyToken<{ sub: string; role: string }>(token, secret, now + 1000);
    expect(payload?.sub).toBe("usr_1");
    expect(payload?.role).toBe("admin");
    expect(verifyToken(token, secret, now + 3600 * 1000 + 1)).toBeNull();
    expect(verifyToken(token, `${secret}-wrong`, now + 1000)).toBeNull();
    expect(verifyToken(`${token}x`, secret, now + 1000)).toBeNull();
  });

  it("constant-time compares strings and verifies hex HMACs", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
    expect(safeEqual("abc", "abcd")).toBe(false);
    const body = "raw-body";
    const signature = signToken({ body }, secret, 60, now); // unrelated token, just ensuring helper exists
    expect(signature.length).toBeGreaterThan(10);
    expect(verifyHmacSha256Hex(body, "sha256=" + "0".repeat(64), secret)).toBe(false);
    expect(verifyHmacSha256Hex(body, null, secret)).toBe(false);
  });

  it("generates prefixed unique ids", () => {
    const a = newId("ord");
    const b = newId("ord");
    expect(a).toMatch(/^ord_[a-z0-9]+$/);
    expect(a).not.toBe(b);
  });
});
