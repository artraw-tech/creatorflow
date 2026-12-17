"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CalendarDays,
  CalendarOff,
  CheckCircle2,
  Clock,
  ExternalLink,
  Link2,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  UserRound,
  Video,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Field, FieldHint, Input, Label, Select } from "@/components/ui/field";
import { SwitchRow } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/misc";
import { formatDateTimeIst, timeAgo } from "@/lib/utils";

export type AdminBookingRule = {
  id: string;
  weekday: number;
  startTime: string;
  endTime: string;
  slotMinutes: number;
  bufferMinutes: number;
  isActive: boolean;
};

export type AdminBlackout = { id: string; date: string; reason: string | null };

export type AdminBooking = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  topic: string;
  notes: string | null;
  startUtc: string;
  endUtc: string;
  timezone: string;
  status: "confirmed" | "cancelled" | "completed";
  meetingUrl: string | null;
  createdAt: string;
};

type Props = {
  rules: AdminBookingRule[];
  blackouts: AdminBlackout[];
  bookings: AdminBooking[];
  bookingUrl: string;
};

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const STATUS_META: Record<AdminBooking["status"], { label: string; variant: "success" | "secondary" | "destructive" }> = {
  confirmed: { label: "Confirmed", variant: "success" },
  completed: { label: "Completed", variant: "secondary" },
  cancelled: { label: "Cancelled", variant: "destructive" },
};

type RuleForm = {
  id?: string;
  weekday: number;
  startTime: string;
  endTime: string;
  slotMinutes: string;
  bufferMinutes: string;
  isActive: boolean;
};

function emptyRule(): RuleForm {
  return { weekday: 1, startTime: "10:00", endTime: "18:00", slotMinutes: "30", bufferMinutes: "10", isActive: true };
}

