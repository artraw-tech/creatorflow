import { z } from "zod";
import { flowSchema, matchModeSchema, postScopeSchema, triggerTypeSchema } from "@/lib/automation/types";
import { isValidPhone } from "@/lib/utils";

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const emailField = z.string().trim().toLowerCase().min(5).max(254).regex(EMAIL_REGEX, "Enter a valid email address");
export const phoneField = z
  .string()
  .trim()
  .min(8, "Enter a valid phone number")
  .max(24)
  .refine((v) => isValidPhone(v), "Enter a valid phone number with country code");

export function firstIssue(error: z.ZodError, fallback = "Please check the form and try again."): string {
  const issue = error.issues[0];
  if (!issue) return fallback;
  return issue.message || fallback;
}

/* -------------------------------------------------------------------------- */
/*  Public forms                                                              */
/* -------------------------------------------------------------------------- */

export const leadCaptureSchema = z.object({
  profileUsername: z.string().trim().max(60).optional(),
  name: z.string().trim().min(1, "Name is required").max(80),
  email: emailField.optional().or(z.literal("")),
  phone: z.string().trim().max(24).optional().or(z.literal("")),
  collect: z.enum(["email", "phone", "both"]).default("email"),
  tags: z.array(z.string().trim().max(40)).max(8).optional(),
  source: z.enum(["bio", "dm", "store", "booking"]).default("bio"),
  sourceRefId: z.string().trim().max(120).optional(),
  turnstileToken: z.string().max(4096).optional(),
});

export const checkoutCreateSchema = z.object({
  productSlug: z.string().trim().min(1).max(120),
  name: z.string().trim().min(1, "Name is required").max(80),
  email: emailField,
  phone: z.string().trim().max(24).optional().or(z.literal("")),
  method: z.enum(["auto", "upi", "whatsapp"]).default("auto"),
  turnstileToken: z.string().max(4096).optional(),
});
export type CheckoutCreateInput = z.infer<typeof checkoutCreateSchema>;

export const checkoutUtrSchema = z.object({
  orderCode: z.string().trim().min(4).max(32),
  email: emailField,
  utr: z.string().trim().regex(/^\d{12}$/, "Enter the 12-digit UTR / UPI reference number"),
});

export const trackEventSchema = z.object({
  eventType: z.enum(["bio_view", "block_click", "short_click", "product_view", "lead_submit", "dm_link_click"]),
  profileUsername: z.string().trim().max(60).optional(),
  refId: z.string().trim().max(120).optional(),
  path: z.string().trim().max(300).optional(),
  referrer: z.string().trim().max(500).optional(),
  utmSource: z.string().trim().max(120).optional(),
  utmMedium: z.string().trim().max(120).optional(),
  utmCampaign: z.string().trim().max(120).optional(),
});

export const bookingCreateSchema = z.object({
  slotStartUtc: z.string().datetime({ offset: true }),
  name: z.string().trim().min(1, "Name is required").max(80),
  email: emailField,
  phone: z.string().trim().max(24).optional().or(z.literal("")),
  topic: z.string().trim().min(2, "Tell me what you'd like to discuss").max(120),
  notes: z.string().trim().max(1500).optional().or(z.literal("")),
  turnstileToken: z.string().max(4096).optional(),
});

/* -------------------------------------------------------------------------- */
/*  Admin: profile + bio builder                                              */
/* -------------------------------------------------------------------------- */

export const bioBlockInputSchema = z.object({
  id: z.string().trim().max(64).optional(),
  type: z.enum(["header", "link", "featured", "product", "lead", "video", "divider", "text", "social", "countdown", "faq"]),
  title: z.string().trim().max(140).optional().nullable(),
  subtitle: z.string().trim().max(400).optional().nullable(),
  url: z.string().trim().max(2000).optional().nullable(),
  thumbnailUrl: z.string().trim().max(2000).optional().nullable(),
  badgeText: z.string().trim().max(40).optional().nullable(),
  configJson: z.record(z.string(), z.unknown()).default({}),
  scheduleStart: z.string().trim().max(40).optional().nullable(),
  scheduleEnd: z.string().trim().max(40).optional().nullable(),
  isActive: z.boolean().default(true),
});

