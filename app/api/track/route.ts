import { NextResponse } from "next/server";
import { apiError, readJson } from "@/lib/auth/guard";
import { trackEventSchema } from "@/lib/validation/schemas";
import { recordAnalyticsEvent } from "@/lib/data/analytics";
import {
  enforceRateLimit,
  requestCountry,
  requestDevice,
  resolveProfileByHandle,
} from "@/lib/api/public";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    enforceRateLimit(request, "track", 90, 60_000);
    const body = await readJson(request, trackEventSchema);
    let profile;
    try {
      profile = await resolveProfileByHandle(body.profileUsername);
    } catch {
      return NextResponse.json({ ok: true, skipped: true });
    }
    await recordAnalyticsEvent({
      profileId: profile.id,
      eventType: body.eventType,
      refId: body.refId ?? null,
      referrer: body.referrer ?? null,
      utmSource: body.utmSource ?? null,
      utmMedium: body.utmMedium ?? null,
      utmCampaign: body.utmCampaign ?? null,
      deviceType: requestDevice(request),
      countryCode: requestCountry(request),
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
