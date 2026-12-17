import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError, domain, readJson, requireAdminProfile } from "@/lib/auth/guard";
import { addBlackout } from "@/lib/data/bookings";

export const runtime = "nodejs";

const blackoutSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD"),
  reason: z.string().trim().max(120).optional().or(z.literal("")),
});

export async function POST(request: Request) {
  try {
    const profile = await requireAdminProfile();
    const body = await readJson(request, blackoutSchema);
    const row = await domain(() => addBlackout(profile.id, body.date, body.reason || null));
    return NextResponse.json({ ok: true, blackout: row });
  } catch (error) {
    return apiError(error);
  }
}