export const customThemeSchema = z
  .object({
    bg: z.string().max(80).optional(),
    surface: z.string().max(80).optional(),
    text: z.string().max(80).optional(),
    accent: z.string().max(80).optional(),
    accentText: z.string().max(80).optional(),
    radius: z.string().max(20).optional(),
    font: z.enum(["sans", "editorial"]).optional(),
  })
  .strict();

export const socialLinkSchema = z.object({
  platform: z.string().trim().min(1).max(30),
  url: z.string().trim().min(1).max(2000),
  label: z.string().trim().max(40).optional(),
});

export const saveBioPageSchema = z.object({
  username: z.string().trim().toLowerCase().min(2).max(30).regex(/^[a-z0-9._]+$/, "Username: letters, numbers, dot or underscore only"),
  displayName: z.string().trim().min(1, "Display name is required").max(80),
  bio: z.string().trim().max(400),
  avatarUrl: z.string().trim().max(2000).optional().nullable(),
  verifiedBadge: z.boolean().default(false),
  themePreset: z.enum(["creator-dark", "herbal-editorial", "minimal-light", "glass-midnight"]),
  customTheme: customThemeSchema.default({}),
  socialLinks: z.array(socialLinkSchema).max(12).default([]),
  seoTitle: z.string().trim().max(70).optional().nullable(),
  seoDescription: z.string().trim().max(160).optional().nullable(),
  blocks: z.array(bioBlockInputSchema).max(40),
});
export type SaveBioPageInput = z.infer<typeof saveBioPageSchema>;

/* -------------------------------------------------------------------------- */
/*  Admin: products, links, orders, settings                                  */
/* -------------------------------------------------------------------------- */

export const productUpsertSchema = z.object({
  id: z.string().trim().max(64).optional(),
  title: z.string().trim().min(2, "Title is required").max(120),
  slug: z.string().trim().toLowerCase().max(80).regex(SLUG_REGEX, "Slug: lowercase letters, numbers and dashes").optional().or(z.literal("")),
  shortDesc: z.string().trim().max(240).default(""),
  descriptionMd: z.string().trim().max(12000).default(""),
  category: z.enum(["apk", "pdf", "template", "prompt", "course", "service", "resource"]),
  priceInr: z.coerce.number().int().min(0).max(1_000_000),
  comparePriceInr: z.union([z.coerce.number().int().min(0).max(1_000_000), z.literal("")]).optional(),
  isFree: z.boolean().default(false),
  requireEmail: z.boolean().default(true),
  requireWhatsapp: z.boolean().default(false),
  deliveryType: z.enum(["r2_file", "external_url", "text_secret"]),
  deliveryPayload: z.string().trim().max(8000).default(""),
  deliveryFilename: z.string().trim().max(160).optional().or(z.literal("")),
  deliveryNote: z.string().trim().max(400).optional().or(z.literal("")),
  coverImageUrl: z.string().trim().max(2000).optional().or(z.literal("")),
  gallery: z.array(z.string().trim().max(2000)).max(8).default([]),
  faqs: z.array(z.object({ q: z.string().trim().min(1).max(160), a: z.string().trim().min(1).max(1200) })).max(10).default([]),
  isPublished: z.boolean().default(true),
});
export type ProductUpsertInput = z.infer<typeof productUpsertSchema>;

