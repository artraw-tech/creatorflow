import "./load-env";
import { eq, sql } from "drizzle-orm";
import { closeDb, db, getDb } from "@/lib/db";
import {
  analyticsEvents,
  automationLogs,
  automationRuns,
  automations,
  bioBlocks,
  bookingRules,
  leads,
  orders,
  products,
  profiles,
  shortLinks,
  users,
  webhookEvents,
} from "@/lib/db/schema";
import { hashPassword, passwordPolicyError } from "@/lib/auth/password";
import { newId, randomToken } from "@/lib/crypto";
import { ensureProfileForUser } from "@/lib/data/profile";
import { encodeDeliveryPayload } from "@/lib/data/products";
import { siteConfig } from "@/lib/config";
import { buildCommentDmFlow, buildStoryLeadFlow } from "@/lib/automation/default-flow";
import type { AnalyticsEventType, LeadSource, PaymentMethod, PaymentStatus, ProductCategory } from "@/lib/domain";

/**
 * Idempotent seed. Creates the admin account, creator profile, bio page,
 * store products, short links, booking rules, sample Instagram automations
 * and (unless SEED_DEMO=false) realistic demo leads / orders / analytics.
 *
 * Safe to re-run: existing rows are kept, missing ones are added.
 */
function nice(value: string, fallback: string): string {
  const trimmed = value.trim();
  if (!trimmed || /^\[.*\]$/.test(trimmed) || /X{4,}/.test(trimmed)) return fallback;
  return trimmed;
}

