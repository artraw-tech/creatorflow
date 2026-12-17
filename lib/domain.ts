import type { CustomTheme } from "@/lib/theme";

/* -------------------------------------------------------------------------- */
/*  Profile & bio blocks                                                      */
/* -------------------------------------------------------------------------- */

export type SocialLink = {
  platform: string; // instagram | youtube | x | linkedin | whatsapp | telegram | website | email
  url: string;
  label?: string;
};

export type BioBlockType =
  | "header"
  | "link"
  | "featured"
  | "product"
  | "lead"
  | "video"
  | "divider"
  | "text"
  | "social"
  | "countdown"
  | "faq";

export const BIO_BLOCK_TYPES: { type: BioBlockType; label: string; description: string }[] = [
  { type: "header", label: "Header", description: "Avatar, name, verified badge, bio and social icons." },
  { type: "link", label: "Link Card", description: "A clickable link block with optional thumbnail and badge." },
  { type: "featured", label: "Featured Hero", description: "Pinned highlight card with image, copy and CTA." },
  { type: "product", label: "Product Card", description: "Pull a digital product or lead magnet from your store." },
  { type: "lead", label: "Lead Box", description: "Capture email / WhatsApp right on the bio page." },
  { type: "video", label: "Video Embed", description: "YouTube or Vimeo embed." },
  { type: "divider", label: "Divider", description: "Visual separator with optional label." },
  { type: "text", label: "Text", description: "Short heading + paragraph." },
  { type: "social", label: "Social Row", description: "Icon row pulled from profile social links." },
  { type: "countdown", label: "Countdown", description: "Urgency timer to a launch or offer end." },
  { type: "faq", label: "FAQ Accordion", description: "Answer common questions inline." },
];

export type BlockConfigs = {
  header: { showSocials: boolean; showVerified: boolean; avatarOverride?: string };
  link: { description?: string; badge?: string; highlight?: boolean };
  featured: { description?: string; ctaLabel?: string; imageUrl?: string; eyebrow?: string };
  product: { productSlug: string; compact?: boolean };
  lead: { headline: string; subtext?: string; ctaLabel: string; collect: "email" | "phone" | "both"; successMessage: string; tags: string[] };
  video: { embedUrl: string };
  divider: { style: "line" | "dots" | "space" };
  text: { body: string; align: "left" | "center" };
  social: { title?: string };
  countdown: { targetIso: string; expiredText: string; label: string };
  faq: { items: { q: string; a: string }[] };
};

export type AnyBlockConfig = BlockConfigs[BioBlockType];

export const DEFAULT_BLOCK_CONFIG: { [K in BioBlockType]: BlockConfigs[K] } = {
  header: { showSocials: true, showVerified: true },
  link: { description: "", badge: "", highlight: false },
  featured: { description: "", ctaLabel: "Explore now", eyebrow: "Featured" },
  product: { productSlug: "", compact: false },
  lead: {
    headline: "Get the free resource",
    subtext: "Drop your details and I'll send it instantly.",
    ctaLabel: "Send it to me",
    collect: "email",
    successMessage: "Check your inbox — it's on the way!",
    tags: ["bio-lead"],
  },
  video: { embedUrl: "" },
  divider: { style: "line" },
  text: { body: "Write something here.", align: "center" },
  social: {},
  countdown: { targetIso: new Date(Date.now() + 3 * 86400000).toISOString(), expiredText: "Offer ended", label: "Offer ends in" },
  faq: { items: [{ q: "How do I get access?", a: "Enter your email and the link arrives instantly." }] },
};

export function defaultConfigFor<T extends BioBlockType>(type: T): BlockConfigs[T] {
  return structuredClone(DEFAULT_BLOCK_CONFIG[type]);
}

export const BLOCK_TYPE_LABEL: Record<BioBlockType, string> = {
  header: "Header",
  link: "Link Card",
  featured: "Featured Hero",
  product: "Product Card",
  lead: "Lead Box",
  video: "Video Embed",
  divider: "Divider",
  text: "Text",
  social: "Social Row",
  countdown: "Countdown",
  faq: "FAQ Accordion",
};

/* -------------------------------------------------------------------------- */
/*  Store / orders                                                            */
/* -------------------------------------------------------------------------- */

export type DeliveryType = "r2_file" | "external_url" | "text_secret";
export type PaymentMethod = "free" | "upi_manual" | "whatsapp_cod" | "razorpay" | "cashfree";
export type PaymentStatus = "pending" | "awaiting_verification" | "paid" | "rejected";
export type ProductCategory = "apk" | "pdf" | "template" | "prompt" | "course" | "service" | "resource";

export const PRODUCT_CATEGORIES: { value: ProductCategory; label: string }[] = [
  { value: "resource", label: "Resource" },
  { value: "pdf", label: "PDF / Guide" },
  { value: "template", label: "Template" },
  { value: "prompt", label: "Prompt Pack" },
  { value: "course", label: "Course" },
  { value: "apk", label: "Android App" },
  { value: "service", label: "Service" },
];

export type ProductFaq = { q: string; a: string };

/** Decrypted delivery payload stored in products.delivery_payload_encrypted. */
export type DeliveryPayload =
  | { type: "r2_file"; key: string; filename?: string }
  | { type: "external_url"; url: string; note?: string }
  | { type: "text_secret"; secret: string; instructions?: string };

export type DecryptedProductPayload = {
  type: DeliveryType;
  value: string;
  filename?: string;
  note?: string;
};

/* -------------------------------------------------------------------------- */
/*  Leads, analytics, automation logs                                         */
/* -------------------------------------------------------------------------- */

export type LeadSource = "bio" | "dm" | "store" | "booking";

export type AnalyticsEventType =
  | "bio_view"
  | "block_click"
  | "short_click"
  | "product_view"
  | "lead_submit"
  | "dm_link_click"
  | "order_paid"
  | "booking_created";

export type AutomationLogActionType =
  | "public_reply"
  | "private_dm"
  | "quick_reply"
  | "follow_gate"
  | "lead_capture"
  | "ai_reply"
  | "n8n_webhook"
  | "error";

export type AutomationRunStatus = "running" | "waiting_reply" | "completed" | "failed";
export type WebhookProcessStatus = "pending" | "processing" | "done" | "failed";

export type IgApiBase = "graph.instagram.com" | "graph.facebook.com";
export type MetaLoginMode = "instagram" | "facebook";

export type OrderStatusSummary = {
  orderCode: string;
  paymentStatus: PaymentStatus;
  amountInr: number;
  productTitle: string;
  productSlug: string;
  hasDownload: boolean;
  downloadExpiresAt: Date | null;
};

export type { CustomTheme };
