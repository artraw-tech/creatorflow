import { NextResponse } from "next/server";
import { apiError, HttpError, readJson } from "@/lib/auth/guard";
import { bookingCreateSchema } from "@/lib/validation/schemas";
import { verifyTurnstile } from "@/lib/turnstile";
import { getDefaultProfile } from "@/lib/data/profile";
import { createBooking, getAvailableSlots, updateBookingMeetingUrl } from "@/lib/data/bookings";
import { getCheckoutConfig } from "@/lib/data/settings";
import { buildMeetingUrl } from "@/lib/booking";
import { sendBookingConfirmationEmail, notifyAdmin } from "@/lib/email";
import { captureLead } from "@/lib/data/leads";
import { recordAnalyticsEvent } from "@/lib/data/analytics";
import { sendN8nEvent } from "@/lib/n8n";
import { isValidPhone } from "@/lib/utils";
import { enforceRateLimit, requestIp } from "@/lib/api/public";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    enforceRateLimit(request, "bookings", 10, 60_000);
    const body = await readJson(request, bookingCreateSchema);
    const turnstile = await verifyTurnstile(body.turnstileToken, requestIp(request));
    if (!turnstile.ok) throw new HttpError(403, turnstile.error ?? "Verification failed.");

    const profile = await getDefaultProfile();
    if (!profile) throw new HttpError(503, "Booking is not configured yet.");

    const phone = body.phone?.trim() ?? "";
    if (phone && !isValidPhone(phone)) throw new HttpError(422, "Enter a valid WhatsApp number with country code.");

    const wanted = new Date(body.slotStartUtc).toISOString();
    const slots = await getAvailableSlots(profile.id);
    const slot = slots.find((s) => s.startUtc === wanted);
    if (!slot) throw new HttpError(409, "That time slot is no longer available. Please pick another one.");

    const created = await createBooking({
      profileId: profile.id,
      startUtc: new Date(slot.startUtc),
      endUtc: new Date(slot.endUtc),
      name: body.name,
      email: body.email,
      phone: phone || null,
      topic: body.topic,
      notes: body.notes || null,
      timezone: "Asia/Kolkata",
    });
    if (!created.ok) throw new HttpError(409, created.error);

    const config = await getCheckoutConfig(profile.id);
    const meetingUrl = buildMeetingUrl(created.booking.id, config.bookingMeetingTemplate);
    await updateBookingMeetingUrl(profile.id, created.booking.id, meetingUrl);

    const emailResult = await sendBookingConfirmationEmail({
      to: created.booking.email,
      name: created.booking.name,
      topic: created.booking.topic,
      startUtc: created.booking.startUtc,
      timezone: created.booking.timezone,
      meetingUrl,
      bookingId: created.booking.id,
    });

    await captureLead({
      profileId: profile.id,
      name: created.booking.name,
      email: created.booking.email,
      phone: created.booking.phone,
      source: "booking",
      sourceRefId: created.booking.id,
      tags: ["booking"],
    });
    await recordAnalyticsEvent({
      profileId: profile.id,
      eventType: "booking_created",
      refId: created.booking.id,
    });

    void notifyAdmin(
      "New 1:1 booking",
      `Topic: ${created.booking.topic}\nWhen: ${slot.startUtc}\nWith: ${created.booking.name} <${created.booking.email}>\nJoin: ${meetingUrl}`,
    ).catch(() => undefined);
    void sendN8nEvent(profile.id, "booking.created", {
      bookingId: created.booking.id,
      name: created.booking.name,
      email: created.booking.email,
      phone: created.booking.phone,
      topic: created.booking.topic,
      startUtc: slot.startUtc,
      endUtc: slot.endUtc,
      meetingUrl,
    }).catch(() => undefined);

    return NextResponse.json({
      ok: true,
      booking: {
        id: created.booking.id,
        startUtc: created.booking.startUtc.toISOString(),
        endUtc: created.booking.endUtc.toISOString(),
        meetingUrl,
        emailSent: emailResult.ok,
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
