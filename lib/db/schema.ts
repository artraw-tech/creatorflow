import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import type { CustomTheme } from "@/lib/theme";
import type {
  AnalyticsEventType,
  AutomationLogActionType,
  AutomationRunStatus,
  BioBlockType,
  DeliveryType,
  IgApiBase,
  LeadSource,
  PaymentMethod,
  PaymentStatus,
  ProductCategory,
  ProductFaq,
  SocialLink,
  WebhookProcessStatus,
} from "@/lib/domain";
import type {
  AutomationFlow,
  AutomationState,
  AutomationStatus,
  MatchMode,
  PostScope,
  TriggerType,
} from "@/lib/automation/types";

const createdAt = () => timestamp("created_at", { withTimezone: true }).defaultNow().notNull();

/* 1. Admin / operator accounts ------------------------------------------------ */
export const users = pgTable("users", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: text("role").notNull().default("admin"),
  createdAt: createdAt(),
});

/* 2. Creator profiles --------------------------------------------------------- */
export const profiles = pgTable(
  "profiles",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    username: text("username").notNull().unique(),
    displayName: text("display_name").notNull(),
    bio: text("bio").notNull().default(""),
    avatarUrl: text("avatar_url"),
    verifiedBadge: boolean("verified_badge").notNull().default(false),
    themePreset: text("theme_preset").notNull().default("creator-dark"),
    customThemeJson: jsonb("custom_theme_json").$type<CustomTheme>().notNull().default(sql`'{}'::jsonb`),
    socialLinksJson: jsonb("social_links_json").$type<SocialLink[]>().notNull().default(sql`'[]'::jsonb`),
    seoTitle: text("seo_title"),
    seoDescription: text("seo_description"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("profiles_user_idx").on(t.userId)],
);

