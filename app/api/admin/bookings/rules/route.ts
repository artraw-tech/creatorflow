import { NextResponse } from "next/server";
import { apiError, domain, readJson, requireAdminProfile } from "@/lib/auth/guard";
import { bookingRuleSchema } from "@/lib/validation/schemas";
import { saveBookingRule } from "@/lib/data/bookings";

export const runtime = "nodejs";

/** Create or update a weekly availability rule. */
export async function POST(request: Request) {
  try {
    const profile = await requireAdminProfile();
    const body = await readJson(request, bookingRuleSchema);
    const row = await domain(() => saveBookingRule(profile.id, {
      id: body.id || undefined,
      weekday: body.weekday,
      startTime: body.startTime,
      endTime: body.endTime,
      slotMinutes: body.slotMinutes,
      bufferMinutes: body.bufferMinutes,
      isActive: body.isActive,
    }));
    return NextResponse.json({ ok: true, rule: row });
  } catch (error) {
    return apiError(error);
  }
}
