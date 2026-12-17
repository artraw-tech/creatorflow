import type { Metadata } from "next";
import { CalendarClock, MessageCircle, ShieldCheck, Video } from "lucide-react";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { BookingWidget, type BookingDay } from "@/components/booking/BookingWidget";
import { getDefaultProfile } from "@/lib/data/profile";
import { getAvailableSlots } from "@/lib/data/bookings";
import { getCheckoutConfig } from "@/lib/data/settings";
import { formatSlotDate } from "@/lib/booking";
import { siteConfig } from "@/lib/config";
import { buildPageMetadata } from "@/lib/metadata";

export const dynamic = "force-dynamic";

const TIMEZONE = "Asia/Kolkata";

export async function generateMetadata(): Promise<Metadata> {
  return buildPageMetadata({
    title: "Book a 1:1 session",
    description: `Book a 1:1 strategy or consulting session with ${siteConfig.brandName}. Live availability in IST, instant confirmation and meeting link.`,
    path: "/book",
  });
}

export default async function BookPage() {
  const profile = await getDefaultProfile();
  let days: BookingDay[] = [];
  let whatsappNumber: string | undefined;

  if (profile) {
    const [slots, config] = await Promise.all([getAvailableSlots(profile.id), getCheckoutConfig(profile.id)]);
    whatsappNumber = config.whatsappNumber.replace(/\D/g, "").length >= 10 ? config.whatsappNumber : undefined;
    const byDate = new Map<string, BookingDay>();
    for (const slot of slots) {
      let day = byDate.get(slot.date);
      if (!day) {
        day = { date: slot.date, label: formatSlotDate(slot.startUtc, TIMEZONE), slots: [] };
        byDate.set(slot.date, day);
      }
      day.slots.push({ startUtc: slot.startUtc, timeLabel: slot.timeLabel });
    }
    days = Array.from(byDate.values());
  }

  return (
    <div className="min-h-dvh bg-[#09090c] text-foreground">
      <SiteHeader active="book" />
      <main className="relative overflow-hidden">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 -z-0 h-[380px] bg-[radial-gradient(680px_300px_at_15%_0%,rgba(139,92,246,0.16),transparent_65%),radial-gradient(560px_280px_at_88%_8%,rgba(240,68,68,0.14),transparent_65%)]"
        />
        <div className="cf-container relative py-10 sm:py-14">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-white/[0.03] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              <CalendarClock className="size-3.5 text-primary" />
              1:1 sessions
            </span>
            <h1 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">
              Book a <span className="cf-gradient-text">1:1 session</span>
            </h1>
            <p className="mt-3 max-w-xl text-base leading-relaxed text-muted-foreground">
              A focused live call with {siteConfig.brandName} — strategy, audits, feedback or troubleshooting. Pick a
              slot below and get an instant meeting link and calendar invite.
            </p>
            <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Video className="size-4 text-sky-400" /> Video call link included
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="size-4 text-emerald-400" /> No prepayment required
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MessageCircle className="size-4 text-amber-300" /> Reschedule by email
              </span>
            </div>
          </div>

          <div className="mt-9">
            <BookingWidget days={days} whatsappNumber={whatsappNumber} />
          </div>

          {days.length > 0 ? (
            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-muted-foreground">
              <span>All times shown in India Standard Time (IST).</span>
              <span>
                Sessions are paid separately after the call (UPI or as agreed on the call) — booking here reserves your
                slot with no prepayment.
              </span>
            </div>
          ) : null}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
