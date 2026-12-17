import { NextResponse } from "next/server";
import { safeEqual } from "@/lib/crypto";
import { runQueue } from "@/lib/automation/processor";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Queue tick endpoint for cron (GitHub Actions / cron-job.org / Cloudflare).
 * Auth: Authorization: Bearer <CRON_SECRET>
 */
async function handle(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return NextResponse.json({ ok: false, error: "CRON_SECRET is not configured." }, { status: 503 });
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token || !safeEqual(token, secret)) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }
  const summary = await runQueue();
  return NextResponse.json({ ok: true, ...summary });
}

export async function GET(request: Request) {
  try {
    return await handle(request);
  } catch (error) {
    console.error("[cron/process-queue] failed:", error instanceof Error ? error.message : error);
    return NextResponse.json({ ok: false, error: "Queue processing failed." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  return GET(request);
}
