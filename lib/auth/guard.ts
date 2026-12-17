import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";
import { getSession, type SessionUser } from "@/lib/auth/session";
import { getAdminProfile } from "@/lib/data/profile";
import type { ProfileRow } from "@/lib/db/schema";

export class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "HttpError";
    this.status = status;
  }
}

/** Throws HttpError(401) when there is no valid admin session. */
export async function requireAdmin(): Promise<SessionUser> {
  const session = await getSession();
  if (!session) throw new HttpError(401, "You need to sign in as admin.");
  return session;
}

/** Requires an admin session and returns the managed creator profile. */
export async function requireAdminProfile(): Promise<ProfileRow> {
  await requireAdmin();
  const profile = await getAdminProfile();
  if (!profile) throw new HttpError(404, "No creator profile exists yet. Run `npm run db:seed` first.");
  return profile;
}

/** Standard JSON error envelope for API routes. */
export function apiError(error: unknown): NextResponse {
  if (error instanceof HttpError) {
    return NextResponse.json({ ok: false, error: error.message }, { status: error.status });
  }
  if (error instanceof ZodError) {
    const issue = error.issues[0];
    const path = issue?.path?.length ? `${issue.path.join(".")}: ` : "";
    return NextResponse.json({ ok: false, error: `${path}${issue?.message ?? "Invalid input."}` }, { status: 422 });
  }
  const message = error instanceof Error ? error.message : "Something went wrong.";
  console.error("[api] unhandled error:", error);
  return NextResponse.json({ ok: false, error: message }, { status: 500 });
}

const NOT_FOUND_RE = /\bnot found\b/i;
const CONFLICT_RE = /\balready (taken|in use|exists)\b/i;

/**
 * Runs a domain/data function and converts plain `Error`s it throws for
 * validation or missing rows into proper 4xx HttpErrors (instead of 500s).
 */
export async function domain<T>(fn: () => Promise<T>, fallbackStatus = 422): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    if (error instanceof HttpError || error instanceof ZodError) throw error;
    if (error instanceof Error) {
      const status = NOT_FOUND_RE.test(error.message)
        ? 404
        : CONFLICT_RE.test(error.message)
          ? 409
          : fallbackStatus;
      throw new HttpError(status, error.message);
    }
    throw error;
  }
}

/** Parses and validates a JSON request body. Throws HttpError(400) on malformed JSON. */
export async function readJson<T>(request: Request, schema: ZodType<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    throw new HttpError(400, "Request body must be valid JSON.");
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const path = issue?.path?.length ? `${issue.path.join(".")}: ` : "";
    throw new HttpError(422, `${path}${issue?.message ?? "Invalid input."}`);
  }
  return parsed.data;
}

export function jsonOk<T extends Record<string, unknown>>(data: T, init?: ResponseInit): NextResponse {
  return NextResponse.json({ ok: true, ...data }, init);
}
