import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { dataDeletionRequests } from "@/lib/db/schema";
import { apiError, readJson } from "@/lib/auth/guard";
import { newId, randomDigits } from "@/lib/crypto";
import { dataDeletionRequestSchema, enforceRateLimit } from "@/lib/api/public";
import { notifyAdmin } from "@/lib/email";

export const runtime = "nodejs";

/** Public data-deletion request form (in addition to Meta's signed_request callback). */
export async function POST(request: Request) {
  try {
    enforceRateLimit(request, "data-deletion", 6, 60_000);
    const body = await readJson(request, dataDeletionRequestSchema);
    const confirmationCode = `CFD-${Date.now().toString(36).toUpperCase()}-${randomDigits(4)}`;
    await db.insert(dataDeletionRequests).values({
      id: newId("ddr"),
      confirmationCode,
      email: body.email,
      igUserId: null,
      source: "web_form",
      detailsJson: {
        reason: body.reason || null,
        igUsername: body.igUsername || null,
      },
    });
    void notifyAdmin(
      "Data deletion request",
      `Email: ${body.email}\nInstagram: ${body.igUsername || "—"}\nReason: ${body.reason || "—"}\nConfirmation: ${confirmationCode}`,
    ).catch(() => undefined);
    return NextResponse.json({ ok: true, confirmationCode });
  } catch (error) {
    return apiError(error);
  }
}
