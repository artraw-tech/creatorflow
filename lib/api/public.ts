import { z } from "zod";
import { HttpError } from "@/lib/auth/guard";
import { clientIpFromHeaders, rateLimit } from "@/lib/rate-limit";
import { getDefaultProfile, getProfileByUsername } from "@/lib/data/profile";
import { deviceCategory, isValidEmail, isValidPhone } from "@/lib/utils";
import type { ProfileRow } from "@/lib/db/schema";
import { emailField } from "@/lib/validation/schemas";

/** Shared helpers for public (unauthenticated) API routes. */

export function requestIp(request: Request): string {
  return clientIpFromHeaders(request.headers);
}

export function enforceRateLimit(request: Request, bucket: string, limit: number, windowMs: number, keySuffix?: string): void {
  const ip = requestIp(request);
  const key = `${bucket}:${keySuffix ?? ip}`;
  const result = rateLimit(key, limit, windowMs);
  if (!result.ok) {
    throw new HttpError(429, `Too many requests. Please try again in ${result.retryAfterSeconds}s.`);
  }
}

export async function resolveProfileByHandle(username?: string | null): Promise<ProfileRow> {
  const handle = username?.trim().replace(/^@/, "");
  const profile = handle ? await getProfileByUsername(handle) : await getDefaultProfile();
  if (!profile) throw new HttpError(404, "Creator profile not found.");
  return profile;
}

export function requestDevice(request: Request): "mobile" | "tablet" | "desktop" {
  return deviceCategory(request.headers.get("user-agent"));
}

export function requestCountry(request: Request): string | null {
  return request.headers.get("cf-ipcountry")?.trim().slice(0, 8) || null;
}

export function normalizeOptionalEmail(value: string | null | undefined): string | null {
  const email = value?.trim().toLowerCase() ?? "";
  return email && isValidEmail(email) ? email : null;
}

export function optionalPhoneOrThrow(value: string | null | undefined, label = "phone number"): string | null {
  const phone = value?.trim();
  if (!phone) return null;
  if (!isValidPhone(phone)) throw new HttpError(422, `Enter a valid ${label} with country code.`);
  return phone;
}

export const orderLookupSchema = z.object({
  orderCode: z.string().trim().min(4).max(32),
  email: emailField,
});

export const dataDeletionRequestSchema = z.object({
  email: emailField,
  reason: z.string().trim().max(500).optional().or(z.literal("")),
  igUsername: z.string().trim().max(60).optional().or(z.literal("")),
});