async function main() {
  getDb();

  /* ----------------------------- Admin user ------------------------------ */
  const adminEmail = (process.env.ADMIN_EMAIL || "admin@example.com").trim().toLowerCase();
  let adminPassword = process.env.ADMIN_PASSWORD || "";
  let generatedPassword = false;
  let user = (await db.select().from(users).where(eq(users.email, adminEmail)).limit(1))[0];

  if (!user) {
    if (!adminPassword) {
      adminPassword = `cf-${randomToken(6)}-${randomToken(6)}`;
      generatedPassword = true;
    }
    const policy = passwordPolicyError(adminPassword);
    if (policy) throw new Error(`ADMIN_PASSWORD rejected: ${policy}`);
    const [created] = await db
      .insert(users)
      .values({ id: newId("usr"), email: adminEmail, passwordHash: await hashPassword(adminPassword), role: "admin" })
      .returning();
    user = created!;
    console.log(`✓ Admin account created: ${adminEmail}`);
  } else {
    console.log(`• Admin account already exists: ${adminEmail}`);
  }

  /* ------------------------------- Profile ------------------------------- */
  const profile = await ensureProfileForUser(user.id, user.email);
  const desiredUsername = (process.env.PROFILE_USERNAME || "").trim().toLowerCase().replace(/^@/, "");
  if (desiredUsername && desiredUsername !== profile.username && /^[a-z0-9._]{2,30}$/.test(desiredUsername)) {
    const taken = (await db.select({ id: profiles.id }).from(profiles).where(eq(profiles.username, desiredUsername)).limit(1))[0];
    if (!taken || taken.id === profile.id) {
      await db.update(profiles).set({ username: desiredUsername }).where(eq(profiles.id, profile.id));
      profile.username = desiredUsername;
    }
  }
  const brandName = nice(siteConfig.brandName, "Your Brand");
  const tagline = nice(siteConfig.tagline, "Everything I create, in one place.");
  const bioText = nice(
    process.env.SEED_BIO || "",
    "I help creators grow with simple systems, free resources and digital products. Tap anything below 👇",
  );
  const socialLinks = [
    { platform: "instagram", url: `https://instagram.com/${profile.username}`, label: "Instagram" },
    { platform: "youtube", url: "https://youtube.com/@yourchannel", label: "YouTube" },
    { platform: "x", url: "https://x.com/yourhandle", label: "X / Twitter" },
    { platform: "linkedin", url: "https://linkedin.com/in/yourhandle", label: "LinkedIn" },
    { platform: "website", url: `mailto:${adminEmail}`, label: "Email" },
  ];
  await db
    .update(profiles)
    .set({
      displayName: brandName === "Your Brand" ? "Your Brand" : brandName,
      bio: bioText,
      verifiedBadge: true,
      themePreset: (process.env.DEFAULT_THEME_PRESET || "creator-dark") as "creator-dark",
      socialLinksJson: socialLinks,
      updatedAt: new Date(),
    })
    .where(eq(profiles.id, profile.id));

  /* ------------------------------ Products ------------------------------- */
  type SeedProduct = {
    slug: string;
    title: string;
    shortDesc: string;
    descriptionMd: string;
    category: ProductCategory;
    priceInr: number;
    comparePriceInr: number | null;
    isFree: boolean;
    delivery: { type: "external_url"; value: string; note?: string } | { type: "text_secret"; value: string; note?: string };
    faqs: { q: string; a: string }[];
  };
  const seedProducts: SeedProduct[] = [
    {
      slug: "reels-hook-vault",
      title: "Reels Hook Vault (Free)",
      shortDesc: "50 plug-and-play hook formulas that stop the scroll in 3 seconds.",
      descriptionMd:
        "A curated swipe file of **50 proven Instagram Reels hooks** organised by niche and goal.\n\n### What's inside\n- 10 curiosity hooks\n- 10 result-first hooks\n- 10 contrarian hooks\n- 10 story hooks\n- 10 problem-solution hooks\n\nEach hook comes with a one-line example so you can film today.",
      category: "resource",
      priceInr: 0,
      comparePriceInr: null,
      isFree: true,
      delivery: { type: "external_url", value: "https://example.com/creatorflow/free-reels-hook-vault", note: "Opens a downloadable PDF." },
      faqs: [
        { q: "Is it really free?", a: "Yes. Enter your email on the checkout page (₹0) and the link is delivered instantly." },
        { q: "Can I use these hooks commercially?", a: "Yes, adapt them for your own reels and client work." },
      ],
    },
    {
      slug: "instagram-automation-playbook",
      title: "Instagram Automation Playbook",
      shortDesc: "Build comment-to-DM funnels with the official Meta API — legally and safely.",
      descriptionMd:
        "A practical 40-page PDF + Notion checklist that walks you through setting up official Instagram automation.\n\n- Meta app + webhooks explained in plain English\n- 12 DM flow templates\n- Follow-gate scripts that don't feel spammy\n- DM script library for launches\n- Compliance checklist (24h window, private replies, rate limits)",
      category: "pdf",
      priceInr: 499,
      comparePriceInr: 999,
      isFree: false,
      delivery: { type: "external_url", value: "https://example.com/creatorflow/automation-playbook.pdf", note: "Downloads the 40-page PDF." },
      faqs: [
        { q: "How do I receive the PDF?", a: "Pay via UPI, submit your 12-digit UTR, and your download link appears as soon as payment is verified." },
        { q: "Is this for Indian creators?", a: "Yes. Payment is via zero-fee UPI and examples are made for Indian creators." },
      ],
    },
    {
      slug: "notion-creator-os",
      title: "Notion Creator OS Template",
      shortDesc: "One dashboard for content calendar, sponsors, leads and revenue.",
      descriptionMd:
        "Run your entire creator business from one Notion dashboard.\n\n- Content calendar with idea bank\n- Sponsor pipeline with invoices\n- Lead CRM synced with your DMs\n- Monthly revenue tracker\n\nAfter your UPI payment is verified you receive an unlock code and the duplicate link.",
      category: "template",
      priceInr: 299,
      comparePriceInr: 599,
      isFree: false,
      delivery: {
        type: "text_secret",
        value: "https://notion.so/templates/creator-os — unlock code: CFOS-2026-DEMO",
        note: "Duplicate the template, then paste the unlock code on the Notion page.",
      },
      faqs: [],
    },
    {
      slug: "1-on-1-creator-strategy-call",
      title: "1:1 Creator Strategy Call (45 min)",
      shortDesc: "A focused video call to fix your content mix, monetisation and Instagram funnel.",
      descriptionMd:
        "A 45-minute strategy call over Google Meet / Jitsi.\n\n**We will cover:**\n- Your niche and positioning\n- Content pillars and hook strategy\n- How to monetise with digital products and DMs\n- A 30-day action plan\n\nAfter payment is verified, I send a personal booking link within 12 hours.",
      category: "service",
      priceInr: 1499,
      comparePriceInr: 2499,
      isFree: false,
      delivery: { type: "external_url", value: "https://cal.com/yourhandle/strategy-call", note: "Pick a slot that works for you." },
      faqs: [
        { q: "How long is the call?", a: "45 minutes, recorded and shared with you." },
        { q: "Are refunds available?", a: "Reschedule for free up to 12 hours before the call." },
      ],
    },
  ];

  for (const p of seedProducts) {
    const existing = (await db.select({ id: products.id }).from(products).where(eq(products.slug, p.slug)).limit(1))[0];
    if (existing) continue;
    await db.insert(products).values({
      id: newId("prd"),
      profileId: profile.id,
      slug: p.slug,
      title: p.title,
      shortDesc: p.shortDesc,
      descriptionMd: p.descriptionMd,
      category: p.category,
      priceInr: p.priceInr,
      comparePriceInr: p.comparePriceInr,
      isFree: p.isFree,
      requireEmail: true,
      requireWhatsapp: p.category === "service",
      deliveryType: p.delivery.type,
      deliveryPayloadEncrypted: encodeDeliveryPayload({
        type: p.delivery.type,
        value: p.delivery.value,
        note: p.delivery.note,
      }),
      coverImageUrl: null,
      galleryJson: [],
      faqJson: p.faqs,
      isPublished: true,
    });
  }
  const productRow = async (slug: string) =>
    (await db.select().from(products).where(eq(products.slug, slug)).limit(1))[0]!;

  /* ----------------------------- Bio blocks ------------------------------ */
  const existingBlocks = await db.select({ id: bioBlocks.id }).from(bioBlocks).where(eq(bioBlocks.profileId, profile.id)).limit(1);
  if (existingBlocks.length === 0) {
    const blocks: Array<{
      type: "header" | "featured" | "product" | "lead" | "video" | "divider" | "social" | "countdown" | "faq" | "text" | "link";
      title?: string;
      subtitle?: string;
      url?: string;
      badgeText?: string;
      configJson: Record<string, unknown>;
    }> = [
      { type: "header", configJson: { showSocials: true, showVerified: true } },
      {
        type: "featured",
        title: "Free Reels Hook Vault",
        subtitle: "50 scroll-stopping hook formulas — updated for 2026. Grab it free below.",
        badgeText: "FREE",
        url: "/store/reels-hook-vault",
        configJson: { eyebrow: "Free download", ctaLabel: "Get the free vault", description: "" },
      },
      {
        type: "product",
        title: "Instagram Automation Playbook",
        url: "/store/instagram-automation-playbook",
        configJson: { productSlug: "instagram-automation-playbook", compact: false },
      },
      {
        type: "product",
        title: "Notion Creator OS Template",
        url: "/store/notion-creator-os",
        configJson: { productSlug: "notion-creator-os", compact: false },
      },
      {
        type: "lead",
        title: "Weekly creator notes",
        subtitle: "One practical growth idea every Friday. No spam, unsubscribe anytime.",
        configJson: {
          headline: "Get the Friday creator note",
          subtext: "One practical growth idea every Friday. No spam.",
          ctaLabel: "Send me the notes",
          collect: "email",
          successMessage: "You're in! Check your inbox on Friday.",
          tags: ["newsletter", "bio-lead"],
        },
      },
      {
        type: "video",
        title: "Watch: How comment-to-DM automation works",
        configJson: { embedUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" },
      },
      { type: "divider", configJson: { style: "dots" } },
      {
        type: "product",
        title: "1:1 Creator Strategy Call",
        url: "/store/1-on-1-creator-strategy-call",
        configJson: { productSlug: "1-on-1-creator-strategy-call", compact: true },
      },
      { type: "social", title: "Find me online", configJson: {} },
      {
        type: "faq",
        title: "Quick answers",
        configJson: {
          items: [
            { q: "How do I get my free download?", a: "Tap the free vault card, enter your email and the download link appears instantly (and in your inbox)." },
            { q: "Which payment methods do you accept?", a: "UPI (GPay / PhonePe / Paytm) with manual verification, and WhatsApp inquiry for services." },
            { q: "How fast is UPI verified?", a: "Usually within a few hours. You'll get the download link by email as soon as it's approved." },
          ],
        },
      },
    ];
    let order = 0;
    for (const block of blocks) {
      await db.insert(bioBlocks).values({
        id: newId("blk"),
        profileId: profile.id,
        type: block.type,
        title: block.title ?? null,
        subtitle: block.subtitle ?? null,
        url: block.url ?? null,
        thumbnailUrl: null,
        badgeText: block.badgeText ?? null,
        configJson: block.configJson,
        sortOrder: order++,
        isActive: true,
      });
    }
    console.log(`✓ Seeded ${blocks.length} bio blocks`);
  }

  /* ----------------------------- Short links ----------------------------- */
  const seedLinks = [
    { slug: "guide", targetUrl: "https://example.com/creatorflow/free-reels-hook-vault", title: "Free Reels Hook Vault", utmSource: "instagram", utmMedium: "dm", utmCampaign: "comment-link" },
    { slug: "youtube", targetUrl: "https://youtube.com/@yourchannel", title: "Latest YouTube video", utmSource: "instagram", utmMedium: "bio", utmCampaign: "" },
    { slug: "newsletter", targetUrl: "https://example.com/newsletter", title: "Weekly creator notes", utmSource: "instagram", utmMedium: "dm", utmCampaign: "newsletter" },
  ];
  for (const link of seedLinks) {
    const existing = (await db.select({ id: shortLinks.id }).from(shortLinks).where(eq(shortLinks.slug, link.slug)).limit(1))[0];
    if (existing) continue;
    await db.insert(shortLinks).values({
      id: newId("lnk"),
      profileId: profile.id,
      slug: link.slug,
      targetUrl: link.targetUrl,
      title: link.title,
      utmSource: link.utmSource || null,
      utmMedium: link.utmMedium || null,
      utmCampaign: link.utmCampaign || null,
      isActive: true,
    });
  }

  /* --------------------------- Booking rules ----------------------------- */
  const existingRules = await db.select({ id: bookingRules.id }).from(bookingRules).where(eq(bookingRules.profileId, profile.id)).limit(1);
  if (existingRules.length === 0) {
    for (let weekday = 0; weekday <= 6; weekday++) {
      if (weekday === 0 || weekday === 6) continue; // Mon–Fri by default
      await db.insert(bookingRules).values({
        id: newId("brl"),
        profileId: profile.id,
        weekday,
        startTime: "10:00",
        endTime: "18:00",
        slotMinutes: 30,
        bufferMinutes: 10,
        isActive: true,
      });
    }
    console.log("✓ Seeded Mon–Fri booking rules (10:00–18:00 IST, 30 min slots)");
  }

  /* ----------------------------- Automations ----------------------------- */
  const existingAutomations = await db.select({ id: automations.id }).from(automations).where(eq(automations.profileId, profile.id));
  if (existingAutomations.length === 0) {
    await db.insert(automations).values([
      {
        id: newId("aut"),
        profileId: profile.id,
        igAccountId: null,
        name: "Comment 'LINK' → Free Guide DM",
        triggerType: "comment",
        postScope: "any",
        targetMediaId: null,
        matchMode: "contains",
        keywordsJson: ["LINK", "GUIDE", "FREE"],
        cooldownMinutes: 60,
        flowJson: buildCommentDmFlow({ linkSlug: "guide", resourceName: "Reels Hook Vault" }),
        status: "draft",
      },
      {
        id: newId("aut"),
        profileId: profile.id,
        igAccountId: null,
        name: "Story Reply 'GUIDE' → Email → Follow Gate",
        triggerType: "story_reply",
        postScope: "any",
        targetMediaId: null,
        matchMode: "contains",
        keywordsJson: ["GUIDE", "LINK", "FREE"],
        cooldownMinutes: 0,
        flowJson: buildStoryLeadFlow({ linkSlug: "guide", username: profile.username, resourceName: "Reels Hook Vault" }),
        status: "draft",
      },
    ]);
    console.log("✓ Seeded 2 sample Instagram automations (draft — activate after connecting your account)");
  }

  /* ------------------------------ Demo data ------------------------------ */
  if (process.env.SEED_DEMO !== "false") {
    const existingLeads = await db.select({ id: leads.id }).from(leads).where(eq(leads.profileId, profile.id)).limit(1);
    if (existingLeads.length === 0) {
      const now = Date.now();
      const demoLeads: Array<{ name: string; email: string; phone?: string; igUsername?: string; igUserId?: string; source: LeadSource; tags: string[]; hoursAgo: number }> = [
        { name: "Ananya Sharma", email: "ananya.sharma@example.com", phone: "919876543210", igUsername: "ananya.creates", igUserId: "demo_ig_1001", source: "dm", tags: ["story-lead", "guide", "hot"], hoursAgo: 2 },
        { name: "Rohan Verma", email: "rohan.verma@example.com", phone: "919812345678", source: "bio", tags: ["newsletter", "bio-lead"], hoursAgo: 7 },
        { name: "Priya Nair", email: "priya.nair@example.com", igUsername: "priya.films", igUserId: "demo_ig_1002", source: "store", tags: ["buyer", "playbook"], hoursAgo: 26 },
        { name: "Kabir Singh", email: "kabir.singh@example.com", phone: "919900112233", igUsername: "kabir.edits", igUserId: "demo_ig_1003", source: "dm", tags: ["comment-link"], hoursAgo: 49 },
        { name: "Meera Iyer", email: "meera.iyer@example.com", source: "bio", tags: ["bio-lead", "freebie"], hoursAgo: 78 },
        { name: "Arjun Patel", email: "arjun.patel@example.com", phone: "919955667788", source: "booking", tags: ["strategy-call"], hoursAgo: 120 },
        { name: "Sneha Rao", email: "sneha.rao@example.com", igUsername: "sneha.creates", igUserId: "demo_ig_1004", source: "dm", tags: ["story-lead", "warm"], hoursAgo: 150 },
      ];
      for (const lead of demoLeads) {
        await db.insert(leads).values({
          id: newId("led"),
          profileId: profile.id,
          name: lead.name,
          email: lead.email,
          phone: lead.phone ?? null,
          igUsername: lead.igUsername ?? null,
          igUserId: lead.igUserId ?? null,
          source: lead.source,
          tagsJson: lead.tags,
          createdAt: new Date(now - lead.hoursAgo * 3_600_000),
        });
      }
      console.log(`✓ Seeded ${demoLeads.length} demo leads`);

      const freebie = await productRow("reels-hook-vault");
      const playbook = await productRow("instagram-automation-playbook");
      const notion = await productRow("notion-creator-os");
      const call = await productRow("1-on-1-creator-strategy-call");
      const demoOrders: Array<{
        code: string; productId: string; amount: number; method: PaymentMethod; status: PaymentStatus;
        name: string; email: string; utr?: string; hoursAgo: number; downloads?: number;
      }> = [
        { code: "CF-DEMO24A", productId: freebie.id, amount: 0, method: "free", status: "paid", name: "Rohan Verma", email: "rohan.verma@example.com", hoursAgo: 7, downloads: 1 },
        { code: "CF-DEMO25B", productId: playbook.id, amount: 499, method: "upi_manual", status: "paid", name: "Priya Nair", email: "priya.nair@example.com", utr: "402918374651", hoursAgo: 23, downloads: 2 },
        { code: "CF-DEMO26C", productId: notion.id, amount: 299, method: "upi_manual", status: "awaiting_verification", name: "Kunal Joshi", email: "kunal.joshi@example.com", utr: "405561234987", hoursAgo: 1 },
        { code: "CF-DEMO27D", productId: call.id, amount: 1499, method: "upi_manual", status: "awaiting_verification", name: "Ishita Bose", email: "ishita.bose@example.com", utr: "408812345610", hoursAgo: 4 },
        { code: "CF-DEMO28E", productId: playbook.id, amount: 499, method: "upi_manual", status: "rejected", name: "Vikram Reddy", email: "vikram.reddy@example.com", utr: "400000000000", hoursAgo: 52 },
      ];
      for (const o of demoOrders) {
        const created = new Date(now - o.hoursAgo * 3_600_000);
        await db.insert(orders).values({
          id: newId("ord"),
          orderCode: o.code,
          productId: o.productId,
          buyerName: o.name,
          buyerEmail: o.email,
          buyerPhone: null,
          amountInr: o.amount,
          paymentMethod: o.method,
          utrReference: o.utr ?? null,
          paymentStatus: o.status,
          downloadToken: o.status === "paid" ? randomToken(12) : null,
          downloadExpiresAt: o.status === "paid" ? new Date(created.getTime() + 7 * 86_400_000) : null,
          downloadCount: o.downloads ?? 0,
          maxDownloads: 8,
          paidAt: o.status === "paid" ? new Date(created.getTime() + (o.amount > 0 ? 20 * 60_000 : 0)) : null,
          createdAt: created,
        });
      }
      console.log(`✓ Seeded ${demoOrders.length} demo orders`);
    }

    const analyticsCount = (await db.select({ count: sql<number>`count(*)::int` }).from(analyticsEvents).where(eq(analyticsEvents.profileId, profile.id)))[0]?.count ?? 0;
    if (analyticsCount === 0) {
      // Deterministic pseudo-random generator so demo charts look similar across seeds.
      let state = 987654321;
      const rand = () => {
        state = (state * 1664525 + 1013904223) % 4294967296;
        return state / 4294967296;
      };
      const now = new Date();
      const referrers = ["https://www.instagram.com/", "https://www.instagram.com/", "https://www.instagram.com/", "https://l.instagram.com/", "https://www.google.com/", "https://t.co/", ""];
      const utms = [
        { source: "instagram", medium: "bio", campaign: "profile" },
        { source: "instagram", medium: "story", campaign: "launch" },
        { source: "", medium: "", campaign: "" },
        { source: "instagram", medium: "dm", campaign: "comment-link" },
      ];
      const rows: Array<typeof analyticsEvents.$inferInsert> = [];
      const devices: Array<"mobile" | "tablet" | "desktop"> = ["mobile", "mobile", "mobile", "mobile", "desktop", "tablet"];
      for (let day = 29; day >= 0; day--) {
        const date = new Date(now.getTime() - day * 86_400_000);
        const growth = 1 + (29 - day) * 0.022; // gentle upward trend
        const views = Math.round((28 + rand() * 26) * growth);
        const mobileShare = 0.82;
        for (let i = 0; i < views; i++) {
          const isMobile = rand() < mobileShare;
          const at = new Date(date);
          at.setUTCHours(3 + Math.floor(rand() * 16), Math.floor(rand() * 60), Math.floor(rand() * 60), 0);
          if (at.getTime() > now.getTime()) continue;
          const ref = referrers[Math.floor(rand() * referrers.length)]!;
          const utm = utms[Math.floor(rand() * utms.length)]!;
          rows.push({
            id: newId("evt"),
            profileId: profile.id,
            eventType: "bio_view" as AnalyticsEventType,
            referrer: ref || null,
            utmSource: utm.source || null,
            utmMedium: utm.medium || null,
            utmCampaign: utm.campaign || null,
            deviceType: isMobile ? "mobile" : devices[Math.floor(rand() * devices.length)]!,
            countryCode: "IN",
            createdAt: at,
          });
        }
        const clicks = Math.round(views * (0.24 + rand() * 0.12));
        for (let i = 0; i < clicks; i++) {
          const at = new Date(date);
          at.setUTCHours(3 + Math.floor(rand() * 16), Math.floor(rand() * 60), Math.floor(rand() * 60), 0);
          if (at.getTime() > now.getTime()) continue;
          const kind = rand();
          const eventType: AnalyticsEventType = kind < 0.62 ? "block_click" : kind < 0.82 ? "short_click" : kind < 0.94 ? "product_view" : "dm_link_click";
          rows.push({
            id: newId("evt"),
            profileId: profile.id,
            eventType,
            refId: eventType === "product_view" ? "reels-hook-vault" : eventType === "short_click" ? "guide" : "featured",
            deviceType: rand() < 0.85 ? "mobile" : "desktop",
            countryCode: "IN",
            createdAt: at,
          });
        }
      }
      // Chunk inserts so PGlite's parameter limit is never reached.
      for (let i = 0; i < rows.length; i += 100) {
        await db.insert(analyticsEvents).values(rows.slice(i, i + 100));
      }
      console.log(`✓ Seeded ${rows.length} demo analytics events (30 days)`);
    }

    const sampleRun = (await db.select({ id: automationRuns.id }).from(automationRuns).limit(1))[0];
    const firstAutomation = (await db.select().from(automations).where(eq(automations.profileId, profile.id)).limit(1))[0];
    if (!sampleRun && firstAutomation) {
      const runId = newId("run");
      const evtId = newId("whk");
      const at = new Date(Date.now() - 3 * 3_600_000);
      await db.insert(webhookEvents).values({
        id: evtId,
        provider: "instagram",
        externalEventId: `seed:comment:${runId}`,
        payloadJson: { object: "instagram", entry: [{ id: "demo_ig_account", changes: [{ field: "comments", value: { id: "demo_comment_1", text: "LINK please!" } }] }] },
        signatureValid: true,
        processStatus: "done",
        processedAt: at,
      });
      await db.insert(automationRuns).values({
        id: runId,
        automationId: firstAutomation.id,
        webhookEventId: evtId,
        igUserId: "demo_ig_1001",
        igUsername: "ananya.creates",
        triggerText: "LINK please!",
        currentNodeId: "end-1",
        stateJson: {
          vars: { comment_id: "demo_comment_1", username: "ananya.creates", trigger_text: "LINK please!", privateReplySent: "1" },
          collected: { igUsername: "ananya.creates" },
          history: [
            { nodeId: "trigger-1", type: "trigger", at: at.toISOString(), summary: "Triggered" },
            { nodeId: "condition-1", type: "condition", at: at.toISOString(), summary: 'Matched "LINK"' },
            { nodeId: "public-reply-1", type: "public_reply", at: at.toISOString(), summary: "Public reply posted" },
            { nodeId: "send-dm-1", type: "send_dm", at: at.toISOString(), summary: "DM sent" },
          ],
        },
        status: "completed",
        lastActionAt: at,
        expiresAt: new Date(at.getTime() + 86_400_000),
        createdAt: at,
      });
      await db.insert(automationLogs).values([
        {
          id: newId("log"),
          runId,
          automationId: firstAutomation.id,
          igUserId: "demo_ig_1001",
          actionType: "public_reply",
          requestSummaryJson: { label: "Public comment reply", textPreview: "Just sent it to your DMs! 📩", commentId: "demo_comment_1" },
          responseStatus: 200,
          createdAt: at,
        },
        {
          id: newId("log"),
          runId,
          automationId: firstAutomation.id,
          igUserId: "demo_ig_1001",
          actionType: "private_dm",
          requestSummaryJson: { label: "Automated DM", textPreview: "Hey Ananya 👋 Here's the Reels Hook Vault…", delivery: "private_reply(comment_id)" },
          responseStatus: 200,
          createdAt: new Date(at.getTime() + 1200),
        },
      ]);
      await db
        .update(automations)
        .set({ statsTriggers: 1, statsDmsSent: 1 })
        .where(eq(automations.id, firstAutomation.id));
    }
  }

  /* ------------------------------ Summary -------------------------------- */
  console.log("\n──────────────────────────────────────────────────────────────");
  console.log(" CreatorFlow seed complete");
  console.log(` Bio page:      ${siteConfig.url}/@${profile.username} (also ${siteConfig.url}/)`);
  console.log(` Admin login:   ${siteConfig.url}/admin/login`);
  console.log(` Admin email:   ${adminEmail}`);
  if (generatedPassword) {
    console.log(" Admin password (shown once — save it now):");
    console.log(`   ${adminPassword}`);
  } else if (!user) {
    console.log(" Admin password: (set in ADMIN_PASSWORD)");
  }
  console.log(` Store:         ${siteConfig.url}/store`);
  console.log(` Booking:       ${siteConfig.url}/book`);
  console.log("──────────────────────────────────────────────────────────────\n");
}

main()
  .catch((error) => {
    console.error("Seed failed:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDb();
  });
