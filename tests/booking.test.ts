import { describe, expect, it } from "vitest";
import { buildMeetingUrl, generateSlots, weekdayName, type BookingRuleInput } from "@/lib/booking";

const baseRule: BookingRuleInput = {
  weekday: 1, // Monday
  startTime: "10:00",
  endTime: "12:00",
  slotMinutes: 30,
  bufferMinutes: 10,
  isActive: true,
};

// Monday 5 Jan 2026, 08:30 IST (03:00 UTC)
const MONDAY_MORNING_IST = new Date("2026-01-05T03:00:00.000Z");

function generate(overrides: Partial<Parameters<typeof generateSlots>[0]> = {}) {
  return generateSlots({
    rules: [baseRule],
    bookings: [],
    blackoutDates: [],
    timezone: "Asia/Kolkata",
    now: MONDAY_MORNING_IST,
    daysAhead: 0,
    minNoticeMinutes: 60,
    ...overrides,
  });
}

describe("booking slot generation", () => {
  it("generates slots in the profile timezone (Asia/Kolkata) converted to UTC", () => {
    const slots = generate();
    expect(slots.map((s) => s.timeLabel)).toEqual(["10:00 AM", "10:40 AM", "11:20 AM"]);
    expect(slots.map((s) => s.startUtc)).toEqual([
      "2026-01-05T04:30:00.000Z",
      "2026-01-05T05:10:00.000Z",
      "2026-01-05T05:50:00.000Z",
    ]);
    expect(slots.every((s) => s.date === "2026-01-05")).toBe(true);
    // 30 minute duration
    expect(new Date(slots[0]!.endUtc).getTime() - new Date(slots[0]!.startUtc).getTime()).toBe(30 * 60_000);
  });

  it("hides slots inside the minimum notice window", () => {
    // 09:50 IST with 60 min notice → earliest start 10:50 IST, so only 11:20 AM remains.
    const now = new Date("2026-01-05T04:20:00.000Z");
    const slots = generate({ now, minNoticeMinutes: 60 });
    expect(slots.map((s) => s.timeLabel)).toEqual(["11:20 AM"]);
  });

  it("skips blackout dates entirely", () => {
    expect(generate({ blackoutDates: ["2026-01-05"] })).toEqual([]);
  });

  it("respects weekdays and inactive rules", () => {
    expect(generate({ rules: [{ ...baseRule, weekday: 2 }] })).toEqual([]);
    expect(generate({ rules: [{ ...baseRule, isActive: false }] })).toEqual([]);
  });

  it("removes slots colliding with existing bookings (including buffer) but keeps spaced ones", () => {
    // Booking 10:00–10:30 IST blocks 10:00 slot; 10:40 still has 10-minute gap from booking end.
    const slots = generate({
      bookings: [{ startUtc: "2026-01-05T04:30:00.000Z", endUtc: "2026-01-05T05:00:00.000Z", status: "confirmed" }],
    });
    expect(slots.map((s) => s.timeLabel)).toEqual(["10:40 AM", "11:20 AM"]);

    // A buffer-invading booking 10:10–10:35 IST blocks 10:00 (overlap) and 10:40 (only 5 min gap < 10 buffer).
    const slotsBuffered = generate({
      bookings: [{ startUtc: "2026-01-05T04:40:00.000Z", endUtc: "2026-01-05T05:05:00.000Z", status: "confirmed" }],
    });
    expect(slotsBuffered.map((s) => s.timeLabel)).toEqual(["11:20 AM"]);
  });

  it("ignores cancelled bookings", () => {
    const slots = generate({
      bookings: [{ startUtc: "2026-01-05T04:30:00.000Z", endUtc: "2026-01-05T05:00:00.000Z", status: "cancelled" }],
    });
    expect(slots.map((s) => s.timeLabel)).toEqual(["10:00 AM", "10:40 AM", "11:20 AM"]);
  });

  it("rolls over to following weeks and respects daysAhead", () => {
    const slots = generate({ daysAhead: 7 });
    const dates = [...new Set(slots.map((s) => s.date))];
    expect(dates).toEqual(["2026-01-05", "2026-01-12"]);
    expect(slots).toHaveLength(6);
  });

  it("ignores malformed rules without throwing", () => {
    const slots = generate({
      rules: [{ ...baseRule, startTime: "12:00", endTime: "10:00" }],
    });
    expect(slots).toEqual([]);
  });
});

describe("meeting URL + weekday helper", () => {
  it("uses the configured template when present", () => {
    expect(buildMeetingUrl("bk_abc123", "https://meet.example.com/{booking_id}")).toBe(
      "https://meet.example.com/bk_abc123",
    );
  });

  it("falls back to a deterministic Jitsi room", () => {
    expect(buildMeetingUrl("bk_abc123")).toBe("https://meet.jit.si/creatorflow-bkabc123");
    expect(buildMeetingUrl("bk_abc123", "   ")).toBe("https://meet.jit.si/creatorflow-bkabc123");
  });

  it("maps weekday numbers to names", () => {
    expect(weekdayName(0)).toBe("Sunday");
    expect(weekdayName(6)).toBe("Saturday");
    expect(weekdayName(9)).toBe("—");
  });
});
