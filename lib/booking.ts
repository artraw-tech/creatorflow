import { addDays, format } from "date-fns";
import { formatInTimeZone, fromZonedTime } from "date-fns-tz";

export type BookingRuleInput = {
  weekday: number; // 0 = Sunday … 6 = Saturday
  startTime: string; // "HH:mm" wall time in profile timezone
  endTime: string;
  slotMinutes: number;
  bufferMinutes: number;
  isActive: boolean;
};

export type ExistingBooking = {
  startUtc: Date | string;
  endUtc: Date | string;
  status: string;
};

export type TimeSlot = {
  /** ISO UTC instant */
  startUtc: string;
  endUtc: string;
  /** Local date in profile timezone: YYYY-MM-DD */
  date: string;
  /** e.g. "10:30 AM" */
  timeLabel: string;
  startMinutesLocal: number;
};

function parseHm(value: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value.trim());
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function minutesToHm(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** Formats an ISO instant as "10:30 AM" in the given IANA timezone. */
export function formatSlotTime(isoUtc: string, timezone: string): string {
  return formatInTimeZone(new Date(isoUtc), timezone, "h:mm a");
}

/** Formats an ISO instant as "Mon, 22 Dec" in the given IANA timezone. */
export function formatSlotDate(isoUtc: string, timezone: string): string {
  return formatInTimeZone(new Date(isoUtc), timezone, "EEE, d MMM");
}

/**
 * Generate bookable slots for the next `daysAhead` days.
 * - Rules are evaluated in the profile's IANA timezone (default Asia/Kolkata).
 * - Slots overlapping an existing non-cancelled booking (plus buffer) are removed.
 * - Blackout dates (YYYY-MM-DD local) are skipped.
 * - Slots starting before `minNoticeMinutes` from now are hidden.
 */
export function generateSlots(input: {
  rules: BookingRuleInput[];
  bookings: ExistingBooking[];
  blackoutDates: string[];
  timezone: string;
  now?: Date;
  daysAhead?: number;
  minNoticeMinutes?: number;
}): TimeSlot[] {
  const now = input.now ?? new Date();
  const daysAhead = input.daysAhead ?? 21;
  const minNoticeMs = (input.minNoticeMinutes ?? 120) * 60_000;
  const blackouts = new Set(input.blackoutDates);
  const earliest = now.getTime() + minNoticeMs;

  const activeBookings = input.bookings
    .filter((b) => b.status !== "cancelled")
    .map((b) => ({
      start: new Date(b.startUtc).getTime(),
      end: new Date(b.endUtc).getTime(),
    }));

  const activeRules = input.rules.filter((r) => r.isActive);
  const todayLocal = formatInTimeZone(now, input.timezone, "yyyy-MM-dd");
  const slots: TimeSlot[] = [];

  for (let dayOffset = 0; dayOffset <= daysAhead; dayOffset++) {
    const dateStr = format(addDays(new Date(`${todayLocal}T12:00:00Z`), dayOffset), "yyyy-MM-dd");
    if (blackouts.has(dateStr)) continue;
    // Weekday computed from the calendar date itself (avoids local-time drift).
    const weekday = new Date(`${dateStr}T12:00:00Z`).getUTCDay();
    const dayRules = activeRules.filter((r) => r.weekday === weekday);

    for (const rule of dayRules) {
      const startMin = parseHm(rule.startTime);
      const endMin = parseHm(rule.endTime);
      const slotLen = Math.max(10, Math.min(240, Math.round(rule.slotMinutes)));
      const buffer = Math.max(0, Math.min(120, Math.round(rule.bufferMinutes)));
      if (startMin === null || endMin === null || endMin <= startMin) continue;

      for (let cursor = startMin; cursor + slotLen <= endMin; cursor += slotLen + buffer) {
        const localStart = `${dateStr}T${minutesToHm(cursor)}:00`;
        const localEnd = `${dateStr}T${minutesToHm(cursor + slotLen)}:00`;
        const startUtc = fromZonedTime(localStart, input.timezone);
        const endUtc = fromZonedTime(localEnd, input.timezone);
        if (Number.isNaN(startUtc.getTime()) || Number.isNaN(endUtc.getTime())) continue;
        const startMs = startUtc.getTime();
        const endMs = endUtc.getTime();
        if (startMs < earliest) continue;
        // Buffer applied to existing bookings so back-to-back calls never collide.
        const collision = activeBookings.some(
          (b) => startMs < b.end + buffer * 60_000 && endMs + buffer * 60_000 > b.start,
        );
        if (collision) continue;

        slots.push({
          startUtc: startUtc.toISOString(),
          endUtc: endUtc.toISOString(),
          date: dateStr,
          timeLabel: formatInTimeZone(startUtc, input.timezone, "h:mm a"),
          startMinutesLocal: cursor,
        });
      }
    }
  }

  slots.sort((a, b) => a.startUtc.localeCompare(b.startUtc));
  return slots;
}

/** Meeting link fallback: Jitsi room when no template is configured. */
export function buildMeetingUrl(bookingId: string, template?: string): string {
  if (template && template.trim()) {
    return template.replaceAll("{booking_id}", bookingId);
  }
  const room = `creatorflow-${bookingId.replace(/[^a-zA-Z0-9]/g, "").slice(-12)}`;
  return `https://meet.jit.si/${room}`;
}

export function weekdayName(weekday: number): string {
  return ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][weekday] ?? "—";
}
