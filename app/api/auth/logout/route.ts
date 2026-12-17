import { NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth/session";
import { siteConfig } from "@/lib/config";

export const runtime = "nodejs";

export async function POST() {
  const response = NextResponse.redirect(new URL("/admin/login", siteConfig.url), { status: 303 });
  response.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return response;
}
