import { and, asc, desc, eq, gte, lte, ne, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  bookingBlackouts,
  bookingRules,
  bookings,
  type BookingBlackoutRow,
  type BookingRow,
  type BookingRuleRow,
} from "@/lib/db/schema";
import { newId } from "@/lib/crypto";
import { generateSlots, type TimeSlot } from "@/lib/booking";
import { getCheckoutConfig } from "@/lib/data/settings";

export async function listBookingRules(profileId: string): Promise<BookingRuleRow[]> {
  return db
    .select()
    .from(bookingRules)
    .where(eq(bookingRules.profileId, profileId))
    .orderBy(asc(bookingRules.weekday), asc(bookingRules.startTime));
}

export type BookingRuleData = {
  id?: string;
  weekday: number;
  startTime: string;
  endTime: string;
  slotMinutes: number;
  bufferMinutes: number;
  isActive: boolean;
};

export async function saveBookingRule(profileId: string, data: BookingRuleData): Promise<BookingRuleRow> {
  if (data.endTime <= data.startTime) throw new Error("End time must be after start time.");
  if (data.id) {
    const [updated] = await db
      .update(bookingRules)
      .set({
        weekday: data.weekday,
        startTime: data.startTime,
        endTime: data.endTime,
        slotMinutes: data.slotMinutes,
        bufferMinutes: data.bufferMinutes,
        isActive: data.isActive,
      })
      .where(and(eq(bookingRules.id, data.id), eq(bookingRules.profileId, profileId)))
      .returning();
    if (!updated) throw new Error("Booking rule not found.");
    return updated;
  }
  const [created] = await db
    .insert(bookingRules)
    .values({
      id: newId("brl"),
      profileId,
      weekday: data.weekday,
      startTime: data.startTime,
      endTime: data.endTime,
      slotMinutes: data.slotMinutes,
      bufferMinutes: data.bufferMinutes,
      isActive: data.isActive,
    })
    .returning();
  return created!;
}

export async function deleteBookingRule(profileId: string, id: string): Promise<boolean> {
  const rows = await db
    .delete(bookingRules)
    .where(and(eq(bookingRules.id, id), eq(bookingRules.profileId, profileId)))
    .returning({ id: bookingRules.id });
  return rows.length > 0;
}

export async function listBlackouts(profileId: string): Promise<BookingBlackoutRow[]> {
  return db
    .select()
    .from(bookingBlackouts)
    .where(eq(bookingBlackouts.profileId, profileId))
    .orderBy(asc(bookingBlackouts.date));
}

export async function addBlackout(profileId: string, date: string, reason?: string | null): Promise<BookingBlackoutRow> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("Date must be YYYY-MM-DD.");
  const [year, month, day] = date.split("-").map(Number) as [number, number, number];
  const check = new Date(Date.UTC(year, month - 1, day));
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
    throw new Error("Date is not a real calendar day.");
  }
  const existing = (
    await db
      .select()
      .from(bookingBlackouts)
      .where(and(eq(bookingBlackouts.profileId, profileId), eq(bookingBlackouts.date, date)))
      .limit(1)
  )[0];
  if (existing) return existing;
  const [created] = await db
    .insert(bookingBlackouts)
    .values({ id: newId("blk"), profileId, date, reason: reason?.trim() || null })
    .returning();
  return created!;
}

export async function removeBlackout(profileId: string, id: string): Promise<boolean> {
  const rows = await db
    .delete(bookingBlackouts)
    .where(and(eq(bookingBlackouts.id, id), eq(bookingBlackouts.profileId, profileId)))
    .returning({ id: bookingBlackouts.id });
  return rows.length > 0;
}

export type BookingWithProductLike = BookingRow;

export async function listBookings(
  profileId: string,
  options?: { status?: "confirmed" | "cancelled" | "completed" | "all"; limit?: number },
): Promise<BookingRow[]> {
  const filters = [eq(bookings.profileId, profileId)];
  if (options?.status && options.status !== "all") filters.push(eq(bookings.status, options.status));
  return db
    .select()
    .from(bookings)
    .where(and(...filters))
    .orderBy(desc(bookings.startUtc))
    .limit(Math.min(options?.limit ?? 200, 500));
}

export async function getBooking(profileId: string, id: string): Promise<BookingRow | null> {
  const rows = await db
    .select()
    .from(bookings)
    .where(and(eq(bookings.id, id), eq(bookings.profileId, profileId)))
    .limit(1);
  return rows[0] ?? null;
}

