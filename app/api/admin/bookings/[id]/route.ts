import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError, HttpError, readJson, requireAdminProfile } from "@/lib/auth/guard";
import { setBookingStatus, updateBookingMeetingUrl } from "@/lib/data/bookings";

export const runtime = "nodejs";

const patchSchema = z.object({
  status: z.enum(["confirmed", "cancelled", "completed"]).optional(),
  meetingUrl: z.string().trim().max(1000).optional().nullable(),
});

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const profile = await requireAdminProfile();
    const { id } = await context.params;
    const body = await readJson(request, patchSchema);
    if (body.status) {
      const ok = await setBookingStatus(profile.id, id, body.status);
      if (!ok) throw new HttpError(404, "Booking not found.");
    }
    if (body.meetingUrl !== undefined) {
      const ok = await updateBookingMeetingUrl(profile.id, id, body.meetingUrl?.trim() || null);
      if (!ok) throw new HttpError(404, "Booking not found.");
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
