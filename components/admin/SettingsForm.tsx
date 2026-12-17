"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  AtSign,
  BadgeCheck,
  Bot,
  CalendarDays,
  CheckCircle2,
  CreditCard,
  KeyRound,
  Link2,
  Loader2,
  Plug,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unplug,
  Wallet,
  Workflow,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Field, FieldHint, Input, Label, Select } from "@/components/ui/field";
import { SwitchRow } from "@/components/ui/switch";
import { CopyButton } from "@/components/public/CopyButton";
import { SETTING_DEFINITIONS, type SettingDefinition, type SettingKey } from "@/lib/settings";
import { cn, formatDateIst, formatDateTimeIst } from "@/lib/utils";

export type AdminIgAccount = {
  id: string;
  igUserId: string;
  igUsername: string;
  apiBase: "graph.instagram.com" | "graph.facebook.com";
  pageId: string | null;
  connectedAt: string;
  tokenExpiresAt: string | null;
  isActive: boolean;
};

export type SettingsFlash = {
  connected: boolean;
  user: string | null;
  warning: string | null;
  error: string | null;
};

export type SettingsFormProps = {
  initialValues: Record<string, string>;
  initialSecretsSet: Record<string, boolean>;
  accounts: AdminIgAccount[];
  payments: { upiManual: boolean; whatsappInquiry: boolean; razorpay: boolean; cashfree: boolean };
  urls: {
    webhook: string;
    deletionCallback: string;
    n8nInbound: string;
    paymentWebhook: string;
    oauthRedirect: string;
    bookingPage: string;
  };
  meta: {
    configured: boolean;
    appIdSet: boolean;
    appSecretSet: boolean;
    webhookVerifyTokenSet: boolean;
    loginMode: "instagram" | "facebook";
    version: string | null;
  };
  flash: SettingsFlash;
};

const SECTIONS = [
  { id: "instagram", label: "Instagram", icon: AtSign },
  { id: "checkout", label: "Checkout", icon: Wallet },
  { id: "payments", label: "Payments", icon: CreditCard },
  { id: "booking", label: "Booking", icon: CalendarDays },
  { id: "ai", label: "AI fallback", icon: Sparkles },
  { id: "n8n", label: "n8n bridge", icon: Workflow },
] as const;

const AI_PROVIDERS = [
  { value: "none", label: "None — scripted replies only" },
  { value: "gemini", label: "Google Gemini (free tier)" },
  { value: "groq", label: "Groq (free tier)" },
  { value: "openrouter", label: "OpenRouter (free models)" },
  { value: "nvidia", label: "NVIDIA NIM (free credits)" },
] as const;

function groupDefs(group: SettingDefinition["group"], secret = false): SettingDefinition[] {
  return SETTING_DEFINITIONS.filter((def) => def.group === group && def.secret === secret);
}