function RuleDialog({
  open,
  initial,
  onClose,
  onSaved,
}: {
  open: boolean;
  initial: RuleForm | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = React.useState<RuleForm>(initial ?? emptyRule());
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setForm(initial ?? emptyRule());
      setError(null);
    }
  }, [open, initial]);

  const set = <K extends keyof RuleForm>(key: K, value: RuleForm[K]) => setForm((f) => ({ ...f, [key]: value }));

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setError(null);
    if (form.endTime <= form.startTime) {
      setError("End time must be after start time.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/admin/bookings/rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(form.id ? { id: form.id } : {}),
          weekday: form.weekday,
          startTime: form.startTime,
          endTime: form.endTime,
          slotMinutes: Number(form.slotMinutes),
          bufferMinutes: Number(form.bufferMinutes),
          isActive: form.isActive,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Could not save the rule.");
        return;
      }
      toast.success(form.id ? "Availability updated." : "Availability added.");
      onSaved();
      onClose();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (!next && !busy ? onClose() : undefined)}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{form.id ? "Edit availability" : "Add availability"}</DialogTitle>
          <DialogDescription>Weekly hours in Asia/Kolkata. Slots are generated from these windows.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4" noValidate>
          {error ? (
            <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">
              {error}
            </p>
          ) : null}
          <Field>
            <Label htmlFor="rule-weekday">Day of week</Label>
            <Select id="rule-weekday" value={form.weekday} onChange={(e) => set("weekday", Number(e.target.value))}>
              {WEEKDAYS.map((label, index) => (
                <option key={label} value={index}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          <div className="grid gap-3.5 sm:grid-cols-2">
            <Field>
              <Label htmlFor="rule-start">Start time</Label>
              <Input id="rule-start" type="time" value={form.startTime} onChange={(e) => set("startTime", e.target.value)} />
            </Field>
            <Field>
              <Label htmlFor="rule-end">End time</Label>
              <Input id="rule-end" type="time" value={form.endTime} onChange={(e) => set("endTime", e.target.value)} />
            </Field>
            <Field>
              <Label htmlFor="rule-slot">Slot length (minutes)</Label>
              <Input
                id="rule-slot"
                type="number"
                min={10}
                max={240}
                step={5}
                value={form.slotMinutes}
                onChange={(e) => set("slotMinutes", e.target.value.replace(/[^\d]/g, ""))}
              />
            </Field>
            <Field>
              <Label htmlFor="rule-buffer">Buffer between calls (minutes)</Label>
              <Input
                id="rule-buffer"
                type="number"
                min={0}
                max={120}
                step={5}
                value={form.bufferMinutes}
                onChange={(e) => set("bufferMinutes", e.target.value.replace(/[^\d]/g, ""))}
              />
            </Field>
          </div>
          <SwitchRow
            label="Active"
            description="Inactive rules are hidden from the public booking calendar."
            checked={form.isActive}
            onCheckedChange={(v) => set("isActive", v)}
          />
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
              {busy ? "Saving…" : form.id ? "Save rule" : "Add rule"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function MeetingDialog({
  booking,
  onClose,
  onSaved,
}: {
  booking: AdminBooking | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [url, setUrl] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (booking) {
      setUrl(booking.meetingUrl ?? "");
      setError(null);
    }
  }, [booking]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!booking || busy) return;
    setError(null);
    const trimmed = url.trim();
    if (trimmed && !/^https?:\/\//i.test(trimmed)) {
      setError("Meeting link must start with https://");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/bookings/${encodeURIComponent(booking.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ meetingUrl: trimmed || null }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Could not save the meeting link.");
        return;
      }
      toast.success("Meeting link saved.");
      onSaved();
      onClose();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={booking !== null} onOpenChange={(next) => (!next && !busy ? onClose() : undefined)}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Meeting link</DialogTitle>
          <DialogDescription>
            {booking ? `${booking.name} · ${formatDateTimeIst(booking.startUtc)}` : ""}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          {error ? (
            <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">
              {error}
            </p>
          ) : null}
          <Field>
            <Label htmlFor="meeting-url">Video call URL</Label>
            <Input
              id="meeting-url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://meet.google.com/… or https://zoom.us/j/…"
              maxLength={1000}
              inputMode="url"
            />
            <FieldHint>Shown to the guest in their confirmation email and booking page.</FieldHint>
          </Field>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Video className="size-4" />}
              {busy ? "Saving…" : "Save link"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function BookingsManager({ rules: initialRules, blackouts: initialBlackouts, bookings, bookingUrl }: Props) {
  const router = useRouter();
  const [tab, setTab] = React.useState<"sessions" | "availability" | "blackouts">("sessions");
  const [rules, setRules] = React.useState(initialRules);
  const [blackouts, setBlackouts] = React.useState(initialBlackouts);
  const [statusFilter, setStatusFilter] = React.useState<"all" | AdminBooking["status"]>("all");
  const [ruleDialogOpen, setRuleDialogOpen] = React.useState(false);
  const [editingRule, setEditingRule] = React.useState<RuleForm | null>(null);
  const [ruleBusyId, setRuleBusyId] = React.useState<string | null>(null);
  const [meetingBooking, setMeetingBooking] = React.useState<AdminBooking | null>(null);
  const [bookingBusyId, setBookingBusyId] = React.useState<string | null>(null);
  const [blackoutDate, setBlackoutDate] = React.useState("");
  const [blackoutReason, setBlackoutReason] = React.useState("");
  const [blackoutBusy, setBlackoutBusy] = React.useState(false);

  React.useEffect(() => setRules(initialRules), [initialRules]);
  React.useEffect(() => setBlackouts(initialBlackouts), [initialBlackouts]);

  const openAddRule = () => {
    setEditingRule(null);
    setRuleDialogOpen(true);
  };
  const openEditRule = (rule: AdminBookingRule) => {
    setEditingRule({
      id: rule.id,
      weekday: rule.weekday,
      startTime: rule.startTime,
      endTime: rule.endTime,
      slotMinutes: String(rule.slotMinutes),
      bufferMinutes: String(rule.bufferMinutes),
      isActive: rule.isActive,
    });
    setRuleDialogOpen(true);
  };

  const toggleRule = async (rule: AdminBookingRule) => {
    if (ruleBusyId) return;
    setRuleBusyId(rule.id);
    try {
      const res = await fetch("/api/admin/bookings/rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: rule.id,
          weekday: rule.weekday,
          startTime: rule.startTime,
          endTime: rule.endTime,
          slotMinutes: rule.slotMinutes,
          bufferMinutes: rule.bufferMinutes,
          isActive: !rule.isActive,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        toast.error(data.error ?? "Could not update the rule.");
        return;
      }
      setRules((list) => list.map((r) => (r.id === rule.id ? { ...r, isActive: !r.isActive } : r)));
      toast.success(rule.isActive ? "Rule paused." : "Rule activated.");
      router.refresh();
    } catch {
      toast.error("Network error. Please try again.");
    } finally {
      setRuleBusyId(null);
    }
  };

  const deleteRule = async (rule: AdminBookingRule) => {
    if (ruleBusyId) return;
    if (!window.confirm(`Delete ${WEEKDAYS[rule.weekday]} ${rule.startTime}–${rule.endTime}?`)) return;
    setRuleBusyId(rule.id);
    try {
      const res = await fetch(`/api/admin/bookings/rules/${encodeURIComponent(rule.id)}`, { method: "DELETE" });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        toast.error(data.error ?? "Could not delete the rule.");
        return;
      }
      setRules((list) => list.filter((r) => r.id !== rule.id));
      toast.success("Availability removed.");
      router.refresh();
    } catch {
      toast.error("Network error. Please try again.");
    } finally {
      setRuleBusyId(null);
    }
  };

  const addBlackout = async (event: React.FormEvent) => {
    event.preventDefault();
    if (blackoutBusy) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(blackoutDate)) {
      toast.error("Pick a date.");
      return;
    }
    setBlackoutBusy(true);
    try {
      const res = await fetch("/api/admin/bookings/blackouts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: blackoutDate, reason: blackoutReason.trim() }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; blackout?: AdminBlackout; error?: string };
      if (!res.ok || !data.ok || !data.blackout) {
        toast.error(data.error ?? "Could not add the blackout date.");
        return;
      }
      setBlackouts((list) => (list.some((b) => b.id === data.blackout!.id) ? list : [...list, data.blackout!].sort((a, b) => a.date.localeCompare(b.date))));
      setBlackoutDate("");
      setBlackoutReason("");
      toast.success("Date blocked.");
      router.refresh();
    } catch {
      toast.error("Network error. Please try again.");
    } finally {
      setBlackoutBusy(false);
    }
  };

  const removeBlackout = async (blackout: AdminBlackout) => {
    if (!window.confirm(`Unblock ${blackout.date}?`)) return;
    try {
      const res = await fetch(`/api/admin/bookings/blackouts/${encodeURIComponent(blackout.id)}`, { method: "DELETE" });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        toast.error(data.error ?? "Could not remove the blackout.");
        return;
      }
      setBlackouts((list) => list.filter((b) => b.id !== blackout.id));
      toast.success("Date unblocked.");
      router.refresh();
    } catch {
      toast.error("Network error. Please try again.");
    }
  };

  const setBookingStatus = async (booking: AdminBooking, status: AdminBooking["status"]) => {
    if (bookingBusyId) return;
    if (status === "cancelled" && !window.confirm(`Cancel ${booking.name}'s session? They will be notified by email.`)) return;
    setBookingBusyId(booking.id);
    try {
      const res = await fetch(`/api/admin/bookings/${encodeURIComponent(booking.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        toast.error(data.error ?? "Could not update the booking.");
        return;
      }
      toast.success(status === "completed" ? "Marked completed." : status === "cancelled" ? "Booking cancelled." : "Booking confirmed.");
      router.refresh();
    } catch {
      toast.error("Network error. Please try again.");
    } finally {
      setBookingBusyId(null);
    }
  };

  const now = Date.now();
  const upcoming = bookings.filter((b) => b.status === "confirmed" && new Date(b.startUtc).getTime() >= now);
  const filteredBookings = bookings.filter((b) => statusFilter === "all" || b.status === statusFilter);
  const sortedRules = [...rules].sort((a, b) => a.weekday - b.weekday || a.startTime.localeCompare(b.startTime));
  const nextBooking = [...upcoming].sort((a, b) => a.startUtc.localeCompare(b.startUtc))[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">Calendar</p>
          <h1 className="mt-1.5 text-2xl font-semibold tracking-tight sm:text-3xl">Bookings</h1>
          <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">
            Manage your weekly availability, block dates and run your 1-on-1 calls — all in IST.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" asChild>
            <Link href="/book" target="_blank" rel="noopener noreferrer">
              <ExternalLink className="size-4" /> View booking page
            </Link>
          </Button>
          <Button onClick={openAddRule}>
            <Plus className="size-4" /> Add availability
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Upcoming</p>
          <p className="mt-1 text-2xl font-semibold">{upcoming.length}</p>
          <p className="mt-1 text-[11px] text-muted-foreground">confirmed sessions</p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Next session</p>
          <p className="mt-1 truncate text-sm font-semibold">{nextBooking ? nextBooking.name : "Nothing booked"}</p>
          <p className="mt-1 text-[11px] text-muted-foreground">
            {nextBooking ? formatDateTimeIst(nextBooking.startUtc) : "Share your booking link"}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Weekly windows</p>
          <p className="mt-1 text-2xl font-semibold">{rules.filter((r) => r.isActive).length}</p>
          <p className="mt-1 text-[11px] text-muted-foreground">{rules.length} rules total</p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Blocked dates</p>
          <p className="mt-1 text-2xl font-semibold">{blackouts.length}</p>
          <p className="mt-1 text-[11px] text-muted-foreground">holidays / days off</p>
        </Card>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-border bg-card p-1" role="tablist" aria-label="Booking sections">
          {(
            [
              { id: "sessions", label: "Sessions", icon: CalendarDays, count: bookings.length },
              { id: "availability", label: "Availability", icon: Clock, count: rules.length },
              { id: "blackouts", label: "Blackout dates", icon: CalendarOff, count: blackouts.length },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
                  tab === item.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Icon className="size-4" /> {item.label}
                <span className={`ml-0.5 rounded-full px-1.5 py-0.5 text-[10px] ${tab === item.id ? "bg-black/20" : "bg-white/[0.06]"}`}>
                  {item.count}
                </span>
              </button>
            );
          })}
        </div>
        {tab === "sessions" ? (
          <Select
            aria-label="Filter sessions"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "all" | AdminBooking["status"])}
            className="sm:w-44"
          >
            <option value="all">All statuses</option>
            <option value="confirmed">Confirmed</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </Select>
        ) : null}
      </div>

      {tab === "sessions" ? (
        filteredBookings.length === 0 ? (
          <EmptyState
            icon={<CalendarDays />}
            title={bookings.length === 0 ? "No bookings yet" : "No sessions match this filter"}
            description={
              bookings.length === 0
                ? "Add weekly availability, then share your booking page. Guests pick a slot and get a confirmation email."
                : "Try another status filter."
            }
            action={
              bookings.length === 0 ? (
                <div className="flex flex-wrap justify-center gap-2">
                  <Button size="sm" onClick={openAddRule}>
                    <Plus className="size-3.5" /> Add availability
                  </Button>
                  <Button size="sm" variant="outline" asChild>
                    <Link href={bookingUrl} target="_blank" rel="noopener noreferrer">
                      <Link2 className="size-3.5" /> Copy booking link
                    </Link>
                  </Button>
                </div>
              ) : null
            }
          />
        ) : (
          <div className="space-y-3">
            {filteredBookings.map((booking) => {
              const meta = STATUS_META[booking.status];
              const busy = bookingBusyId === booking.id;
              const past = new Date(booking.startUtc).getTime() < now;
              return (
                <Card key={booking.id} className={`p-4 ${booking.status === "cancelled" ? "opacity-70" : ""}`}>
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={meta.variant}>{meta.label}</Badge>
                        <span className="inline-flex items-center gap-1 text-sm font-semibold">
                          <CalendarDays className="size-3.5 text-muted-foreground" /> {formatDateTimeIst(booking.startUtc)}
                        </span>
                        <span className="text-[11px] text-muted-foreground">({booking.timezone})</span>
                        {past && booking.status === "confirmed" ? <Badge variant="warning">Past due</Badge> : null}
                      </div>
                      <p className="mt-2 text-sm font-medium">{booking.topic}</p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          <UserRound className="size-3" /> {booking.name}
                        </span>
                        <span className="truncate">{booking.email}</span>
                        {booking.phone ? <span>{booking.phone}</span> : null}
                        <span>Booked {timeAgo(booking.createdAt)}</span>
                      </div>
                      {booking.notes ? (
                        <p className="mt-2 whitespace-pre-wrap rounded-lg border border-border bg-black/15 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
                          {booking.notes}
                        </p>
                      ) : null}
                      {booking.meetingUrl ? (
                        <a
                          href={booking.meetingUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                        >
                          <Video className="size-3" /> Join meeting link
                        </a>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-t border-border pt-3 lg:border-0 lg:pt-0">
                      <Button size="sm" variant="outline" onClick={() => setMeetingBooking(booking)} disabled={busy}>
                        <Video className="size-3.5" /> Meeting link
                      </Button>
                      {booking.status === "confirmed" ? (
                        <>
                          <Button size="sm" variant="outline" onClick={() => void setBookingStatus(booking, "completed")} disabled={busy}>
                            <CheckCircle2 className="size-3.5" /> Complete
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void setBookingStatus(booking, "cancelled")}
                            disabled={busy}
                            className="text-muted-foreground hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-300"
                          >
                            <XCircle className="size-3.5" /> Cancel
                          </Button>
                        </>
                      ) : booking.status === "cancelled" ? (
                        <Button size="sm" variant="outline" onClick={() => void setBookingStatus(booking, "confirmed")} disabled={busy}>
                          <CheckCircle2 className="size-3.5" /> Reconfirm
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )
      ) : null}

      {tab === "availability" ? (
        <div className="space-y-3">
          {sortedRules.length === 0 ? (
            <EmptyState
              icon={<Clock />}
              title="No availability yet"
              description="Add at least one weekly window so guests can see bookable slots."
              action={
                <Button size="sm" onClick={openAddRule}>
                  <Plus className="size-3.5" /> Add availability
                </Button>
              }
            />
          ) : (
            sortedRules.map((rule) => {
              const busy = ruleBusyId === rule.id;
              return (
                <Card key={rule.id} className={`flex flex-wrap items-center gap-3 p-4 ${!rule.isActive ? "opacity-60" : ""}`}>
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-border bg-white/[0.04] text-xs font-bold">
                    {WEEKDAYS[rule.weekday]?.slice(0, 3)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">
                      {WEEKDAYS[rule.weekday]} · {rule.startTime}–{rule.endTime}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {rule.slotMinutes}-minute slots · {rule.bufferMinutes}-minute buffer · Asia/Kolkata
                    </p>
                  </div>
                  <Badge variant={rule.isActive ? "success" : "secondary"}>{rule.isActive ? "Active" : "Paused"}</Badge>
                  <div className="flex items-center gap-1.5">
                    <Button size="sm" variant="outline" onClick={() => void toggleRule(rule)} disabled={busy}>
                      {busy ? <Loader2 className="size-3.5 animate-spin" /> : rule.isActive ? <XCircle className="size-3.5" /> : <CheckCircle2 className="size-3.5" />}
                      {rule.isActive ? "Pause" : "Activate"}
                    </Button>
                    <Button size="icon-sm" variant="outline" onClick={() => openEditRule(rule)} disabled={busy} aria-label="Edit rule">
                      <Pencil className="size-3.5" />
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="outline"
                      onClick={() => void deleteRule(rule)}
                      disabled={busy}
                      aria-label="Delete rule"
                      className="text-muted-foreground hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-300"
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                </Card>
              );
            })
          )}
        </div>
      ) : null}

      {tab === "blackouts" ? (
        <div className="grid gap-4 lg:grid-cols-[360px_minmax(0,1fr)]">
          <Card>
            <CardHeader>
              <CardTitle>Block a date</CardTitle>
              <CardDescription>No slots will be offered on this day.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={addBlackout} className="space-y-3.5">
                <Field>
                  <Label htmlFor="blackout-date">Date</Label>
                  <Input
                    id="blackout-date"
                    type="date"
                    value={blackoutDate}
                    onChange={(e) => setBlackoutDate(e.target.value)}
                    min={new Date().toISOString().slice(0, 10)}
                  />
                </Field>
                <Field>
                  <Label htmlFor="blackout-reason">Reason (optional)</Label>
                  <Input
                    id="blackout-reason"
                    value={blackoutReason}
                    onChange={(e) => setBlackoutReason(e.target.value)}
                    placeholder="Holiday, travel, deep work…"
                    maxLength={120}
                  />
                </Field>
                <Button type="submit" disabled={blackoutBusy || !blackoutDate} className="w-full">
                  {blackoutBusy ? <Loader2 className="size-4 animate-spin" /> : <CalendarOff className="size-4" />}
                  {blackoutBusy ? "Blocking…" : "Block this date"}
                </Button>
              </form>
            </CardContent>
          </Card>

          <div className="space-y-2">
            {blackouts.length === 0 ? (
              <EmptyState icon={<CalendarOff />} title="No blocked dates" description="Your full weekly availability is open to guests." />
            ) : (
              blackouts.map((blackout) => (
                <Card key={blackout.id} className="flex items-center gap-3 p-3.5">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-white/[0.04] text-muted-foreground">
                    <CalendarOff className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{blackout.date}</p>
                    <p className="truncate text-[11px] text-muted-foreground">{blackout.reason || "Blocked"}</p>
                  </div>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    onClick={() => void removeBlackout(blackout)}
                    aria-label={`Unblock ${blackout.date}`}
                    className="text-muted-foreground hover:bg-red-500/10 hover:text-red-300"
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </Card>
              ))
            )}
          </div>
        </div>
      ) : null}

      <RuleDialog
        open={ruleDialogOpen}
        initial={editingRule}
        onClose={() => setRuleDialogOpen(false)}
        onSaved={() => router.refresh()}
      />
      <MeetingDialog booking={meetingBooking} onClose={() => setMeetingBooking(null)} onSaved={() => router.refresh()} />
    </div>
  );
}