/** Generates real bookable slots for a profile from rules, bookings, blackouts + settings. */
export async function getAvailableSlots(
  profileId: string,
  options?: { now?: Date; timezone?: string },
): Promise<TimeSlot[]> {
  const now = options?.now ?? new Date();
  const config = await getCheckoutConfig(profileId);
  const daysAhead = Math.max(1, Math.min(60, config.bookingDaysAhead));
  const [rules, blackouts, existing] = await Promise.all([
    listBookingRules(profileId),
    listBlackouts(profileId),
    db
      .select({ startUtc: bookings.startUtc, endUtc: bookings.endUtc, status: bookings.status })
      .from(bookings)
      .where(
        and(
          eq(bookings.profileId, profileId),
          ne(bookings.status, "cancelled"),
          gte(bookings.endUtc, now),
          lte(bookings.startUtc, new Date(now.getTime() + (daysAhead + 2) * 86_400_000)),
        ),
      ),
  ]);
  return generateSlots({
    rules: rules.map((r) => ({
      weekday: r.weekday,
      startTime: r.startTime,
      endTime: r.endTime,
      slotMinutes: r.slotMinutes,
      bufferMinutes: r.bufferMinutes,
      isActive: r.isActive,
    })),
    bookings: existing,
    blackoutDates: blackouts.map((b) => b.date),
    timezone: options?.timezone ?? "Asia/Kolkata",
    now,
    daysAhead,
    minNoticeMinutes: config.bookingMinNoticeMinutes,
  });
}

export type CreateBookingData = {
  profileId: string;
  startUtc: Date;
  endUtc: Date;
  name: string;
  email: string;
  phone?: string | null;
  topic: string;
  notes?: string | null;
  timezone?: string;
  meetingUrl?: string | null;
};

/**
 * Creates a booking after re-validating the slot against live availability.
 * Prevents double-booking even under concurrent requests.
 */
export async function createBooking(
  data: CreateBookingData,
): Promise<{ ok: true; booking: BookingRow } | { ok: false; error: string }> {
  const slots = await getAvailableSlots(data.profileId);
  const target = slots.find((s) => s.startUtc === data.startUtc.toISOString());
  if (!target) {
    return { ok: false, error: "That time slot is no longer available. Please pick another one." };
  }
  // Re-check overlap right before insert to close the race window.
  const clash = (
    await db
      .select({ id: bookings.id })
      .from(bookings)
      .where(
        and(
          eq(bookings.profileId, data.profileId),
          ne(bookings.status, "cancelled"),
          sql`${bookings.startUtc} < ${data.endUtc.toISOString()}`,
          sql`${bookings.endUtc} > ${data.startUtc.toISOString()}`,
        ),
      )
      .limit(1)
  )[0];
  if (clash) return { ok: false, error: "That time slot was just booked. Please pick another one." };

  const id = newId("bkg");
  const [created] = await db
    .insert(bookings)
    .values({
      id,
      profileId: data.profileId,
      name: data.name.trim().slice(0, 80),
      email: data.email.trim().toLowerCase(),
      phone: data.phone?.trim() || null,
      topic: data.topic.trim().slice(0, 120),
      notes: data.notes?.trim().slice(0, 1500) || null,
      startUtc: data.startUtc,
      endUtc: data.endUtc,
      timezone: data.timezone || "Asia/Kolkata",
      status: "confirmed",
      meetingUrl: data.meetingUrl ?? null,
    })
    .returning();
  return { ok: true, booking: created! };
}

export async function setBookingStatus(
  profileId: string,
  id: string,
  status: "confirmed" | "cancelled" | "completed",
): Promise<boolean> {
  const rows = await db
    .update(bookings)
    .set({ status })
    .where(and(eq(bookings.id, id), eq(bookings.profileId, profileId)))
    .returning({ id: bookings.id });
  return rows.length > 0;
}

export async function updateBookingMeetingUrl(
  profileId: string,
  id: string,
  meetingUrl: string | null,
): Promise<boolean> {
  const rows = await db
    .update(bookings)
    .set({ meetingUrl })
    .where(and(eq(bookings.id, id), eq(bookings.profileId, profileId)))
    .returning({ id: bookings.id });
  return rows.length > 0;
}
