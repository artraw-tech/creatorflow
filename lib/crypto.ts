import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

const ALGO = "aes-256-gcm";
const VERSION = "v1";
const IV_BYTES = 12;
const TAG_BYTES = 16;

function rawKeyFromEnv(name: string): Buffer {
  const raw = process.env[name]?.trim();
  if (!raw) {
    throw new Error(
      `Missing ${name}. Run "npm run keys:generate" and copy the value into .env.local.`,
    );
  }
  if (/^[0-9a-fA-F]{64}$/.test(raw)) return Buffer.from(raw, "hex");
  if (raw.length >= 32) {
    // Accept base64 of exactly 32 bytes, otherwise derive a stable 32-byte key.
    try {
      const b64 = Buffer.from(raw, "base64");
      if (b64.length === 32) return b64;
    } catch {
      // fall through
    }
    return createHash("sha256").update(raw, "utf8").digest();
  }
  throw new Error(`${name} must be at least 32 characters of entropy.`);
}

/** AES-256-GCM key for encrypting access tokens, API keys, and secret payloads. */
export function encryptionKey(): Buffer {
  return rawKeyFromEnv("ENCRYPTION_KEY");
}

/**
 * Encrypt a UTF-8 string with AES-256-GCM.
 * Output format: v1.<iv>.<authTag>.<ciphertext> (base64url).
 */
export function encryptString(plaintext: string, key: Buffer = encryptionKey()): string {
  if (key.length !== 32) throw new Error("AES-256-GCM requires a 32-byte key.");
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGO, key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, iv.toString("base64url"), tag.toString("base64url"), ciphertext.toString("base64url")].join(".");
}

/** Decrypt a value produced by encryptString. Throws if tampered or wrong key. */
export function decryptString(payload: string, key: Buffer = encryptionKey()): string {
  const parts = payload.split(".");
  if (parts.length !== 4 || parts[0] !== VERSION) {
    throw new Error("Unsupported or malformed ciphertext.");
  }
  const iv = Buffer.from(parts[1]!, "base64url");
  const tag = Buffer.from(parts[2]!, "base64url");
  const ciphertext = Buffer.from(parts[3]!, "base64url");
  if (iv.length !== IV_BYTES || tag.length !== TAG_BYTES) {
    throw new Error("Malformed ciphertext parameters.");
  }
  const decipher = createDecipheriv(ALGO, key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}

export function isEncrypted(value: string | null | undefined): boolean {
  return typeof value === "string" && /^v1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(value);
}

export function encryptJson<T>(value: T, key?: Buffer): string {
  return encryptString(JSON.stringify(value), key);
}

export function decryptJson<T>(payload: string, key?: Buffer): T {
  return JSON.parse(decryptString(payload, key)) as T;
}

/** Decrypt if encrypted, otherwise parse raw JSON (legacy/migration tolerance). */
export function decryptJsonLoose<T>(payload: string | null | undefined, fallback: T): T {
  if (!payload) return fallback;
  try {
    if (isEncrypted(payload)) return decryptJson<T>(payload);
    return JSON.parse(payload) as T;
  } catch {
    return fallback;
  }
}

export function hmacSha256(input: string | Buffer, secret: string): string {
  return createHmac("sha256", secret).update(input).digest("hex");
}

export function hmacSha256Base64(input: string | Buffer, secret: string): string {
  return createHmac("sha256", secret).update(input).digest("base64");
}

/** Constant-time comparison that never throws on length mismatch. */
export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  if (ab.length !== bb.length) {
    // Compare against itself to keep roughly constant time, then fail.
    timingSafeEqual(ab, ab);
    return false;
  }
  return timingSafeEqual(ab, bb);
}

export function safeEqualBytes(a: Buffer, b: Buffer): boolean {
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * Verify a hex HMAC signature ("sha256=<hex>" or raw hex) against a raw body.
 * Uses timingSafeEqual on the raw MAC bytes.
 */
export function verifyHmacSha256Hex(
  rawBody: string | Buffer,
  signatureHeader: string | null | undefined,
  secret: string,
): boolean {
  if (!signatureHeader || !secret) return false;
  const provided = signatureHeader.startsWith("sha256=")
    ? signatureHeader.slice(7)
    : signatureHeader;
  if (!/^[0-9a-fA-F]{64}$/.test(provided)) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest();
  const actual = Buffer.from(provided, "hex");
  return safeEqualBytes(expected, actual);
}

/** Verify a base64 HMAC-SHA256 signature header. */
export function verifyHmacSha256Base64(
  rawBody: string | Buffer,
  signatureHeader: string | null | undefined,
  secret: string,
): boolean {
  if (!signatureHeader || !secret) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest();
  let actual: Buffer;
  try {
    actual = Buffer.from(signatureHeader, "base64");
  } catch {
    return false;
  }
  return actual.length === expected.length && safeEqualBytes(expected, actual);
}

export type SignedToken<T extends object> = T & { exp: number; iat: number };

/**
 * Create a compact signed token: base64url(json).base64url(hmac).
 * Used for download links and OAuth state. Not encrypted — never put secrets in it.
 */
export function signToken<T extends object>(
  payload: T,
  secret: string,
  ttlSeconds: number,
  nowMs: number = Date.now(),
): string {
  if (!secret || secret.length < 16) throw new Error("Signing secret is too short.");
  const iat = Math.floor(nowMs / 1000);
  const body: SignedToken<T> = { ...payload, iat, exp: iat + ttlSeconds };
  const encoded = Buffer.from(JSON.stringify(body), "utf8").toString("base64url");
  const sig = createHmac("sha256", secret).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}

/** Returns the decoded payload or null when invalid/expired/tampered. */
export function verifyToken<T extends object>(
  token: string | null | undefined,
  secret: string,
  nowMs: number = Date.now(),
): SignedToken<T> | null {
  if (!token || !secret) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts as [string, string];
  if (!encoded || !sig) return null;
  const expected = createHmac("sha256", secret).update(encoded).digest("base64url");
  if (!safeEqual(sig, expected)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as SignedToken<T>;
    if (typeof parsed.exp !== "number") return null;
    if (parsed.exp * 1000 <= nowMs) return null;
    return parsed;
  } catch {
    return null;
  }
}

const ID_ALPHABET = "0123456789abcdefghjkmnpqrstvwxyz";

/** URL-safe, roughly sortable ID with a short prefix (e.g. `ord_k3m9...`). */
export function newId(prefix: string, length = 16): string {
  const bytes = randomBytes(length);
  const time = BigInt(Date.now());
  let out = "";
  for (let i = 0; i < length; i++) {
    const b = bytes[i]!;
    // Mix timestamp bits into the first few characters for sortability.
    const mixed = i < 6 ? (b ^ Number((time >> BigInt((5 - i) * 5)) & 31n)) & 31 : b & 31;
    out += ID_ALPHABET[mixed];
  }
  return `${prefix}_${out}`;
}

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

export function randomDigits(length: number): string {
  let out = "";
  while (out.length < length) {
    out += String(Math.floor(Math.random() * 10));
  }
  return out;
}

export function sha256Hex(input: string): string {
  return createHash("sha256").update(input, "utf8").digest("hex");
}

export const DOWNLOAD_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60;
export const OAUTH_STATE_TTL_SECONDS = 10 * 60;
