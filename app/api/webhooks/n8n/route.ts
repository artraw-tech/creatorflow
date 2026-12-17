import { NextResponse } from "next/server";
import { apiError, HttpError, readJson } from "@/lib/auth/guard";
import { n8nInboundSchema } from "@/lib/validation/schemas";
import { verifyHmacSha256Hex, decryptString } from "@/lib/crypto";
import { getDefaultProfile } from "@/lib/data/profile";
import { getSetting } from "@/lib/data/settings";
import { getActiveIgAccounts } from "@/lib/data/automations";
import { captureLead, addLeadTags } from "@/lib/data/leads";
import { GraphApiClient } from "@/lib/instagram/api";
import { db } from "@/lib/db";
import { leads } from "@/lib/db/schema";
import { and, eq } from "drizzle-orm";
import { enforceRateLimit } from "@/lib/api/public";
import { normalizeEmail } from "@/lib/utils";

export const runtime = "nodejs";

/**
 * Inbound webhook from n8n (or any automation tool).
 * Verify header: X-CreatorFlow-Signature: sha256=<hex HMAC of raw body>.
 * Actions: send_dm (official Instagram Graph API), add_tag, capture_lead.
 */
export async function POST(request: Request) {
  try {
    enforceRateLimit(request, "n8n-inbound", 120, 60_000);
    const raw = await request.text();
    const profile = await getDefaultProfile();
    if (!profile) throw new HttpError(503, "No creator profile configured.");
    const secret = (await getSetting(profile.id, "n8n_shared_secret")).trim();
    if (!secret) throw new HttpError(503, "n8n shared secret is not configured.");
    const signature = request.headers.get("x-creatorflow-signature");
    if (!verifyHmacSha256Hex(raw, signature, secret)) {
      throw new HttpError(401, "Invalid webhook signature.");
    }
    let parsedRaw: unknown;
    try {
      parsedRaw = JSON.parse(raw);
    } catch {
      throw new HttpError(400, "Request body must be valid JSON.");
    }
    const body = n8nInboundSchema.parse(parsedRaw);

    if (body.action === "send_dm") {
      if (!body.igUserId || !body.text) throw new HttpError(422, "send_dm requires igUserId and text.");
      const accounts = await getActiveIgAccounts(profile.id);
      const account = accounts[0];
      if (!account) throw new HttpError(409, "No active Instagram account connected.");
      const client = new GraphApiClient({
        igUserId: account.igUserId,
        pageId: account.pageId,
        apiBase: account.apiBase,
        accessToken: decryptString(account.accessTokenEncrypted),
      });
      const result = await client.sendDm(body.igUserId, { text: body.text.slice(0, 1000) });
      if (!result.ok) throw new HttpError(502, result.error);
      return NextResponse.json({ ok: true, action: "send_dm", messageId: result.data.message_id ?? result.data.id ?? null });
    }

    if (body.action === "capture_lead") {
      if (!body.email && !body.phone && !body.igUserId) {
        throw new HttpError(422, "capture_lead requires email, phone or igUserId.");
      }
      const { lead, created } = await captureLead({
        profileId: profile.id,
        name: body.name,
        email: body.email,
        phone: body.phone,
        igUserId: body.igUserId ?? null,
        source: "dm",
        tags: ["n8n", ...(body.tags ?? [])],
      });
      return NextResponse.json({ ok: true, action: "capture_lead", leadId: lead.id, created });
    }

    // add_tag
    const tags = body.tags ?? [];
    if (tags.length === 0) throw new HttpError(422, "add_tag requires at least one tag.");
    let targetId: string | null = null;
    if (body.igUserId) {
      const rows = await db
        .select({ id: leads.id })
        .from(leads)
        .where(and(eq(leads.profileId, profile.id), eq(leads.igUserId, body.igUserId)))
        .limit(1);
      targetId = rows[0]?.id ?? null;
    }
    if (!targetId && body.email) {
      const rows = await db
        .select({ id: leads.id })
        .from(leads)
        .where(and(eq(leads.profileId, profile.id), eq(leads.email, normalizeEmail(body.email))))
        .limit(1);
      targetId = rows[0]?.id ?? null;
    }
    if (!targetId) throw new HttpError(404, "Lead not found for add_tag.");
    const updated = await addLeadTags(profile.id, targetId, tags);
    return NextResponse.json({ ok: true, action: "add_tag", leadId: updated?.id ?? targetId, tags: updated?.tagsJson ?? tags });
  } catch (error) {
    return apiError(error);
  }
}