/* 3. Bio page blocks ---------------------------------------------------------- */
export const bioBlocks = pgTable(
  "bio_blocks",
  {
    id: text("id").primaryKey(),
    profileId: text("profile_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    type: text("type").$type<BioBlockType>().notNull(),
    title: text("title"),
    subtitle: text("subtitle"),
    url: text("url"),
    thumbnailUrl: text("thumbnail_url"),
    badgeText: text("badge_text"),
    configJson: jsonb("config_json").$type<Record<string, unknown>>().notNull().default(sql`'{}'::jsonb`),
    scheduleStart: timestamp("schedule_start", { withTimezone: true }),
    scheduleEnd: timestamp("schedule_end", { withTimezone: true }),
    sortOrder: integer("sort_order").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [index("bio_blocks_profile_sort_idx").on(t.profileId, t.sortOrder)],
);

/* 4. Smart short links (/go/[slug]) ------------------------------------------- */
export const shortLinks = pgTable(
  "short_links",
  {
    id: text("id").primaryKey(),
    profileId: text("profile_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    slug: text("slug").notNull().unique(),
    targetUrl: text("target_url").notNull(),
    title: text("title"),
    utmSource: text("utm_source"),
    utmMedium: text("utm_medium"),
    utmCampaign: text("utm_campaign"),
    clickCount: integer("click_count").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [index("short_links_profile_idx").on(t.profileId)],
);

/* 5. Digital products / lead magnets / services ------------------------------- */
export const products = pgTable(
  "products",
  {
    id: text("id").primaryKey(),
    profileId: text("profile_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    slug: text("slug").notNull().unique(),
    title: text("title").notNull(),
    shortDesc: text("short_desc").notNull().default(""),
    descriptionMd: text("description_md").notNull().default(""),
    category: text("category").$type<ProductCategory>().notNull().default("resource"),
    priceInr: integer("price_inr").notNull().default(0),
    comparePriceInr: integer("compare_price_inr"),
    isFree: boolean("is_free").notNull().default(false),
    requireEmail: boolean("require_email").notNull().default(true),
    requireWhatsapp: boolean("require_whatsapp").notNull().default(false),
    deliveryType: text("delivery_type").$type<DeliveryType>().notNull().default("external_url"),
    deliveryPayloadEncrypted: text("delivery_payload_encrypted").notNull().default(""),
    coverImageUrl: text("cover_image_url"),
    galleryJson: jsonb("gallery_json").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    faqJson: jsonb("faq_json").$type<ProductFaq[]>().notNull().default(sql`'[]'::jsonb`),
    isPublished: boolean("is_published").notNull().default(true),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("products_profile_published_idx").on(t.profileId, t.isPublished),
    index("products_category_idx").on(t.category),
  ],
);

/* 6. Orders (free, manual UPI, gateway) --------------------------------------- */
export const orders = pgTable(
  "orders",
  {
    id: text("id").primaryKey(),
    orderCode: text("order_code").notNull().unique(),
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    buyerName: text("buyer_name").notNull(),
    buyerEmail: text("buyer_email").notNull(),
    buyerPhone: text("buyer_phone"),
    amountInr: integer("amount_inr").notNull().default(0),
    paymentMethod: text("payment_method").$type<PaymentMethod>().notNull().default("free"),
    utrReference: text("utr_reference"),
    paymentStatus: text("payment_status").$type<PaymentStatus>().notNull().default("pending"),
    gatewayOrderId: text("gateway_order_id"),
    downloadToken: text("download_token"),
    downloadExpiresAt: timestamp("download_expires_at", { withTimezone: true }),
    downloadCount: integer("download_count").notNull().default(0),
    maxDownloads: integer("max_downloads").notNull().default(8),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    index("orders_product_idx").on(t.productId),
    index("orders_status_idx").on(t.paymentStatus),
    index("orders_email_idx").on(t.buyerEmail),
    index("orders_created_idx").on(t.createdAt),
  ],
);

/* 7. Leads / CRM -------------------------------------------------------------- */
export const leads = pgTable(
  "leads",
  {
    id: text("id").primaryKey(),
    profileId: text("profile_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    name: text("name"),
    email: text("email"),
    phone: text("phone"),
    igUserId: text("ig_user_id"),
    igUsername: text("ig_username"),
    source: text("source").$type<LeadSource>().notNull().default("bio"),
    sourceRefId: text("source_ref_id"),
    tagsJson: jsonb("tags_json").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    createdAt: createdAt(),
  },
  (t) => [
    index("leads_profile_idx").on(t.profileId, t.createdAt),
    index("leads_email_idx").on(t.email),
    index("leads_ig_idx").on(t.igUserId),
    index("leads_phone_idx").on(t.phone),
  ],
);

/* 8. Booking availability rules ----------------------------------------------- */
export const bookingRules = pgTable(
  "booking_rules",
  {
    id: text("id").primaryKey(),
    profileId: text("profile_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    weekday: integer("weekday").notNull(), // 0 = Sunday … 6 = Saturday
    startTime: text("start_time").notNull().default("10:00"), // local wall time
    endTime: text("end_time").notNull().default("18:00"),
    slotMinutes: integer("slot_minutes").notNull().default(30),
    bufferMinutes: integer("buffer_minutes").notNull().default(10),
    isActive: boolean("is_active").notNull().default(true),
  },
  (t) => [index("booking_rules_profile_weekday_idx").on(t.profileId, t.weekday)],
);

/* 9. Booked sessions ---------------------------------------------------------- */
export const bookings = pgTable(
  "bookings",
  {
    id: text("id").primaryKey(),
    profileId: text("profile_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    email: text("email").notNull(),
    phone: text("phone"),
    topic: text("topic").notNull(),
    notes: text("notes"),
    startUtc: timestamp("start_utc", { withTimezone: true }).notNull(),
    endUtc: timestamp("end_utc", { withTimezone: true }).notNull(),
    timezone: text("timezone").notNull().default("Asia/Kolkata"),
    status: text("status").$type<"confirmed" | "cancelled" | "completed">().notNull().default("confirmed"),
    meetingUrl: text("meeting_url"),
    createdAt: createdAt(),
  },
  (t) => [index("bookings_profile_start_idx").on(t.profileId, t.startUtc)],
);

/** Extra table: blackout dates for the booking calendar. */
export const bookingBlackouts = pgTable(
  "booking_blackouts",
  {
    id: text("id").primaryKey(),
    profileId: text("profile_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    date: text("date").notNull(), // YYYY-MM-DD in profile timezone
    reason: text("reason"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("booking_blackouts_profile_date_uq").on(t.profileId, t.date)],
);

/* 10. Instagram accounts (official Meta Graph API only) ----------------------- */
export const igAccounts = pgTable(
  "ig_accounts",
  {
    id: text("id").primaryKey(),
    profileId: text("profile_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    igUserId: text("ig_user_id").notNull().unique(),
    igUsername: text("ig_username").notNull().default(""),
    apiBase: text("api_base").$type<IgApiBase>().notNull().default("graph.instagram.com"),
    accessTokenEncrypted: text("access_token_encrypted").notNull(),
    tokenExpiresAt: timestamp("token_expires_at", { withTimezone: true }),
    /** Facebook Login mode: linked Page id whose token sends IG messages. */
    pageId: text("page_id"),
    connectedAt: timestamp("connected_at", { withTimezone: true }).defaultNow().notNull(),
    isActive: boolean("is_active").notNull().default(true),
  },
  (t) => [index("ig_accounts_profile_idx").on(t.profileId)],
);

/* 11. Automations ------------------------------------------------------------- */
export const automations = pgTable(
  "automations",
  {
    id: text("id").primaryKey(),
    profileId: text("profile_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    igAccountId: text("ig_account_id").references(() => igAccounts.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    triggerType: text("trigger_type").$type<TriggerType>().notNull().default("comment"),
    postScope: text("post_scope").$type<PostScope>().notNull().default("any"),
    targetMediaId: text("target_media_id"),
    matchMode: text("match_mode").$type<MatchMode>().notNull().default("contains"),
    keywordsJson: jsonb("keywords_json").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    cooldownMinutes: integer("cooldown_minutes").notNull().default(0),
    flowJson: jsonb("flow_json").$type<AutomationFlow>().notNull(),
    status: text("status").$type<AutomationStatus>().notNull().default("draft"),
    statsTriggers: integer("stats_triggers").notNull().default(0),
    statsDmsSent: integer("stats_dms_sent").notNull().default(0),
    statsClicks: integer("stats_clicks").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("automations_profile_idx").on(t.profileId),
    index("automations_account_status_idx").on(t.igAccountId, t.status),
  ],
);

/* 12. Raw webhook events (idempotency layer) ---------------------------------- */
export const webhookEvents = pgTable(
  "webhook_events",
  {
    id: text("id").primaryKey(),
    provider: text("provider").notNull().default("instagram"),
    externalEventId: text("external_event_id").notNull().unique(),
    payloadJson: jsonb("payload_json").$type<Record<string, unknown>>().notNull(),
    signatureValid: boolean("signature_valid").notNull().default(false),
    processStatus: text("process_status").$type<WebhookProcessStatus>().notNull().default("pending"),
    retryCount: integer("retry_count").notNull().default(0),
    errorMessage: text("error_message"),
    receivedAt: timestamp("received_at", { withTimezone: true }).defaultNow().notNull(),
    processedAt: timestamp("processed_at", { withTimezone: true }),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("webhook_events_queue_idx").on(t.processStatus, t.nextAttemptAt)],
);

/* 13. Automation runs (one per trigger conversation) -------------------------- */
export const automationRuns = pgTable(
  "automation_runs",
  {
    id: text("id").primaryKey(),
    automationId: text("automation_id")
      .notNull()
      .references(() => automations.id, { onDelete: "cascade" }),
    webhookEventId: text("webhook_event_id").references(() => webhookEvents.id, { onDelete: "set null" }),
    igUserId: text("ig_user_id").notNull(),
    igUsername: text("ig_username"),
    triggerText: text("trigger_text"),
    currentNodeId: text("current_node_id"),
    stateJson: jsonb("state_json").$type<AutomationState>().notNull().default(sql`'{}'::jsonb`),
    status: text("status").$type<AutomationRunStatus>().notNull().default("running"),
    lastActionAt: timestamp("last_action_at", { withTimezone: true }).defaultNow().notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    index("automation_runs_automation_user_idx").on(t.automationId, t.igUserId),
    index("automation_runs_user_status_idx").on(t.igUserId, t.status),
    index("automation_runs_created_idx").on(t.createdAt),
  ],
);

/* 14. Delivery / action logs -------------------------------------------------- */
export const automationLogs = pgTable(
  "automation_logs",
  {
    id: text("id").primaryKey(),
    runId: text("run_id").references(() => automationRuns.id, { onDelete: "set null" }),
    /** Nullable: allows inbox filtering even after a run is archived. */
    automationId: text("automation_id").references(() => automations.id, { onDelete: "set null" }),
    igUserId: text("ig_user_id"),
    actionType: text("action_type").$type<AutomationLogActionType>().notNull(),
    requestSummaryJson: jsonb("request_summary_json").$type<Record<string, unknown>>().notNull().default(sql`'{}'::jsonb`),
    responseStatus: integer("response_status"),
    errorMessage: text("error_message"),
    createdAt: createdAt(),
  },
  (t) => [
    index("automation_logs_created_idx").on(t.createdAt),
    index("automation_logs_run_idx").on(t.runId),
    index("automation_logs_type_idx").on(t.actionType),
  ],
);

/* 15. Privacy-first analytics events ------------------------------------------ */
export const analyticsEvents = pgTable(
  "analytics_events",
  {
    id: text("id").primaryKey(),
    profileId: text("profile_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    eventType: text("event_type").$type<AnalyticsEventType>().notNull(),
    refId: text("ref_id"),
    referrer: text("referrer"),
    utmSource: text("utm_source"),
    utmMedium: text("utm_medium"),
    utmCampaign: text("utm_campaign"),
    deviceType: text("device_type").$type<"mobile" | "tablet" | "desktop">(),
    countryCode: text("country_code"),
    createdAt: createdAt(),
  },
  (t) => [
    index("analytics_profile_type_created_idx").on(t.profileId, t.eventType, t.createdAt),
    index("analytics_created_idx").on(t.createdAt),
  ],
);

/* 16. Key/value app settings (secrets AES-256-GCM encrypted) ------------------ */
export const appSettings = pgTable(
  "app_settings",
  {
    id: text("id").primaryKey(),
    profileId: text("profile_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    key: text("key").notNull(),
    value: text("value").notNull().default(""),
    isSecret: boolean("is_secret").notNull().default(false),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("app_settings_profile_key_uq").on(t.profileId, t.key)],
);

/* 17. Durable job queue for delays + retries ---------------------------------- */
export const automationJobs = pgTable(
  "automation_jobs",
  {
    id: text("id").primaryKey(),
    kind: text("kind").$type<"resume_run" | "resend_dm">().notNull(),
    payloadJson: jsonb("payload_json").$type<Record<string, unknown>>().notNull().default(sql`'{}'::jsonb`),
    runAt: timestamp("run_at", { withTimezone: true }).defaultNow().notNull(),
    attempts: integer("attempts").notNull().default(0),
    status: text("status").$type<"pending" | "done" | "failed">().notNull().default("pending"),
    lastError: text("last_error"),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("automation_jobs_queue_idx").on(t.status, t.runAt)],
);

/* 18. Meta data-deletion audit trail ------------------------------------------ */
export const dataDeletionRequests = pgTable("data_deletion_requests", {
  id: text("id").primaryKey(),
  confirmationCode: text("confirmation_code").notNull().unique(),
  igUserId: text("ig_user_id"),
  email: text("email"),
  source: text("source").$type<"meta_callback" | "web_form">().notNull(),
  detailsJson: jsonb("details_json").$type<Record<string, unknown>>().notNull().default(sql`'{}'::jsonb`),
  createdAt: createdAt(),
});

/* Convenience row types ------------------------------------------------------- */
export type UserRow = typeof users.$inferSelect;
export type ProfileRow = typeof profiles.$inferSelect;
export type BioBlockRow = typeof bioBlocks.$inferSelect;
export type ShortLinkRow = typeof shortLinks.$inferSelect;
export type ProductRow = typeof products.$inferSelect;
export type OrderRow = typeof orders.$inferSelect;
export type LeadRow = typeof leads.$inferSelect;
export type BookingRuleRow = typeof bookingRules.$inferSelect;
export type BookingRow = typeof bookings.$inferSelect;
export type BookingBlackoutRow = typeof bookingBlackouts.$inferSelect;
export type IgAccountRow = typeof igAccounts.$inferSelect;
export type AutomationRow = typeof automations.$inferSelect;
export type WebhookEventRow = typeof webhookEvents.$inferSelect;
export type AutomationRunRow = typeof automationRuns.$inferSelect;
export type AutomationLogRow = typeof automationLogs.$inferSelect;
export type AnalyticsEventRow = typeof analyticsEvents.$inferSelect;
export type AppSettingRow = typeof appSettings.$inferSelect;
export type AutomationJobRow = typeof automationJobs.$inferSelect;
export type DataDeletionRow = typeof dataDeletionRequests.$inferSelect;