function CopyRow({
  label,
  value,
  hint,
  mono = true,
}: {
  label: string;
  value: string;
  hint?: string;
  mono?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
      <div className="flex items-center gap-2 rounded-lg border border-border bg-black/25 p-1.5 pl-3">
        <span className={cn("min-w-0 flex-1 truncate text-xs text-foreground/90", mono && "font-mono")}>{value}</span>
        <CopyButton value={value} label="Copy" variant="solid" />
      </div>
      {hint ? <p className="text-[11px] leading-relaxed text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

function StaticField({
  def,
  value,
  onChange,
}: {
  def: SettingDefinition;
  value: string;
  onChange: (value: string) => void;
}) {
  const id = `setting-${def.key}`;
  const isNumber = def.key === "booking_min_notice_minutes" || def.key === "booking_days_ahead";

  if (def.key === "ai_provider") {
    return (
      <Field>
        <Label htmlFor={id}>{def.label}</Label>
        <Select id={id} value={value || "none"} onChange={(e) => onChange(e.target.value)}>
          {AI_PROVIDERS.map((provider) => (
            <option key={provider.value} value={provider.value}>
              {provider.label}
            </option>
          ))}
        </Select>
        {def.help ? <FieldHint>{def.help}</FieldHint> : null}
      </Field>
    );
  }

  return (
    <Field className={def.key === "booking_meeting_template" ? "sm:col-span-2" : undefined}>
      <Label htmlFor={id}>{def.label}</Label>
      <Input
        id={id}
        type={isNumber ? "number" : "text"}
        inputMode={isNumber ? "numeric" : undefined}
        min={isNumber ? 0 : undefined}
        max={isNumber ? (def.key === "booking_days_ahead" ? 60 : 10080) : undefined}
        value={value}
        onChange={(e) => onChange(isNumber ? e.target.value.replace(/[^\d]/g, "") : e.target.value)}
        placeholder={def.placeholder}
        maxLength={isNumber ? 6 : 500}
        autoComplete="off"
        spellCheck={false}
      />
      {def.help ? <FieldHint>{def.help}</FieldHint> : null}
    </Field>
  );
}

function SecretField({
  def,
  typedValue,
  saved,
  cleared,
  hasPendingValue,
  onType,
  onClear,
}: {
  def: SettingDefinition;
  typedValue: string | undefined;
  saved: boolean;
  cleared: boolean;
  hasPendingValue: boolean;
  onType: (value: string) => void;
  onClear: () => void;
}) {
  const id = `setting-${def.key}`;
  const [visible, setVisible] = React.useState(false);
  const effectiveSaved = saved && !cleared;
  return (
    <Field>
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={id} className="flex items-center gap-2">
          <KeyRound className="size-3.5 text-primary/80" /> {def.label}
        </Label>
        <div className="flex items-center gap-1.5">
          {effectiveSaved ? <Badge variant="success">Saved</Badge> : <Badge variant="secondary">Not set</Badge>}
          {cleared && saved ? <Badge variant="warning">Will clear</Badge> : null}
        </div>
      </div>
      <div className="flex items-center gap-1.5">
        <Input
          id={id}
          type={visible ? "text" : "password"}
          value={typedValue ?? ""}
          onChange={(e) => onType(e.target.value)}
          placeholder={
            effectiveSaved
              ? "•••••••• saved — type to replace"
              : def.placeholder
                ? `${def.placeholder} (optional)`
                : "Not set — enter to enable"
          }
          maxLength={4000}
          autoComplete="new-password"
          spellCheck={false}
          className="flex-1"
        />
        {hasPendingValue ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setVisible((v) => !v)}
            className="shrink-0 px-2 text-[11px]"
          >
            {visible ? "Hide" : "Show"}
          </Button>
        ) : null}
        {saved && !cleared ? (
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            onClick={onClear}
            aria-label={`Clear saved ${def.label}`}
            title="Clear saved value (falls back to env)"
            className="shrink-0 text-muted-foreground hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-300"
          >
            <Trash2 className="size-3.5" />
          </Button>
        ) : null}
      </div>
      {def.help ? <FieldHint>{def.help}</FieldHint> : null}
    </Field>
  );
}

function ManualTokenForm({ onConnected }: { onConnected: () => void }) {
  const [igUserId, setIgUserId] = React.useState("");
  const [igUsername, setIgUsername] = React.useState("");
  const [apiBase, setApiBase] = React.useState<"graph.instagram.com" | "graph.facebook.com">("graph.instagram.com");
  const [accessToken, setAccessToken] = React.useState("");
  const [pageId, setPageId] = React.useState("");
  const [tokenExpiresAt, setTokenExpiresAt] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setError(null);
    if (igUserId.trim().length < 3) {
      setError("Enter the Instagram professional account user ID.");
      return;
    }
    if (accessToken.trim().length < 20) {
      setError("Access token looks too short. Paste the full token from the Meta dashboard.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "manual_token",
          igUserId: igUserId.trim(),
          igUsername: igUsername.trim(),
          apiBase,
          accessToken: accessToken.trim(),
          pageId: pageId.trim(),
          tokenExpiresAt: tokenExpiresAt ? `${tokenExpiresAt}T23:59:59.000Z` : "",
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Could not verify this token with Meta.");
        return;
      }
      toast.success("Instagram account connected.");
      setIgUserId("");
      setIgUsername("");
      setAccessToken("");
      setPageId("");
      setTokenExpiresAt("");
      onConnected();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4 rounded-xl border border-border bg-black/20 p-4" noValidate>
      <div>
        <p className="text-sm font-semibold">Connect manually with an access token</p>
        <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
          For self-hosters who already generated a long-lived token in the Meta dashboard. We verify it against the
          official Graph API before storing it — encrypted with AES-256-GCM.
        </p>
      </div>
      {error ? (
        <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">
          {error}
        </p>
      ) : null}
      <div className="grid gap-3.5 sm:grid-cols-2">
        <Field>
          <Label htmlFor="manual-ig-user-id">Instagram user ID</Label>
          <Input
            id="manual-ig-user-id"
            value={igUserId}
            onChange={(e) => setIgUserId(e.target.value.replace(/\s/g, ""))}
            placeholder="17841400000000000"
            maxLength={64}
            autoComplete="off"
            spellCheck={false}
          />
        </Field>
        <Field>
          <Label htmlFor="manual-ig-username">Instagram username</Label>
          <Input
            id="manual-ig-username"
            value={igUsername}
            onChange={(e) => setIgUsername(e.target.value.replace(/^@/, ""))}
            placeholder="yourhandle (optional — resolved from token)"
            maxLength={60}
            autoComplete="off"
            spellCheck={false}
          />
        </Field>
        <Field>
          <Label htmlFor="manual-api-base">API base</Label>
          <Select
            id="manual-api-base"
            value={apiBase}
            onChange={(e) => setApiBase(e.target.value as "graph.instagram.com" | "graph.facebook.com")}
          >
            <option value="graph.instagram.com">graph.instagram.com — Instagram Login</option>
            <option value="graph.facebook.com">graph.facebook.com — Facebook Page linked</option>
          </Select>
        </Field>
        <Field>
          <Label htmlFor="manual-page-id">Linked Facebook Page ID (optional)</Label>
          <Input
            id="manual-page-id"
            value={pageId}
            onChange={(e) => setPageId(e.target.value.replace(/\s/g, ""))}
            placeholder="Only for graph.facebook.com tokens"
            maxLength={64}
            autoComplete="off"
            spellCheck={false}
          />
        </Field>
        <Field className="sm:col-span-2">
          <Label htmlFor="manual-token">Access token</Label>
          <Input
            id="manual-token"
            type="password"
            value={accessToken}
            onChange={(e) => setAccessToken(e.target.value)}
            placeholder="Paste long-lived Instagram / Page access token"
            maxLength={2000}
            autoComplete="new-password"
            spellCheck={false}
          />
          <FieldHint>Stored encrypted at rest. Never logged or shown again after saving.</FieldHint>
        </Field>
        <Field>
          <Label htmlFor="manual-expiry">Token expiry (optional)</Label>
          <Input
            id="manual-expiry"
            type="date"
            value={tokenExpiresAt}
            onChange={(e) => setTokenExpiresAt(e.target.value)}
          />
          <FieldHint>Leave blank if you are unsure; long-lived tokens usually last ~60 days.</FieldHint>
        </Field>
      </div>
      <div className="flex justify-end">
        <Button type="submit" disabled={busy}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Plug className="size-4" />}
          {busy ? "Verifying with Meta…" : "Verify & connect"}
        </Button>
      </div>
    </form>
  );
}

