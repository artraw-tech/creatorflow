import { NextResponse } from "next/server";
import { apiError, HttpError, readJson, requireAdminProfile } from "@/lib/auth/guard";
import { shortLinkSchema } from "@/lib/validation/schemas";
import { upsertShortLink } from "@/lib/data/links";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const profile = await requireAdminProfile();
    const input = await readJson(request, shortLinkSchema);
    const { link, error } = await upsertShortLink({
      profileId: profile.id,
      id: input.id,
      slug: input.slug,
      targetUrl: input.targetUrl,
      title: input.title || null,
      utmSource: input.utmSource || null,
      utmMedium: input.utmMedium || null,
      utmCampaign: input.utmCampaign || null,
      isActive: input.isActive,
    });
    if (!link) throw new HttpError(409, error ?? "Could not save this link.");
    return NextResponse.json({ ok: true, id: link.id, slug: link.slug });
  } catch (error) {
    return apiError(error);
  }
}
