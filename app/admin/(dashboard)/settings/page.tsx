import type { Metadata } from "next";
import {
  SettingsForm,
  type AdminIgAccount,
  type SettingsFlash,
  type SettingsFormProps,
} from "@/components/admin/SettingsForm";
import { getAdminProfile } from "@/lib/data/profile";
import { listIgAccounts } from "@/lib/data/automations";
import { getSettingsForAdmin } from "@/lib/data/settings";
import { getPaymentAdapterStatus } from "@/lib/payments";
import { siteConfig } from "@/lib/config";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Settings" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function first(value: string | string[] | undefined): string | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

function safeGraphVersion(): string | null {
  const version = process.env.META_GRAPH_API_VERSION?.trim();
  if (!version || !/^v\d+\.\d+$/.test(version)) return null;
  return version;
}

export default async function AdminSettingsPage({ searchParams }: { searchParams: SearchParams }) {
  const profile = await getAdminProfile();
  if (!profile) return null;

  const [view, accountRows, params] = await Promise.all([
    getSettingsForAdmin(profile.id),
    listIgAccounts(profile.id),
    searchParams,
  ]);

  const accounts: AdminIgAccount[] = accountRows.map((row) => ({
    id: row.id,
    igUserId: row.igUserId,
    igUsername: row.igUsername,
    apiBase: row.apiBase,
    pageId: row.pageId,
    connectedAt: row.connectedAt.toISOString(),
    tokenExpiresAt: row.tokenExpiresAt ? row.tokenExpiresAt.toISOString() : null,
    isActive: row.isActive,
  }));

  const payments = getPaymentAdapterStatus();
  const baseUrl = siteConfig.url.replace(/\/$/, "");
  const version = safeGraphVersion();
  const appIdSet = Boolean(process.env.META_APP_ID?.trim());
  const appSecretSet = Boolean(process.env.META_APP_SECRET?.trim());
  const webhookVerifyTokenSet = Boolean(process.env.META_WEBHOOK_VERIFY_TOKEN?.trim());
  const loginMode: "instagram" | "facebook" =
    (process.env.META_LOGIN_MODE || "instagram").trim().toLowerCase() === "facebook" ? "facebook" : "instagram";
  const oauthRedirect = process.env.META_OAUTH_REDIRECT_URI?.trim() || `${baseUrl}/api/auth/instagram/callback`;

  const flash: SettingsFlash = {
    connected: first(params.ig) === "connected",
    user: first(params.ig_user),
    warning: first(params.ig_warning),
    error: first(params.ig_error),
  };

  const formProps: SettingsFormProps = {
    initialValues: view.values,
    initialSecretsSet: view.secretsSet,
    accounts,
    payments,
    urls: {
      webhook: `${baseUrl}/api/webhooks/instagram`,
      deletionCallback: `${baseUrl}/api/webhooks/meta-data-deletion`,
      n8nInbound: `${baseUrl}/api/webhooks/n8n`,
      paymentWebhook: `${baseUrl}/api/webhooks/payment`,
      oauthRedirect,
      bookingPage: `${baseUrl}/book`,
    },
    meta: {
      configured: appIdSet && appSecretSet && Boolean(version),
      appIdSet,
      appSecretSet,
      webhookVerifyTokenSet,
      loginMode,
      version,
    },
    flash,
  };

  return <SettingsForm {...formProps} />;
}
