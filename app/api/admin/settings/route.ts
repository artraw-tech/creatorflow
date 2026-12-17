import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError, HttpError, readJson, requireAdminProfile } from "@/lib/auth/guard";
import { setSettings, getSettingsForAdmin } from "@/lib/data/settings";
import { removeIgAccount } from "@/lib/data/automations";
import { manualTokenSchema, SLUG_REGEX } from "@/lib/validation/schemas";
import { verifyManualToken } from "@/lib/instagram/oauth";
import { upsertIgAccount } from "@/lib/data/automations";

export const runtime = "nodejs";

const saveSchema = z.object({
  values: z.record(z.string(), z.string().max(4000)).default({}),
  secrets: z.record(z.string(), z.string().max(4000)).optional(),
});

/** Save non-secret settings and (only when provided) replace secrets. */
export async function PUT(request: Request) {
  try {
    const profile = await requireAdminProfile();
    const body = await readJson(request, saveSchema);
    const values = body.values ?? {};
    // Validate select-ish fields loosely; env-backed free text stays flexible.
    if (values.upi_id && !/^[a-zA-Z0-9._-]{2,}@[a-zA-Z][a-zA-Z0-9]{1,}$/.test(values.upi_id.trim())) {
      throw new HttpError(422, "UPI ID should look like name@bank (e.g. yourname@okhdfcbank).");
    }
    if (values.whatsapp_number) {
      const digits = values.whatsapp_number.replace(/\D/g, "");
      if (digits.length < 10 || digits.length > 15) throw new HttpError(422, "WhatsApp number must include country code (10–15 digits).");
    }
    if (values.ai_provider && !["none", "gemini", "groq", "openrouter", "nvidia"].includes(values.ai_provider.trim())) {
      throw new HttpError(422, "Unknown AI provider.");
    }
    for (const key of ["booking_min_notice_minutes", "booking_days_ahead"] as const) {
      if (values[key] && !/^\d+$/.test(values[key].trim())) throw new HttpError(422, `${key} must be a whole number.`);
    }
    if (values.n8n_webhook_url && values.n8n_webhook_url.trim()) {
      let parsed: URL;
      try {
        parsed = new URL(values.n8n_webhook_url.trim());
      } catch {
        throw new HttpError(422, "n8n webhook URL must be a valid https URL.");
      }
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") throw new HttpError(422, "n8n webhook URL must use http(s).");
    }
    const patch: Record<string, string> = {};
    for (const [k, v] of Object.entries(values)) patch[k] = v;
    if (body.secrets) for (const [k, v] of Object.entries(body.secrets)) patch[k] = v;
    await setSettings(profile.id, patch);
    const view = await getSettingsForAdmin(profile.id);
    return NextResponse.json({ ok: true, ...view });
  } catch (error) {
    return apiError(error);
  }
}

const actionSchema = z.discriminatedUnion("action", [
  manualTokenSchema.extend({ action: z.literal("manual_token") }),
  z.object({ action: z.literal("disconnect"), accountId: z.string().min(1).max(64) }),
]);

/** Account actions: connect via verified manual token, or disconnect an IG account. */
export async function POST(request: Request) {
  try {
    const profile = await requireAdminProfile();
    const body = await readJson(request, actionSchema);

    if (body.action === "disconnect") {
      const removed = await removeIgAccount(profile.id, body.accountId);
      if (!removed) throw new HttpError(404, "Instagram account not found.");
      return NextResponse.json({ ok: true });
    }

    const verified = await verifyManualToken({
      igUserId: body.igUserId,
      apiBase: body.apiBase,
      accessToken: body.accessToken,
      pageId: body.pageId || null,
    });
    if (!verified.ok) throw new HttpError(422, verified.error);

    let expires: Date | null = null;
    if (body.tokenExpiresAt) {
      const parsed = new Date(body.tokenExpiresAt);
      if (!Number.isNaN(parsed.getTime())) expires = parsed;
    }
    const username = verified.username || body.igUsername?.replace(/^@/, "") || body.igUserId;
    if (!SLUG_REGEX.test(username.toLowerCase().replace(/[^a-z0-9-]/g, "-")) && !username) {
      throw new HttpError(422, "Could not resolve an Instagram username.");
    }
    const account = await upsertIgAccount({
      profileId: profile.id,
      igUserId: body.igUserId,
      igUsername: username,
      apiBase: body.apiBase,
      accessToken: body.accessToken,
      tokenExpiresAt: expires,
      pageId: body.pageId || null,
    });
    return NextResponse.json({ ok: true, account: { id: account.id, igUserId: account.igUserId, igUsername: account.igUsername } });
  } catch (error) {
    return apiError(error);
  }
}
