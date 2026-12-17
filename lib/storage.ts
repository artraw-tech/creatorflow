import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { siteConfig } from "@/lib/config";

/**
 * Cloudflare R2 (S3-compatible) storage adapter.
 * Free tier: 10 GB storage, zero egress fees. When R2 is not configured,
 * products should use external_url or text_secret delivery instead.
 */

export function isR2Configured(): boolean {
  return Boolean(
    process.env.R2_ACCOUNT_ID?.trim() &&
      process.env.R2_ACCESS_KEY_ID?.trim() &&
      process.env.R2_SECRET_ACCESS_KEY?.trim() &&
      process.env.R2_BUCKET?.trim(),
  );
}

function bucket(): string {
  const value = process.env.R2_BUCKET?.trim();
  if (!value) throw new Error("R2_BUCKET is not configured.");
  return value;
}

function endpoint(): string {
  const explicit = process.env.R2_ENDPOINT?.trim();
  if (explicit) return explicit.replace(/\/$/, "");
  const account = process.env.R2_ACCOUNT_ID?.trim();
  if (!account) throw new Error("R2_ACCOUNT_ID is not configured.");
  return `https://${account}.r2.cloudflarestorage.com`;
}

let cachedClient: { signature: string; client: S3Client } | null = null;

function getClient(): S3Client {
  const signature = `${endpoint()}|${process.env.R2_ACCESS_KEY_ID ?? ""}`;
  if (cachedClient && cachedClient.signature === signature) return cachedClient.client;
  const client = new S3Client({
    region: "auto",
    endpoint: endpoint(),
    forcePathStyle: true,
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID?.trim() ?? "",
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY?.trim() ?? "",
    },
  });
  cachedClient = { signature, client };
  return client;
}

/** Sanitize an object key: no traversal, no leading slash, safe characters. */
export function normalizeObjectKey(input: string): string {
  const cleaned = input
    .replace(/\\/g, "/")
    .split("/")
    .filter((part) => part && part !== "." && part !== "..")
    .join("/")
    .replace(/[^a-zA-Z0-9._/-]/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 240);
  if (!cleaned) throw new Error("Invalid file key.");
  return cleaned;
}

export async function uploadToR2(input: {
  key: string;
  body: Buffer | Uint8Array;
  contentType: string;
  cacheControl?: string;
}): Promise<{ key: string; size: number }> {
  if (!isR2Configured()) throw new Error("Cloudflare R2 is not configured.");
  const key = normalizeObjectKey(input.key);
  await getClient().send(
    new PutObjectCommand({
      Bucket: bucket(),
      Key: key,
      Body: input.body,
      ContentType: input.contentType,
      CacheControl: input.cacheControl ?? "private, max-age=0",
    }),
  );
  return { key, size: input.body.byteLength };
}

export async function deleteFromR2(key: string): Promise<void> {
  if (!isR2Configured()) return;
  await getClient().send(new DeleteObjectCommand({ Bucket: bucket(), Key: normalizeObjectKey(key) }));
}

/**
 * Expiring signed GET URL. `filename` adds a Content-Disposition attachment
 * so buyers get a nicely named file.
 */
export async function getSignedR2Url(
  key: string,
  options?: { expiresInSeconds?: number; filename?: string },
): Promise<string> {
  if (!isR2Configured()) throw new Error("Cloudflare R2 is not configured.");
  const expiresIn = Math.max(60, Math.min(7 * 24 * 3600, options?.expiresInSeconds ?? 900));
  const command = new GetObjectCommand({
    Bucket: bucket(),
    Key: normalizeObjectKey(key),
    ResponseContentDisposition: options?.filename
      ? `attachment; filename="${options.filename.replace(/["\\\r\n]/g, "_")}"`
      : undefined,
  });
  return getSignedUrl(getClient(), command, { expiresIn });
}

/** Optional public URL for images/covers when an R2 custom domain is set. */
export function r2PublicUrl(key: string): string | null {
  const base = process.env.R2_PUBLIC_BASE_URL?.trim();
  if (!base) return null;
  return `${base.replace(/\/$/, "")}/${normalizeObjectKey(key)
    .split("/")
    .map(encodeURIComponent)
    .join("/")}`;
}

export const UPLOAD_LIMITS = {
  maxBytes: 25 * 1024 * 1024,
  allowedMime: [
    "application/pdf",
    "application/zip",
    "application/x-zip-compressed",
    "application/epub+zip",
    "application/octet-stream",
    "application/vnd.android.package-archive",
    "image/png",
    "image/jpeg",
    "image/webp",
    "image/gif",
    "audio/mpeg",
    "audio/mp4",
    "video/mp4",
    "text/plain",
    "text/markdown",
  ] as string[],
};

/** Build the public download landing URL for an order token. */
export function downloadPageUrl(token: string): string {
  return `${siteConfig.url}/download/${encodeURIComponent(token)}`;
}
