import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { appSettings, type AppSettingRow } from "@/lib/db/schema";
import { decryptString, encryptString, isEncrypted, newId } from "@/lib/crypto";
import {
  SETTING_DEFINITIONS,
  SETTING_MAP,
  settingDefault,
  type SettingKey,
} from "@/lib/settings";

function decodeRow(row: AppSettingRow | undefined): string | null {
  if (!row) return null;
  if (!row.value) return null;
  if (isEncrypted(row.value)) {
    try {
      return decryptString(row.value);
    } catch (error) {
      console.error(`[settings] could not decrypt "${row.key}":`, error instanceof Error ? error.message : error);
      return null;
    }
  }
  return row.value;
}

/** Raw effective setting (DB override, else env/default). Secrets are decrypted. */
export async function getSetting(profileId: string, key: SettingKey): Promise<string> {
  const def = SETTING_MAP[key];
  const rows = await db
    .select()
    .from(appSettings)
    .where(and(eq(appSettings.profileId, profileId), eq(appSettings.key, key)))
    .limit(1);
  const stored = decodeRow(rows[0]);
  if (stored !== null && stored !== "") return stored;
  return settingDefault(def).trim();
}

/** All effective settings for server-side use. */
export async function getSettings(profileId: string): Promise<Record<SettingKey, string>> {
  const rows = await db.select().from(appSettings).where(eq(appSettings.profileId, profileId));
  const byKey = new Map(rows.map((r) => [r.key, r]));
  const out = {} as Record<SettingKey, string>;
  for (const def of SETTING_DEFINITIONS) {
    const stored = decodeRow(byKey.get(def.key));
    out[def.key] = stored !== null && stored !== "" ? stored : settingDefault(def).trim();
  }
  return out;
}

export type AdminSettingsView = {
  values: Record<string, string>;
  /** Whether a secret has a value (DB or env) without revealing it. */
  secretsSet: Record<string, boolean>;
};

/** Safe to send to admin UI: never includes decrypted secrets. */
export async function getSettingsForAdmin(profileId: string): Promise<AdminSettingsView> {
  const rows = await db.select().from(appSettings).where(eq(appSettings.profileId, profileId));
  const byKey = new Map(rows.map((r) => [r.key, r]));
  const values: Record<string, string> = {};
  const secretsSet: Record<string, boolean> = {};
  for (const def of SETTING_DEFINITIONS) {
    const row = byKey.get(def.key);
    if (def.secret) {
      const stored = decodeRow(row);
      const effective = stored !== null && stored !== "" ? stored : settingDefault(def).trim();
      secretsSet[def.key] = Boolean(effective);
    } else {
      const stored = decodeRow(row);
      values[def.key] = stored !== null && stored !== "" ? stored : settingDefault(def).trim();
    }
  }
  return { values, secretsSet };
}

/**
 * Upsert a setting. Empty value deletes the override so the env/default applies.
 * Secrets are AES-256-GCM encrypted at rest.
 */
export async function setSetting(
  profileId: string,
  key: SettingKey,
  rawValue: string,
  options?: { updatedBy?: string },
): Promise<void> {
  const def = SETTING_MAP[key];
  const value = rawValue.trim();
  if (!value) {
    await db
      .delete(appSettings)
      .where(and(eq(appSettings.profileId, profileId), eq(appSettings.key, key)));
    return;
  }
  const stored = def.secret ? encryptString(value) : value;
  const existing = await db
    .select({ id: appSettings.id })
    .from(appSettings)
    .where(and(eq(appSettings.profileId, profileId), eq(appSettings.key, key)))
    .limit(1);
  if (existing[0]) {
    await db
      .update(appSettings)
      .set({ value: stored, isSecret: def.secret, updatedAt: new Date() })
      .where(eq(appSettings.id, existing[0].id));
  } else {
    await db.insert(appSettings).values({
      id: newId("set"),
      profileId,
      key,
      value: stored,
      isSecret: def.secret,
      updatedAt: new Date(),
    });
  }
}

/** Batch update; undefined values are left untouched, empty strings clear overrides. */
export async function setSettings(
  profileId: string,
  entries: Partial<Record<SettingKey, string | undefined>>,
): Promise<void> {
  const keys = Object.keys(entries).filter((k): k is SettingKey => k in SETTING_MAP);
  for (const key of keys) {
    const value = entries[key];
    if (value === undefined) continue;
    await setSetting(profileId, key, value);
  }
}

export async function clearSettings(profileId: string, keys: SettingKey[]): Promise<void> {
  if (keys.length === 0) return;
  await db
    .delete(appSettings)
    .where(and(eq(appSettings.profileId, profileId), inArray(appSettings.key, keys)));
}

export type CheckoutConfig = {
  upiId: string;
  upiPayeeName: string;
  whatsappNumber: string;
  n8nWebhookUrl: string;
  n8nSharedSecret: string;
  bookingMinNoticeMinutes: number;
  bookingDaysAhead: number;
  bookingMeetingTemplate: string;
};

export async function getCheckoutConfig(profileId: string): Promise<CheckoutConfig> {
  const s = await getSettings(profileId);
  const num = (v: string, fallback: number) => {
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? n : fallback;
  };
  return {
    upiId: s.upi_id,
    upiPayeeName: s.upi_payee_name,
    whatsappNumber: s.whatsapp_number,
    n8nWebhookUrl: s.n8n_webhook_url,
    n8nSharedSecret: s.n8n_shared_secret,
    bookingMinNoticeMinutes: num(s.booking_min_notice_minutes, 120),
    bookingDaysAhead: num(s.booking_days_ahead, 21),
    bookingMeetingTemplate: s.booking_meeting_template,
  };
}
