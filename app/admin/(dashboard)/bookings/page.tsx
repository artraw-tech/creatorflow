import type { Metadata } from "next";
import {
  BookingsManager,
  type AdminBlackout,
  type AdminBooking,
  type AdminBookingRule,
} from "@/components/admin/BookingsManager";
import { getAdminProfile } from "@/lib/data/profile";
import { listBlackouts, listBookingRules, listBookings } from "@/lib/data/bookings";
import { siteConfig } from "@/lib/config";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Bookings" };

export default async function AdminBookingsPage() {
  const profile = await getAdminProfile();
  if (!profile) return null;

  const [ruleRows, blackoutRows, bookingRows] = await Promise.all([
    listBookingRules(profile.id),
    listBlackouts(profile.id),
    listBookings(profile.id, { limit: 300 }),
  ]);

  const rules: AdminBookingRule[] = ruleRows.map((row) => ({
    id: row.id,
    weekday: row.weekday,
    startTime: row.startTime,
    endTime: row.endTime,
    slotMinutes: row.slotMinutes,
    bufferMinutes: row.bufferMinutes,
    isActive: row.isActive,
  }));

  const blackouts: AdminBlackout[] = blackoutRows.map((row) => ({
    id: row.id,
    date: row.date,
    reason: row.reason,
  }));

  const bookings: AdminBooking[] = bookingRows.map((row) => ({
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    topic: row.topic,
    notes: row.notes,
    startUtc: row.startUtc.toISOString(),
    endUtc: row.endUtc.toISOString(),
    timezone: row.timezone,
    status: row.status,
    meetingUrl: row.meetingUrl,
    createdAt: row.createdAt.toISOString(),
  }));

  return (
    <BookingsManager
      rules={rules}
      blackouts={blackouts}
      bookings={bookings}
      bookingUrl={`${siteConfig.url}/book`}
    />
  );
}
