/**
 * Public site configuration derived from environment variables.
 * Only NEXT_PUBLIC_* values are available in client bundles. Never import
 * secrets into this file. Server-only values are read via functions below.
 */

function clean(value: string | undefined, fallback: string): string {
  const trimmed = value?.trim();
  return trimmed ? trimmed : fallback;
}

function cleanUrl(value: string | undefined, fallback: string): string {
  const raw = clean(value, fallback);
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return fallback;
    return parsed.origin;
  } catch {
    return fallback;
  }
}

export const siteUrl = cleanUrl(
  process.env.NEXT_PUBLIC_SITE_URL || process.env.SITE_URL,
  "http://localhost:3000",
);

export const siteConfig = {
  brandName: clean(process.env.BRAND_NAME, "Your Brand"),
  tagline: clean(process.env.SITE_TAGLINE, "Everything I create, in one place."),
  domain: clean(process.env.PRIMARY_DOMAIN, siteUrl.replace(/^https?:\/\//, "")),
  url: siteUrl,
  currency: clean(process.env.DEFAULT_COUNTRY_CURRENCY, "INR"),
  timezone: clean(process.env.DEFAULT_TIMEZONE, "Asia/Kolkata"),
  defaultThemePreset: clean(process.env.DEFAULT_THEME_PRESET, "creator-dark"),
  whatsappNumber: clean(process.env.WHATSAPP_NUMBER, "91XXXXXXXXXX").replace(/[^\d]/g, ""),
  upiId: clean(process.env.UPI_ID, "yourname@upi"),
  upiPayeeName: clean(process.env.UPI_PAYEE_NAME, "Your Name"),
  adminEmail: clean(process.env.ADMIN_EMAIL, "admin@example.com"),
  turnstileSiteKey: clean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY, ""),
  bookingMeetingTemplate: clean(process.env.BOOKING_MEETING_URL_TEMPLATE, ""),
  calcomEmbedUrl: clean(process.env.CALCOM_EMBED_URL, ""),
  emailFrom: clean(process.env.EMAIL_FROM, "CreatorFlow <onboarding@resend.dev>"),
} as const;

/** URL for UPI/Wallet/WhatsApp links is unaffected by placeholder values. */
export function hasConfiguredUpi(): boolean {
  const id = siteConfig.upiId;
  return /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/.test(id);
}

export function hasConfiguredWhatsapp(): boolean {
  return siteConfig.whatsappNumber.length >= 10 && !siteConfig.whatsappNumber.includes("X");
}

export function profileUrl(username?: string | null): string {
  const cleanUsername = username?.trim();
  return cleanUsername ? `${siteUrl}/@${encodeURIComponent(cleanUsername)}` : siteUrl;
}