export function SettingsForm({
  initialValues,
  initialSecretsSet,
  accounts: initialAccounts,
  payments,
  urls,
  meta,
  flash,
}: SettingsFormProps) {
  const router = useRouter();
  const [values, setValues] = React.useState<Record<string, string>>(initialValues);
  const [baseline, setBaseline] = React.useState<Record<string, string>>(initialValues);
  const [secretsSet, setSecretsSet] = React.useState<Record<string, boolean>>(initialSecretsSet);
  const [secrets, setSecrets] = React.useState<Record<string, string>>({});
  const [clearedSecrets, setClearedSecrets] = React.useState<Record<string, boolean>>({});
  const [saving, setSaving] = React.useState(false);
  const [saveError, setSaveError] = React.useState<string | null>(null);

  const [accounts, setAccounts] = React.useState(initialAccounts);
  const [disconnectingId, setDisconnectingId] = React.useState<string | null>(null);
  const [showManual, setShowManual] = React.useState(false);
  const [bannerDismissed, setBannerDismissed] = React.useState(false);

  React.useEffect(() => {
    setAccounts(initialAccounts);
  }, [initialAccounts]);

  const setValue = (key: SettingKey, value: string) => {
    setValues((current) => ({ ...current, [key]: value }));
    setSaveError(null);
  };

  const typeSecret = (key: string, value: string) => {
    setSecrets((current) => ({ ...current, [key]: value }));
    setClearedSecrets((current) => ({ ...current, [key]: false }));
    setSaveError(null);
  };

  const clearSecret = (key: string) => {
    setSecrets((current) => ({ ...current, [key]: "" }));
    setClearedSecrets((current) => ({ ...current, [key]: true }));
    setSaveError(null);
  };

  const secretPayload = React.useMemo(() => {
    const payload: Record<string, string> = {};
    for (const def of SETTING_DEFINITIONS) {
      if (!def.secret) continue;
      if (clearedSecrets[def.key]) {
        payload[def.key] = "";
        continue;
      }
      const typed = secrets[def.key];
      if (typed) payload[def.key] = typed;
    }
    return payload;
  }, [clearedSecrets, secrets]);

  const dirty = React.useMemo(() => {
    if (Object.keys(secretPayload).length > 0) return true;
    return SETTING_DEFINITIONS.some((def) => !def.secret && (values[def.key] ?? "") !== (baseline[def.key] ?? ""));
  }, [baseline, secretPayload, values]);

  React.useEffect(() => {
    if (!dirty) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  const resetForm = () => {
    setValues(baseline);
    setSecrets({});
    setClearedSecrets({});
    setSaveError(null);
  };

  const save = async () => {
    if (saving) return;
    setSaveError(null);

    // Light client-side mirrors of the server checks, for quick feedback.
    const upi = (values.upi_id ?? "").trim();
    if (upi && !/^[a-zA-Z0-9._-]{2,}@[a-zA-Z][a-zA-Z0-9]{1,}$/.test(upi)) {
      setSaveError("UPI ID should look like name@bank (e.g. yourname@okhdfcbank).");
      return;
    }
    const waDigits = (values.whatsapp_number ?? "").replace(/\D/g, "");
    if (waDigits && (waDigits.length < 10 || waDigits.length > 15)) {
      setSaveError("WhatsApp number must include your country code (10–15 digits).");
      return;
    }
    const webhookUrl = (values.n8n_webhook_url ?? "").trim();
    if (webhookUrl && !/^https?:\/\/\S+$/i.test(webhookUrl)) {
      setSaveError("n8n webhook URL must be a valid http(s) URL.");
      return;
    }

    setSaving(true);
    try {
      const payloadValues: Record<string, string> = {};
      for (const def of SETTING_DEFINITIONS) {
        if (def.secret) continue;
        payloadValues[def.key] = (values[def.key] ?? "").trim();
      }
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          values: payloadValues,
          ...(Object.keys(secretPayload).length > 0 ? { secrets: secretPayload } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        values?: Record<string, string>;
        secretsSet?: Record<string, boolean>;
      };
      if (!res.ok || !data.ok) {
        setSaveError(data.error ?? "Could not save settings.");
        return;
      }
      const nextValues = data.values ?? payloadValues;
      setValues(nextValues);
      setBaseline(nextValues);
      if (data.secretsSet) setSecretsSet(data.secretsSet);
      setSecrets({});
      setClearedSecrets({});
      toast.success("Settings saved.");
      router.refresh();
    } catch {
      setSaveError("Network error. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const disconnect = async (account: AdminIgAccount) => {
    if (disconnectingId) return;
    const label = account.igUsername ? `@${account.igUsername}` : account.igUserId;
    if (!window.confirm(`Disconnect ${label}? Automations using this account will be paused and set back to draft.`)) {
      return;
    }
    setDisconnectingId(account.id);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "disconnect", accountId: account.id }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        toast.error(data.error ?? "Could not disconnect the account.");
        return;
      }
      setAccounts((list) => list.filter((item) => item.id !== account.id));
      toast.success("Instagram account disconnected.");
      router.refresh();
    } catch {
      toast.error("Network error. Please try again.");
    } finally {
      setDisconnectingId(null);
    }
  };

  const missingMeta: string[] = [];
  if (!meta.appIdSet) missingMeta.push("META_APP_ID");
  if (!meta.appSecretSet) missingMeta.push("META_APP_SECRET");
  if (!meta.version) missingMeta.push("META_GRAPH_API_VERSION");
  if (!meta.webhookVerifyTokenSet) missingMeta.push("META_WEBHOOK_VERIFY_TOKEN");

  const instagramGroup = SECTIONS[0];

  return (
    <div className="space-y-6">
      {/* Page heading */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">Workspace</p>
          <h1 className="mt-1.5 text-2xl font-semibold tracking-tight sm:text-3xl">Settings</h1>
          <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">
            Connect Instagram, configure payments and booking rules, and manage optional AI or n8n bridges. Secrets
            are encrypted at rest and never shown again.
          </p>
        </div>
        <Button variant="outline" onClick={() => router.refresh()}>
          <RefreshCw className="size-4" /> Reload
        </Button>
      </div>

      {/* Flash banners from OAuth callback */}
      {!bannerDismissed && (flash.connected || flash.warning || flash.error) ? (
        <div className="space-y-2.5">
          {flash.connected ? (
            <div
              role="status"
              className="flex items-start justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-100"
            >
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-400" />
                <div>
                  <p className="font-semibold">
                    Instagram connected{flash.user ? ` — @${flash.user}` : ""}
                  </p>
                  <p className="mt-0.5 text-xs text-emerald-100/80">
                    You can now activate automations that use this account. Test a comment on one of your posts to see
                    it appear in Inbox &amp; logs.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBannerDismissed(true)}
                aria-label="Dismiss notification"
                className="rounded-md p-1 text-emerald-100/70 hover:bg-white/10 hover:text-white"
              >
                <X className="size-4" />
              </button>
            </div>
          ) : null}
          {flash.warning ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-100"
            >
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-400" />
              <div>
                <p className="font-semibold">Account connected, but webhook subscription needs attention</p>
                <p className="mt-0.5 text-xs text-amber-100/80">{flash.warning}</p>
              </div>
            </div>
          ) : null}
          {flash.error ? (
            <div
              role="alert"
              className="flex items-start justify-between gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-100"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-red-400" />
                <div>
                  <p className="font-semibold">Instagram connection failed</p>
                  <p className="mt-0.5 break-words text-xs text-red-100/85">{flash.error}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBannerDismissed(true)}
                aria-label="Dismiss error"
                className="rounded-md p-1 text-red-100/70 hover:bg-white/10 hover:text-white"
              >
                <X className="size-4" />
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Section jump nav */}
      <nav aria-label="Settings sections" className="cf-scroll -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {SECTIONS.map((section) => {
          const Icon = section.icon;
          return (
            <a
              key={section.id}
              href={`#${section.id}`}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:border-white/20 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              <Icon className="size-3.5 text-primary/80" /> {section.label}
            </a>
          );
        })}
      </nav>

      {/* ------------------------------------------------------------------ */}
      {/* Instagram section                                                   */}
      {/* ------------------------------------------------------------------ */}
      <Card id={instagramGroup.id} className="scroll-mt-20 overflow-hidden">
        <CardHeader className="border-b border-border bg-gradient-to-r from-primary/[0.07] via-transparent to-transparent">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-primary/25 bg-primary/12 text-primary">
                <AtSign className="size-5" />
              </span>
              <div>
                <CardTitle>Instagram &amp; automation</CardTitle>
                <CardDescription className="mt-1">
                  Official Meta Graph API only — no scrapers, no password login, no private APIs.
                </CardDescription>
              </div>
            </div>
            <Badge variant={meta.configured ? "success" : "warning"}>
              {meta.configured ? "OAuth configured" : "OAuth env not configured"}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-6 p-5 pt-5">
          {missingMeta.length > 0 ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/25 bg-amber-500/[0.07] px-3.5 py-3 text-xs leading-relaxed text-amber-100/90">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-400" />
              <div>
                <p className="font-semibold text-amber-100">Environment setup still needed</p>
                <p className="mt-1">
                  Add{" "}
                  {missingMeta.map((name, index) => (
                    <React.Fragment key={name}>
                      {index > 0 ? (index === missingMeta.length - 1 ? " and " : ", ") : ""}
                      <code className="rounded bg-black/30 px-1 py-0.5 font-mono text-[11px]">{name}</code>
                    </React.Fragment>
                  ))}{" "}
                  to your environment and restart the server. OAuth needs{" "}
                  <code className="rounded bg-black/30 px-1 py-0.5 font-mono text-[11px]">META_APP_ID</code> and{" "}
                  <code className="rounded bg-black/30 px-1 py-0.5 font-mono text-[11px]">META_APP_SECRET</code>; the
                  webhook handshake also needs{" "}
                  <code className="rounded bg-black/30 px-1 py-0.5 font-mono text-[11px]">META_WEBHOOK_VERIFY_TOKEN</code>.
                </p>
              </div>
            </div>
          ) : null}

          {/* Connect actions */}
          <div className="flex flex-col gap-4 rounded-xl border border-border bg-black/20 p-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <Badge variant="outline">
                Graph API {meta.version ? meta.version : "version not set"}
              </Badge>
              <Badge variant="outline">
                Default mode: {meta.loginMode === "facebook" ? "Facebook Login" : "Instagram Login"}
              </Badge>
              <Badge variant={meta.appIdSet ? "success" : "secondary"}>App ID {meta.appIdSet ? "set" : "missing"}</Badge>
              <Badge variant={meta.appSecretSet ? "success" : "secondary"}>
                App secret {meta.appSecretSet ? "set" : "missing"}
              </Badge>
              <Badge variant={meta.webhookVerifyTokenSet ? "success" : "secondary"}>
                Verify token {meta.webhookVerifyTokenSet ? "set" : "missing"}
              </Badge>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button asChild>
                <a href="/api/auth/instagram/start?mode=instagram">
                  <AtSign className="size-4" /> Connect with Instagram
                </a>
              </Button>
              <Button asChild variant="outline">
                <a href="/api/auth/instagram/start?mode=facebook">
                  <Plug className="size-4" /> Connect via Facebook Page
                </a>
              </Button>
            </div>
          </div>

          {/* Connected accounts */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold">Connected accounts</h3>
                <p className="text-xs text-muted-foreground">
                  Tokens are encrypted with AES-256-GCM before they touch the database.
                </p>
              </div>
              <Button variant="outline" size="sm" onClick={() => setShowManual((v) => !v)}>
                <KeyRound className="size-3.5" /> {showManual ? "Hide manual token form" : "Connect with access token"}
              </Button>
            </div>

            {showManual ? (
              <ManualTokenForm
                onConnected={() => {
                  setShowManual(false);
                  router.refresh();
                }}
              />
            ) : null}

            {accounts.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-black/15 px-4 py-6 text-center">
                <span className="mx-auto flex size-10 items-center justify-center rounded-full border border-border bg-card text-muted-foreground">
                  <Unplug className="size-4" />
                </span>
                <p className="mt-2.5 text-sm font-medium">No Instagram account connected</p>
                <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-muted-foreground">
                  Use the buttons above to authorize an Instagram professional account. Once connected, create a
                  comment-to-DM automation and activate it.
                </p>
              </div>
            ) : (
              <div className="grid gap-3">
                {accounts.map((account) => {
                  const expiry = account.tokenExpiresAt ? new Date(account.tokenExpiresAt) : null;
                  const expired = expiry ? expiry.getTime() < Date.now() : false;
                  const expiringSoon =
                    expiry && !expired ? expiry.getTime() - Date.now() < 7 * 86_400_000 : false;
                  const busy = disconnectingId === account.id;
                  return (
                    <div
                      key={account.id}
                      className="flex flex-col gap-3 rounded-xl border border-border bg-black/15 p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-fuchsia-500/30 via-amber-400/25 to-rose-500/25 text-sm font-bold text-white">
                          {(account.igUsername || account.igUserId).charAt(0).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="truncate text-sm font-semibold">
                              {account.igUsername ? `@${account.igUsername}` : account.igUserId}
                            </p>
                            {expired ? (
                              <Badge variant="destructive">Token expired</Badge>
                            ) : expiringSoon ? (
                              <Badge variant="warning">Expires soon</Badge>
                            ) : (
                              <Badge variant="success">
                                <BadgeCheck className="size-3" /> Connected
                              </Badge>
                            )}
                          </div>
                          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                            <span className="font-mono">IG ID {account.igUserId}</span>
                            <span>{account.apiBase}</span>
                            {account.pageId ? <span className="font-mono">Page {account.pageId}</span> : null}
                            <span>Connected {formatDateIst(account.connectedAt)}</span>
                            <span>
                              {expiry
                                ? `Token expires ${formatDateTimeIst(account.tokenExpiresAt)}`
                                : "No token expiry recorded"}
                            </span>
                          </div>
                        </div>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void disconnect(account)}
                        disabled={busy}
                        className="shrink-0 text-muted-foreground hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-300"
                      >
                        {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Unplug className="size-3.5" />}
                        {busy ? "Disconnecting…" : "Disconnect"}
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Webhook + OAuth URLs */}
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-4 rounded-xl border border-border bg-black/15 p-4">
              <div className="flex items-center gap-2">
                <Link2 className="size-4 text-primary" />
                <h3 className="text-sm font-semibold">Meta app URLs</h3>
              </div>
              <CopyRow
                label="Webhook callback URL"
                value={urls.webhook}
                hint="Paste in Meta App Dashboard → Webhooks → Instagram → Callback URL. Subscribe to comments, messages and messaging_postbacks fields."
              />
              <CopyRow
                label="OAuth redirect URI"
                value={urls.oauthRedirect}
                hint="Add as an OAuth Redirect URI in the Instagram / Facebook Login product settings."
              />
              <CopyRow
                label="Data deletion callback URL"
                value={urls.deletionCallback}
                hint="Add under App Settings → Advanced → Data Deletion Callback URL."
              />
            </div>
            <div className="space-y-3 rounded-xl border border-border bg-black/15 p-4">
              <div className="flex items-center gap-2">
                <ShieldCheck className="size-4 text-primary" />
                <h3 className="text-sm font-semibold">How the official flow works</h3>
              </div>
              <ol className="space-y-2 text-xs leading-relaxed text-muted-foreground">
                <li className="flex gap-2">
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-full border border-border bg-card text-[10px] font-semibold text-foreground">1</span>
                  Click <span className="font-medium text-foreground">Connect with Instagram</span> and approve the
                  official Meta permissions for your professional account.
                </li>
                <li className="flex gap-2">
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-full border border-border bg-card text-[10px] font-semibold text-foreground">2</span>
                  CreatorFlow exchanges the code for a token, encrypts it at rest and subscribes your account to
                  webhook fields.
                </li>
                <li className="flex gap-2">
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-full border border-border bg-card text-[10px] font-semibold text-foreground">3</span>
                  Comments and story replies arrive at the webhook, are verified with your app secret, stored
                  idempotently and processed in the background.
                </li>
                <li className="flex gap-2">
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-full border border-border bg-card text-[10px] font-semibold text-foreground">4</span>
                  Replies respect Meta&apos;s 24-hour messaging window and private-reply rules. Only respond to people
                  who interacted with your content.
                </li>
              </ol>
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                Using the real webhook in local development? Expose your dev server with a tunnel (Cloudflare Tunnel,
                ngrok or similar) and set <code className="rounded bg-black/30 px-1 font-mono">NEXT_PUBLIC_SITE_URL</code>{" "}
                to the public URL.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ------------------------------------------------------------------ */}
      {/* Settings form                                                       */}
      {/* ------------------------------------------------------------------ */}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
        onKeyDown={(event) => {
          if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
            event.preventDefault();
            void save();
          }
        }}
        className="space-y-5"
        noValidate
      >
        {saveError ? (
          <div
            role="alert"
            className="sticky top-2 z-20 flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-[#2a1012]/95 px-4 py-3 text-sm text-red-100 shadow-xl backdrop-blur"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-red-400" />
            <p className="break-words">{saveError}</p>
          </div>
        ) : null}

        <div className="grid gap-5 xl:grid-cols-2">
          {/* Checkout */}
          <Card id="checkout" className="scroll-mt-20">
            <CardHeader>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-border bg-white/[0.04] text-primary">
                    <Wallet className="size-4" />
                  </span>
                  <div>
                    <CardTitle>Checkout &amp; UPI</CardTitle>
                    <CardDescription className="mt-1">
                      Zero-fee UPI QR / deep links, WhatsApp inquiries and payment verification.
                    </CardDescription>
                  </div>
                </div>
                <Badge variant="success">Zero fees</Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3.5">
                {groupDefs("checkout").map((def) => (
                  <StaticField
                    key={def.key}
                    def={def}
                    value={values[def.key] ?? ""}
                    onChange={(value) => setValue(def.key, value)}
                  />
                ))}
              </div>
              <p className="rounded-lg border border-border bg-black/15 px-3 py-2.5 text-[11px] leading-relaxed text-muted-foreground">
                Buyers scan the UPI QR or tap “Pay in UPI app”, then submit their 12-digit UTR. Approve or reject
                payments from{" "}
                <Link href="/admin/store#orders" className="font-medium text-primary hover:underline">
                  Store &amp; orders → Orders
                </Link>
                . Leave a field empty to fall back to the environment value.
              </p>
            </CardContent>
          </Card>

          {/* Payments */}
          <Card id="payments" className="scroll-mt-20">
            <CardHeader>
              <div className="flex items-start gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-border bg-white/[0.04] text-primary">
                  <CreditCard className="size-4" />
                </span>
                <div>
                  <CardTitle>Payments</CardTitle>
                  <CardDescription className="mt-1">
                    Manual UPI works out of the box. Optional gateway adapters need their own env keys.
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-2.5 sm:grid-cols-2">
                <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/[0.06] px-3 py-2.5">
                  <div>
                    <p className="text-xs font-semibold text-foreground">UPI manual</p>
                    <p className="text-[11px] text-muted-foreground">QR + UTR verification</p>
                  </div>
                  <Badge variant="success">Always on</Badge>
                </div>
                <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/[0.06] px-3 py-2.5">
                  <div>
                    <p className="text-xs font-semibold text-foreground">WhatsApp inquiry</p>
                    <p className="text-[11px] text-muted-foreground">Deep link with prefilled text</p>
                  </div>
                  <Badge variant="success">Always on</Badge>
                </div>
                <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-black/15 px-3 py-2.5">
                  <div>
                    <p className="text-xs font-semibold text-foreground">Razorpay adapter</p>
                    <p className="text-[11px] text-muted-foreground">TEST/LIVE keys via env</p>
                  </div>
                  <Badge variant={payments.razorpay ? "success" : "secondary"}>
                    {payments.razorpay ? "Keys detected" : "Not configured"}
                  </Badge>
                </div>
                <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-black/15 px-3 py-2.5">
                  <div>
                    <p className="text-xs font-semibold text-foreground">Cashfree adapter</p>
                    <p className="text-[11px] text-muted-foreground">PG keys via env</p>
                  </div>
                  <Badge variant={payments.cashfree ? "success" : "secondary"}>
                    {payments.cashfree ? "Keys detected" : "Not configured"}
                  </Badge>
                </div>
              </div>

              {groupDefs("payments").map((def) => (
                <SwitchRow
                  key={def.key}
                  label={def.label}
                  description={
                    (values[def.key] ?? "false") === "true"
                      ? "Adapter enabled when its env keys are present and a buyer chooses it at checkout."
                      : "Adapter disabled — buyers only see UPI and WhatsApp options."
                  }
                  checked={(values[def.key] ?? "false") === "true"}
                  onCheckedChange={(checked) => setValue(def.key, checked ? "true" : "false")}
                />
              ))}

              <CopyRow
                label="Gateway webhook URL"
                value={urls.paymentWebhook}
                hint="Configure in Razorpay / Cashfree only if you enable an adapter. Manual UPI needs no webhook."
              />
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                Razorpay requires <code className="rounded bg-black/30 px-1 font-mono">RAZORPAY_KEY_ID</code>,{" "}
                <code className="rounded bg-black/30 px-1 font-mono">RAZORPAY_KEY_SECRET</code> and{" "}
                <code className="rounded bg-black/30 px-1 font-mono">RAZORPAY_WEBHOOK_SECRET</code>; Cashfree requires{" "}
                <code className="rounded bg-black/30 px-1 font-mono">CASHFREE_APP_ID</code>,{" "}
                <code className="rounded bg-black/30 px-1 font-mono">CASHFREE_SECRET_KEY</code> and{" "}
                <code className="rounded bg-black/30 px-1 font-mono">CASHFREE_WEBHOOK_SECRET</code>.
              </p>
            </CardContent>
          </Card>

          {/* Booking */}
          <Card id="booking" className="scroll-mt-20">
            <CardHeader>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-border bg-white/[0.04] text-primary">
                    <CalendarDays className="size-4" />
                  </span>
                  <div>
                    <CardTitle>Booking</CardTitle>
                    <CardDescription className="mt-1">
                      Control how far ahead guests can book and how much notice you need.
                    </CardDescription>
                  </div>
                </div>
                <Button asChild variant="outline" size="sm">
                  <Link href="/admin/bookings">Manage calendar</Link>
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3.5 sm:grid-cols-2">
                {groupDefs("booking").map((def) => (
                  <StaticField
                    key={def.key}
                    def={def}
                    value={values[def.key] ?? ""}
                    onChange={(value) => setValue(def.key, value)}
                  />
                ))}
              </div>
              <CopyRow
                label="Public booking page"
                value={urls.bookingPage}
                hint="Share this link in your bio, stories or automations. Slots follow your weekly availability in Asia/Kolkata and skip blocked dates."
              />
            </CardContent>
          </Card>

          {/* n8n */}
          <Card id="n8n" className="scroll-mt-20">
            <CardHeader>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-border bg-white/[0.04] text-primary">
                    <Workflow className="size-4" />
                  </span>
                  <div>
                    <CardTitle>n8n bridge</CardTitle>
                    <CardDescription className="mt-1">
                      Send automation events to n8n and let n8n trigger DMs, tags or lead capture back.
                    </CardDescription>
                  </div>
                </div>
                <Badge variant="outline">Optional</Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3.5">
                {groupDefs("n8n", false).map((def) => (
                  <StaticField
                    key={def.key}
                    def={def}
                    value={values[def.key] ?? ""}
                    onChange={(value) => setValue(def.key, value)}
                  />
                ))}
                {groupDefs("n8n", true).map((def) => (
                  <SecretField
                    key={def.key}
                    def={def}
                    typedValue={secrets[def.key]}
                    saved={Boolean(secretsSet[def.key])}
                    cleared={Boolean(clearedSecrets[def.key])}
                    hasPendingValue={Boolean(secrets[def.key])}
                    onType={(value) => typeSecret(def.key, value)}
                    onClear={() => clearSecret(def.key)}
                  />
                ))}
              </div>
              <CopyRow
                label="Inbound webhook for n8n"
                value={urls.n8nInbound}
                hint="n8n POSTs JSON { action: 'send_dm' | 'capture_lead' | 'add_tag', ... } signed with the shared secret in X-CreatorFlow-Signature (HMAC-SHA256 hex of the raw body)."
              />
            </CardContent>
          </Card>
        </div>

        {/* AI fallback spans full width */}
        <Card id="ai" className="scroll-mt-20">
          <CardHeader>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-border bg-white/[0.04] text-primary">
                  <Sparkles className="size-4" />
                </span>
                <div>
                  <CardTitle>AI fallback</CardTitle>
                  <CardDescription className="mt-1">
                    Optional: when no keyword matches, an &ldquo;AI fallback&rdquo; node can draft a helpful reply using a
                    free-tier provider. Keys are encrypted with AES-256-GCM.
                  </CardDescription>
                </div>
              </div>
              <Badge variant={(values.ai_provider ?? "none") === "none" ? "secondary" : "info"}>
                <Bot className="size-3" /> {(values.ai_provider ?? "none") === "none" ? "Disabled" : `Provider: ${values.ai_provider}`}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3.5 sm:grid-cols-2">
              {groupDefs("ai", false).map((def) => (
                <StaticField
                  key={def.key}
                  def={def}
                  value={values[def.key] ?? ""}
                  onChange={(value) => setValue(def.key, value)}
                />
              ))}
            </div>
            <div className="grid gap-3.5 sm:grid-cols-2">
              {groupDefs("ai", true).map((def) => (
                <SecretField
                  key={def.key}
                  def={def}
                  typedValue={secrets[def.key]}
                  saved={Boolean(secretsSet[def.key])}
                  cleared={Boolean(clearedSecrets[def.key])}
                  hasPendingValue={Boolean(secrets[def.key])}
                  onType={(value) => typeSecret(def.key, value)}
                  onClear={() => clearSecret(def.key)}
                />
              ))}
            </div>
            <p className="rounded-lg border border-border bg-black/15 px-3 py-2.5 text-[11px] leading-relaxed text-muted-foreground">
              Select the matching provider above and enter its API key. You can also set{" "}
              <code className="rounded bg-black/30 px-1 font-mono">AI_PROVIDER</code>,{" "}
              <code className="rounded bg-black/30 px-1 font-mono">GEMINI_API_KEY</code> and friends through environment
              variables instead. Without a provider, AI fallback nodes gracefully send their configured fallback text.
            </p>
          </CardContent>
        </Card>

        {/* Save bar */}
        <div className="sticky bottom-3 z-30 flex flex-col gap-3 rounded-2xl border border-border bg-[#0d0d12]/95 p-3.5 shadow-[0_18px_50px_-12px_rgba(0,0,0,0.85)] backdrop-blur-lg sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span
              className={cn(
                "size-2 rounded-full",
                dirty ? "bg-amber-400 shadow-[0_0_10px_rgba(251,191,36,0.7)]" : "bg-emerald-500/70",
              )}
            />
            {dirty ? "You have unsaved changes" : "All settings saved"}
            <span className="hidden text-muted-foreground/60 sm:inline">· Ctrl/⌘ + S to save</span>
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" onClick={resetForm} disabled={!dirty || saving} className="flex-1 sm:flex-none">
              Reset
            </Button>
            <Button type="submit" disabled={saving || !dirty} className="flex-1 sm:flex-none">
              {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
              {saving ? "Saving…" : "Save settings"}
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}
