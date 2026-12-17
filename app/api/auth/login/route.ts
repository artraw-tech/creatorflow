import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { verifyPassword } from "@/lib/auth/password";
import { setSessionCookie } from "@/lib/auth/session";
import { apiError, HttpError, readJson } from "@/lib/auth/guard";
import { loginSchema } from "@/lib/validation/schemas";
import { enforceRateLimit } from "@/lib/api/public";
import { safeRedirectPath } from "@/lib/utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    enforceRateLimit(request, "admin-login", 8, 5 * 60_000);
    const body = await readJson(request, loginSchema);
    const [user] = await db.select().from(users).where(eq(users.email, body.email)).limit(1);
    // Always run a verification-shaped path to keep timing consistent.
    const stored = user?.passwordHash ?? "scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA$AAAA";
    const valid = await verifyPassword(body.password, stored);
    if (!user || !valid) throw new HttpError(401, "Invalid email or password.");

    await setSessionCookie({ id: user.id, email: user.email, role: user.role });
    return NextResponse.json({ ok: true, redirect: safeRedirectPath(body.next, "/admin") });
  } catch (error) {
    return apiError(error);
  }
}
