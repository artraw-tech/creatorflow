import { NextResponse } from "next/server";
import { apiError, HttpError, readJson } from "@/lib/auth/guard";
import { leadCaptureSchema } from "@/lib/validation/schemas";
import { verifyTurnstile } from "@/lib/turnstile";
import { captureLead } from "@/lib/data/leads";
import { recordAnalyticsEvent } from "@/lib/data/analytics";
import { sendN8nEvent } from "@/lib/n8n";
import { isValidEmail, isValidPhone } from "@/lib/utils";
import {
  enforceRateLimit,
  requestCountry,
  requestDevice,
  requestIp,
  resolveProfileByHandle,
} from "@/lib/api/public";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    enforceRateLimit(request, "leads", 12, 60_000);
    const body = await readJson(request, leadCaptureSchema);
    const turnstile = await verifyTurnstile(body.turnstileToken, requestIp(request));
    if (!turnstile.ok) throw new HttpError(403, turnstile.error ?? "Verification failed.");
    const profile = await resolveProfileByHandle(body.profileUsername);

    const wantsEmail = body.collect === "email" || body.collect === "both";
    const wantsPhone = body.collect === "phone" || body.collect === "both";
    const email = body.email?.trim().toLowerCase() ?? "";
    const phone = body.phone?.trim() ?? "";
    if (wantsEmail && !isValidEmail(email)) throw new HttpError(422, "Enter a valid email address.");
    if (wantsPhone && !isValidPhone(phone)) throw new HttpError(422, "Enter a valid WhatsApp number with country code.");
    if (!email && !phone) throw new HttpError(422, "Enter your email or WhatsApp number.");

    const { lead, created } = await captureLead({
      profileId: profile.id,
      name: body.name,
      email: email || null,
      phone: phone || null,
      source: body.source,
      sourceRefId: body.sourceRefId ?? null,
      tags: ["bio-lead", ...(body.tags ?? [])],
    });

    await recordAnalyticsEvent({
      profileId: profile.id,
      eventType: "lead_submit",
      refId: body.sourceRefId ?? "lead-form",
      deviceType: requestDevice(request),
      countryCode: requestCountry(request),
    });

    void sendN8nEvent(profile.id, "lead.created", {
      leadId: lead.id,
      name: lead.name,
      email: lead.email,
      phone: lead.phone,
      source: lead.source,
      sourceRefId: lead.sourceRefId,
      tags: lead.tagsJson,
      created,
    }).catch(() => undefined);

    return NextResponse.json({ ok: true, id: lead.id, created });
  } catch (error) {
    return apiError(error);
  }
}