export const shortLinkSchema = z.object({
  id: z.string().trim().max(64).optional(),
  slug: z.string().trim().toLowerCase().min(2).max(50).regex(SLUG_REGEX, "Slug: lowercase letters, numbers and dashes"),
  targetUrl: z.string().trim().url("Enter a full URL including https://").max(2000),
  title: z.string().trim().max(80).optional().or(z.literal("")),
  utmSource: z.string().trim().max(60).optional().or(z.literal("")),
  utmMedium: z.string().trim().max(60).optional().or(z.literal("")),
  utmCampaign: z.string().trim().max(60).optional().or(z.literal("")),
  isActive: z.boolean().default(true),
});

export const leadUpdateSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().trim().max(80).optional().or(z.literal("")),
  email: z.string().trim().toLowerCase().max(254).optional().or(z.literal("")),
  phone: z.string().trim().max(24).optional().or(z.literal("")),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
});

export const bookingRuleSchema = z.object({
  id: z.string().trim().max(64).optional(),
  weekday: z.coerce.number().int().min(0).max(6),
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:mm"),
  endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:mm"),
  slotMinutes: z.coerce.number().int().min(10).max(240),
  bufferMinutes: z.coerce.number().int().min(0).max(120),
  isActive: z.boolean().default(true),
});

/* -------------------------------------------------------------------------- */
/*  Admin: automations                                                        */
/* -------------------------------------------------------------------------- */

export const automationSaveSchema = z.object({
  id: z.string().trim().max(64).optional(),
  name: z.string().trim().min(2, "Name is required").max(80),
  triggerType: triggerTypeSchema,
  postScope: postScopeSchema,
  targetMediaId: z.string().trim().max(80).optional().or(z.literal("")),
  matchMode: matchModeSchema,
  keywords: z.array(z.string().trim().min(1).max(80)).max(30).default([]),
  cooldownMinutes: z.coerce.number().int().min(0).max(10080).default(0),
  status: z.enum(["draft", "active", "paused"]).default("draft"),
  igAccountId: z.string().trim().max(64).optional().nullable().or(z.literal("")),
  flow: flowSchema,
});
export type AutomationSaveInput = z.infer<typeof automationSaveSchema>;

export const simulateSchema = z.object({
  automationId: z.string().min(1).max(64),
  triggerText: z.string().trim().min(1).max(500),
  username: z.string().trim().min(1).max(40).default("test_creator"),
  igUserId: z.string().trim().min(1).max(64).default("dryrun_user_1"),
  /** Scripted replies for waiting nodes (lead email/phone or follow confirmation). */
  replies: z.array(z.object({ nodeId: z.string().max(64).optional(), text: z.string().max(300) })).max(10).default([]),
  /** Optional override flow to test unsaved builder changes. */
  flow: flowSchema.optional(),
});

export const manualTokenSchema = z.object({
  igUserId: z.string().trim().min(3, "Instagram user ID is required").max(64),
  igUsername: z.string().trim().max(60).optional().or(z.literal("")),
  apiBase: z.enum(["graph.instagram.com", "graph.facebook.com"]),
  accessToken: z.string().trim().min(20, "Access token looks too short").max(2000),
  pageId: z.string().trim().max(64).optional().or(z.literal("")),
  tokenExpiresAt: z.string().trim().max(40).optional().or(z.literal("")),
});

export const loginSchema = z.object({
  email: emailField,
  password: z.string().min(1, "Password is required").max(200),
  next: z.string().max(300).optional().or(z.literal("")),
});

export const n8nInboundSchema = z.object({
  action: z.enum(["send_dm", "add_tag", "capture_lead"]),
  igUserId: z.string().trim().min(1).max(64).optional(),
  text: z.string().trim().max(1000).optional(),
  runId: z.string().trim().max(64).optional(),
  email: z.string().trim().max(254).optional(),
  phone: z.string().trim().max(24).optional(),
  name: z.string().trim().max(80).optional(),
  tags: z.array(z.string().trim().max(40)).max(10).optional(),
  source: z.string().trim().max(40).optional(),
});

export type N8nInboundInput = z.infer<typeof n8nInboundSchema>;
