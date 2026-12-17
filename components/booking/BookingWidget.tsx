"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Loader2,
  MessageCircle,
  Video,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Field, FieldHint, Input, Label, Textarea } from "@/components/ui/field";
import { TurnstileWidget } from "@/components/public/Turnstile";

export type BookingDay = {
  date: string;
  label: string;
  slots: { startUtc: string; timeLabel: string }[];
};

type BookingSuccess = {
  id: string;
  startUtc: string;
  endUtc: string;
  meetingUrl: string;
  emailSent: boolean;
  topic: string;
  name: string;
};

const TIMEZONE = "Asia/Kolkata";

function formatWhen(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: TIMEZONE,
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function icsEscape(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
}

function icsStamp(date: Date): string {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

function buildIcs(booking: BookingSuccess): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//CreatorFlow//Booking//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${booking.id}@creatorflow`,
    `DTSTAMP:${icsStamp(new Date())}`,
    `DTSTART:${icsStamp(new Date(booking.startUtc))}`,
    `DTEND:${icsStamp(new Date(booking.endUtc))}`,
    `SUMMARY:${icsEscape(`1:1 Session — ${booking.topic}`)}`,
    `DESCRIPTION:${icsEscape(`Join here: ${booking.meetingUrl}\nBooking reference: ${booking.id}`)}`,
    `LOCATION:${icsEscape(booking.meetingUrl)}`,
    "BEGIN:VALARM",
    "TRIGGER:-PT15M",
    "ACTION:DISPLAY",
    "DESCRIPTION:Session starts in 15 minutes",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.join("\r\n");
}

export function BookingWidget({
  days,
  whatsappNumber,
}: {
  days: BookingDay[];
  whatsappNumber?: string;
}) {
  const [selectedDate, setSelectedDate] = React.useState<string>(days[0]?.date ?? "");
  const [selectedSlot, setSelectedSlot] = React.useState<string | null>(null);
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [topic, setTopic] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [token, setToken] = React.useState<string | undefined>(undefined);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<BookingSuccess | null>(null);

  const onToken = React.useCallback((value: string | undefined) => setToken(value), []);

  const activeDay = days.find((d) => d.date === selectedDate) ?? days[0];
  const activeSlot = activeDay?.slots.find((s) => s.startUtc === selectedSlot) ?? null;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setError(null);
    if (!activeSlot) {
      setError("Please pick a time slot first.");
      return;
    }
    if (!name.trim()) {
      setError("Please enter your name.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      setError("Please enter a valid email address.");
      return;
    }
    if (topic.trim().length < 2) {
      setError("Tell me briefly what you'd like to discuss.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slotStartUtc: activeSlot.startUtc,
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim() || undefined,
          topic: topic.trim(),
          notes: notes.trim() || undefined,
          turnstileToken: token,
        }),
      });
      let data: {
        ok?: boolean;
        error?: string;
        booking?: { id: string; startUtc: string; endUtc: string; meetingUrl: string; emailSent: boolean };
      } = {};
      try {
        data = await response.json();
      } catch {
        data = {};
      }
      if (!response.ok || !data.ok || !data.booking) {
        setError(data.error ?? "Could not book that slot. Please try another one.");
        if (response.status === 409) {
          // Slot was taken — reload to get fresh availability.
          setSelectedSlot(null);
        }
        return;
      }
      setSuccess({
        ...data.booking,
        topic: topic.trim(),
        name: name.trim(),
      });
      toast.success("Session booked! Check your email for the confirmation.");
    } catch {
      setError("Network error. Please check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  const downloadIcs = () => {
    if (!success) return;
    try {
      const blob = new Blob([buildIcs(success)], { type: "text/calendar;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `session-${success.id}.ics`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch {
      toast.error("Could not create the calendar file.");
    }
  };

  if (success) {
    return (
      <div className="cf-pop rounded-2xl border border-border bg-card p-6 sm:p-8" role="status" aria-live="polite">
        <div className="flex items-center gap-3">
          <span className="flex size-12 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-300">
            <CheckCircle2 className="size-6" />
          </span>
          <div>
            <h2 className="text-xl font-semibold tracking-tight">You&apos;re booked!</h2>
            <p className="text-sm text-muted-foreground">A confirmation has been sent to {email.trim()}.</p>
          </div>
        </div>

        <div className="mt-6 grid gap-3 rounded-xl border border-border bg-black/20 p-4 text-sm sm:grid-cols-2">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-muted-foreground">When</p>
            <p className="mt-1 font-semibold">{formatWhen(success.startUtc)} IST</p>
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Topic</p>
            <p className="mt-1 font-semibold">{success.topic}</p>
          </div>
          <div className="sm:col-span-2">
            <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Reference</p>
            <p className="mt-1 font-mono text-xs text-foreground/85">{success.id}</p>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
          <Button asChild size="lg" className="flex-1">
            <a href={success.meetingUrl} target="_blank" rel="noopener noreferrer">
              <Video className="size-4" /> Join meeting link
            </a>
          </Button>
          <Button type="button" variant="outline" size="lg" onClick={downloadIcs} className="flex-1">
            <CalendarPlus className="size-4" /> Add to calendar (.ics)
          </Button>
        </div>
        <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
          Save the meeting link — you can also join from the confirmation email. Please join 2 minutes early. Need to
          reschedule? Reply to your confirmation email.
        </p>
        <button
          type="button"
          onClick={() => {
            setSuccess(null);
            setSelectedSlot(null);
            setNotes("");
          }}
          className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
        >
          <ArrowLeft className="size-3.5" /> Book another session
        </button>
      </div>
    );
  }

  if (days.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-card/60 p-8 text-center sm:p-12">
        <span className="mx-auto flex size-12 items-center justify-center rounded-2xl border border-border bg-white/[0.04] text-muted-foreground">
          <CalendarDays className="size-5" />
        </span>
        <h2 className="mt-4 text-lg font-semibold tracking-tight">No open slots right now</h2>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
          All upcoming slots are booked or the schedule is being updated. Check back soon
          {whatsappNumber ? " or message on WhatsApp to arrange a time" : ""}.
        </p>
        <div className="mt-5 flex flex-col justify-center gap-2.5 sm:flex-row">
          {whatsappNumber ? (
            <Button asChild>
              <a
                href={`https://wa.me/${whatsappNumber.replace(/\D/g, "")}?text=${encodeURIComponent(
                  "Hi! I'd like to book a 1:1 session.",
                )}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                <MessageCircle className="size-4" /> Message on WhatsApp
              </a>
            </Button>
          ) : null}
          <Button asChild variant="outline">
            <Link href="/">Back to all links</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]" noValidate>
      {/* Step 1: pick a slot */}
      <div className="rounded-2xl border border-border bg-card p-5 sm:p-6">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <span className="flex size-6 items-center justify-center rounded-full bg-primary/15 text-xs font-bold text-primary">
            1
          </span>
          Pick a date &amp; time
          <span className="ml-auto inline-flex items-center gap-1 text-xs font-normal text-muted-foreground">
            <Clock className="size-3.5" /> IST (Asia/Kolkata)
          </span>
        </div>

        <div className="cf-scroll -mx-1 mt-4 flex gap-2 overflow-x-auto px-1 pb-2" role="tablist" aria-label="Available dates">
          {days.map((day) => {
            const selected = day.date === activeDay?.date;
            return (
              <button
                key={day.date}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => {
                  setSelectedDate(day.date);
                  setSelectedSlot(null);
                }}
                className={`flex min-w-[84px] shrink-0 flex-col items-center gap-0.5 rounded-xl border px-3 py-2.5 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 ${
                  selected
                    ? "border-primary bg-primary/15 text-foreground"
                    : "border-border bg-black/20 text-muted-foreground hover:border-white/20 hover:text-foreground"
                }`}
              >
                <span className="text-xs font-semibold leading-tight">{day.label}</span>
                <span className="text-[10px] text-muted-foreground">{day.slots.length} slots</span>
              </button>
            );
          })}
        </div>

        <div className="mt-4">
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Available times</p>
          {activeDay && activeDay.slots.length > 0 ? (
            <div className="mt-2.5 grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-3">
              {activeDay.slots.map((slot) => {
                const selected = selectedSlot === slot.startUtc;
                return (
                  <button
                    key={slot.startUtc}
                    type="button"
                    onClick={() => setSelectedSlot(slot.startUtc)}
                    aria-pressed={selected}
                    className={`rounded-lg border px-2 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 ${
                      selected
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-black/20 text-foreground/85 hover:border-primary/50 hover:bg-primary/10"
                    }`}
                  >
                    {slot.timeLabel}
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="mt-2 rounded-lg border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">
              No slots left on this day — try another date.
            </p>
          )}
        </div>

        {activeSlot && activeDay ? (
          <div className="mt-5 flex items-center gap-2.5 rounded-xl border border-primary/30 bg-primary/[0.08] px-3.5 py-3 text-sm">
            <CalendarDays className="size-4 shrink-0 text-primary" />
            <span>
              Selected: <strong className="font-semibold">{activeDay.label}</strong> at{" "}
              <strong className="font-semibold">{activeSlot.timeLabel}</strong> IST
            </span>
          </div>
        ) : (
          <p className="mt-5 text-xs text-muted-foreground">Choose a time above to continue.</p>
        )}
      </div>

      {/* Step 2: details */}
      <div className="rounded-2xl border border-border bg-card p-5 sm:p-6">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <span className="flex size-6 items-center justify-center rounded-full bg-primary/15 text-xs font-bold text-primary">
            2
          </span>
          Your details
        </div>

        {error ? (
          <div role="alert" className="mt-4 flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2.5 text-sm text-red-200">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        <div className="mt-4 space-y-3.5">
          <Field>
            <Label htmlFor="booking-name">Full name</Label>
            <Input
              id="booking-name"
              autoComplete="name"
              placeholder="Your name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={80}
              required
            />
          </Field>
          <div className="grid gap-3.5 sm:grid-cols-2">
            <Field>
              <Label htmlFor="booking-email">Email</Label>
              <Input
                id="booking-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                maxLength={254}
                required
              />
            </Field>
            <Field>
              <Label htmlFor="booking-phone">
                WhatsApp <span className="normal-case tracking-normal text-muted-foreground/70">(optional)</span>
              </Label>
              <Input
                id="booking-phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="+91 98765 43210"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                maxLength={24}
              />
            </Field>
          </div>
          <Field>
            <Label htmlFor="booking-topic">What would you like to discuss?</Label>
            <Input
              id="booking-topic"
              placeholder="e.g. Content strategy review for my fitness page"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              maxLength={120}
              required
            />
          </Field>
          <Field>
            <Label htmlFor="booking-notes">
              Notes <span className="normal-case tracking-normal text-muted-foreground/70">(optional)</span>
            </Label>
            <Textarea
              id="booking-notes"
              placeholder="Anything I should know beforehand? Links, context, questions…"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={1500}
            />
            <FieldHint>Max 1500 characters.</FieldHint>
          </Field>

          <TurnstileWidget onToken={onToken} />

          <Button type="submit" size="lg" className="w-full" disabled={busy || !activeSlot || !name.trim() || !email.trim() || topic.trim().length < 2}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : <CalendarDays className="size-4" />}
            {busy ? "Booking your slot…" : activeSlot ? `Confirm ${activeDay?.label} · ${activeSlot.timeLabel}` : "Select a time slot"}
          </Button>
          <p className="text-center text-[11px] leading-relaxed text-muted-foreground">
            Free rescheduling by reply to your confirmation email. You&apos;ll get a meeting link instantly.
          </p>
        </div>
      </div>
    </form>
  );
}
