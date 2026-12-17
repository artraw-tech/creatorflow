/**
 * Settings registry. Values can be overridden per profile from /admin/settings.
 * Secret values are AES-256-GCM encrypted in app_settings.value by the data layer.
 */

export type SettingKey =
  | "upi_id"
  | "upi_payee_name"
  | "whatsapp_number"
  | "n8n_webhook_url"
  | "n8n_shared_secret"
  | "ai_provider"
  | "ai_model"
  | "gemini_api_key"
  | "groq_api_key"
  | "openrouter_api_key"
  | "nvidia_api_key"
  | "razorpay_enabled"
  | "cashfree_enabled"
  | "booking_min_notice_minutes"
  | "booking_days_ahead"
  | "booking_meeting_template";

export type SettingDefinition = {
  key: SettingKey;
  label: string;
  group: "checkout" | "n8n" | "ai" | "payments" | "booking";
  secret: boolean;
  /** Environment fallback read at runtime. */
  env: string;
  defaultValue: string;
  placeholder?: string;
  help?: string;
};

export const SETTING_DEFINITIONS: SettingDefinition[] = [
  {
    key: "upi_id",
    label: "UPI ID (VPA)",
    group: "checkout",
    secret: false,
    env: "UPI_ID",
    defaultValue: "",
    placeholder: "yourname@upi",
    help: "Used to build zero-fee UPI QR codes and deep links. Leave empty to use the env value.",
  },
  {
    key: "upi_payee_name",
    label: "UPI payee name",
    group: "checkout",
    secret: false,
    env: "UPI_PAYEE_NAME",
    defaultValue: "",
    placeholder: "Your Name or Brand",
  },
  {
    key: "whatsapp_number",
    label: "WhatsApp number",
    group: "checkout",
    secret: false,
    env: "WHATSAPP_NUMBER",
    defaultValue: "",
    placeholder: "91XXXXXXXXXX",
    help: "Digits with country code. Used for bio CTA and product inquiries.",
  },
  {
    key: "n8n_webhook_url",
    label: "n8n outbound webhook URL",
    group: "n8n",
    secret: false,
    env: "N8N_WEBHOOK_URL",
    defaultValue: "",
    placeholder: "https://your-n8n.example.com/webhook/creatorflow",
  },
  {
    key: "n8n_shared_secret",
    label: "n8n HMAC shared secret",
    group: "n8n",
    secret: true,
    env: "N8N_WEBHOOK_SECRET",
    defaultValue: "",
    help: "Signs outbound requests (X-CreatorFlow-Signature) and verifies inbound /api/webhooks/n8n calls.",
  },
  {
    key: "ai_provider",
    label: "AI provider",
    group: "ai",
    secret: false,
    env: "AI_PROVIDER",
    defaultValue: "none",
    placeholder: "none | gemini | groq | openrouter | nvidia",
  },
  { key: "ai_model", label: "AI model", group: "ai", secret: false, env: "AI_MODEL", defaultValue: "", placeholder: "gemini-2.0-flash / llama-3.3-70b-versatile" },
  { key: "gemini_api_key", label: "Google Gemini API key", group: "ai", secret: true, env: "GEMINI_API_KEY", defaultValue: "", placeholder: "AIza..." },
  { key: "groq_api_key", label: "Groq API key", group: "ai", secret: true, env: "GROQ_API_KEY", defaultValue: "", placeholder: "gsk_..." },
  { key: "openrouter_api_key", label: "OpenRouter API key", group: "ai", secret: true, env: "OPENROUTER_API_KEY", defaultValue: "", placeholder: "sk-or-..." },
  { key: "nvidia_api_key", label: "NVIDIA NIM API key", group: "ai", secret: true, env: "NVIDIA_API_KEY", defaultValue: "", placeholder: "nvapi-..." },
  { key: "razorpay_enabled", label: "Enable Razorpay adapter", group: "payments", secret: false, env: "RAZORPAY_ENABLED", defaultValue: "false" },
  { key: "cashfree_enabled", label: "Enable Cashfree adapter", group: "payments", secret: false, env: "CASHFREE_ENABLED", defaultValue: "false" },
  { key: "booking_min_notice_minutes", label: "Minimum notice (minutes)", group: "booking", secret: false, env: "BOOKING_MIN_NOTICE_MINUTES", defaultValue: "120" },
  { key: "booking_days_ahead", label: "Days of availability shown", group: "booking", secret: false, env: "BOOKING_DAYS_AHEAD", defaultValue: "21" },
  { key: "booking_meeting_template", label: "Meeting URL template", group: "booking", secret: false, env: "BOOKING_MEETING_URL_TEMPLATE", defaultValue: "", placeholder: "https://meet.example.com/{booking_id}" },
];

export const SETTING_MAP: Record<SettingKey, SettingDefinition> = Object.fromEntries(
  SETTING_DEFINITIONS.map((d) => [d.key, d]),
) as Record<SettingKey, SettingDefinition>;

export function settingDefault(def: SettingDefinition): string {
  const envValue = process.env[def.env]?.trim();
  if (envValue) return envValue;
  if (def.key === "upi_id") return process.env.UPI_ID?.trim() || "";
  if (def.key === "upi_payee_name") return process.env.UPI_PAYEE_NAME?.trim() || "";
  if (def.key === "whatsapp_number") return process.env.WHATSAPP_NUMBER?.trim() || "";
  if (def.key === "razorpay_enabled" || def.key === "cashfree_enabled") {
    const prefix = def.key === "razorpay_enabled" ? "RAZORPAY" : "CASHFREE";
    return Boolean(process.env[`${prefix}_WEBHOOK_SECRET`] && process.env[`${prefix}_KEY_ID`] || process.env[`${prefix}_APP_ID`]) ? "true" : "false";
  }
  return def.defaultValue;
}
