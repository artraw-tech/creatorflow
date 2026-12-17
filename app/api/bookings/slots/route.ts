import { NextResponse } from "next/server";
import { apiError } from "@/lib/auth/guard";
import { getDefaultProfile } from "@/lib/data/profile";
import { getAvailableSlots } from "@/lib/data/bookings";
import { enforceRateLimit } from "@/lib/api/public";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    enforceRateLimit(request, "booking-slots", 60, 60_000);
    const profile = await getDefaultProfile();
    if (!profile) return NextResponse.json({ ok: true, slots: [] });
    const slots = await getAvailableSlots(profile.id);
    return NextResponse.json({
      ok: true,
      slots: slots.map((s) => ({ startUtc: s.startUtc, endUtc: s.endUtc, date: s.date, timeLabel: s.timeLabel })),
    });
  } catch (error) {
    return apiError(error);
  }
}
