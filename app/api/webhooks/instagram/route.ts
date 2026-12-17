import { after, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { webhookEvents } from "@/lib/db/schema";
import { newId } from "@/lib/crypto";
import { parseInstagramWebhook } from "@/lib/instagram/webhook";
import { verifyMetaSubscription, verifyMetaWebhookSignature } from "@/lib/automation/signature";
import { processNewestWebhookEvent } from "@/lib/automation/processor";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Meta webhook verification (hub.challenge). */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const result = verifyMetaSubscription({
    mode: url.searchParams.get("hub.mode"),
    token: url.searchParams.get("hub.verify_token"),
    challenge: url.searchParams.get("hub.challenge"),
  });
  if (!result.ok || !result.challenge) {
    return new NextResponse(result.reason ?? "Forbidden", { status: 403 });
  }
  return new NextResponse(result.challenge, {
    status: 200,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}

/**
 * Official Instagram webhook receiver.
 * 1. Reads the RAW body before parsing (signature is over the exact bytes).
 * 2. Verifies X-Hub-Signature-256 with timingSafeEqual.
 * 3. Stores events idempotently (unique external_event_id).
 * 4. ACKs fast with 200 and processes asynchronously via after().
 */
export async function POST(request: Request) {
  const raw = await request.text();
  const signature = request.headers.get("x-hub-signature-256");
  if (!verifyMetaWebhookSignature(raw, signature)) {
    return NextResponse.json({ ok: false, error: "Invalid webhook signature." }, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON payload." }, { status: 400 });
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return NextResponse.json({ ok: false, error: "Unexpected payload." }, { status: 400 });
  }

  const events = parseInstagramWebhook(payload).filter((event) => event.kind !== "unsupported");
  const queuedIds: string[] = [];
  for (const event of events) {
    try {
      const inserted = await db
        .insert(webhookEvents)
        .values({
          id: newId("whe"),
          provider: "instagram",
          externalEventId: event.externalEventId,
          payloadJson: payload as Record<string, unknown>,
          signatureValid: true,
          processStatus: "pending",
        })
        .onConflictDoNothing({ target: webhookEvents.externalEventId })
        .returning({ id: webhookEvents.id });
      if (inserted[0]) queuedIds.push(inserted[0].id);
    } catch (error) {
      console.error("[webhook/instagram] failed to persist event:", error instanceof Error ? error.message : error);
    }
  }

  if (queuedIds.length > 0) {
    after(async () => {
      for (const id of queuedIds) {
        try {
          await processNewestWebhookEvent(id);
        } catch (error) {
          console.error("[webhook/instagram] background processing failed:", error instanceof Error ? error.message : error);
        }
      }
    });
  }

  return NextResponse.json({ ok: true, received: events.length, queued: queuedIds.length });
}
