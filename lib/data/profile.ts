import { and, asc, eq, isNull, lte, or, gte, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { bioBlocks, profiles, type BioBlockRow, type ProfileRow } from "@/lib/db/schema";
import { resolveTheme, type CustomTheme, type ThemePreset } from "@/lib/theme";
import { defaultConfigFor, type BioBlockType, type BlockConfigs, type SocialLink } from "@/lib/domain";
import { parseFlow } from "@/lib/automation/types";
import { newId } from "@/lib/crypto";
import { safeHttpUrl, safeImageUrl } from "@/lib/safe";
import type { SaveBioPageInput } from "@/lib/validation/schemas";

export async function getProfileCount(): Promise<number> {
  const [row] = await db.select({ count: sql<number>`count(*)::int` }).from(profiles);
  return row?.count ?? 0;
}

/** The profile shown at "/". Uses DEFAULT_PROFILE_USERNAME when set, else the oldest profile. */
export async function getDefaultProfile(): Promise<ProfileRow | null> {
  const preferred = process.env.DEFAULT_PROFILE_USERNAME?.trim();
  if (preferred) {
    const found = await getProfileByUsername(preferred);
    if (found) return found;
  }
  const rows = await db.select().from(profiles).orderBy(asc(profiles.createdAt)).limit(1);
  return rows[0] ?? null;
}

export async function getProfileByUsername(username: string): Promise<ProfileRow | null> {
  const normalized = username.trim().replace(/^@/, "").toLowerCase();
  if (!normalized) return null;
  const rows = await db.select().from(profiles).where(eq(profiles.username, normalized)).limit(1);
  return rows[0] ?? null;
}

export async function getProfileById(id: string): Promise<ProfileRow | null> {
  const rows = await db.select().from(profiles).where(eq(profiles.id, id)).limit(1);
  return rows[0] ?? null;
}

export async function getProfileByUserId(userId: string): Promise<ProfileRow | null> {
  const rows = await db.select().from(profiles).where(eq(profiles.userId, userId)).limit(1);
  return rows[0] ?? null;
}

/** Admin profile: the first profile (single-creator installs) or created on demand. */
export async function getAdminProfile(): Promise<ProfileRow | null> {
  return getDefaultProfile();
}

export async function ensureProfileForUser(userId: string, email: string): Promise<ProfileRow> {
  const existing = await getProfileByUserId(userId);
  if (existing) return existing;
  const fallback = await getDefaultProfile();
  if (fallback) {
    await db.update(profiles).set({ userId }).where(eq(profiles.id, fallback.id));
    return { ...fallback, userId };
  }
  const { newId } = await import("@/lib/crypto");
  const { slugify } = await import("@/lib/utils");
  const base = slugify(email.split("@")[0] ?? "creator") || "creator";
  const now = new Date();
  const row: ProfileRow = {
    id: newId("prf"),
    userId,
    username: base.slice(0, 28),
    displayName: process.env.BRAND_NAME?.trim() || "Your Brand",
    bio: process.env.SITE_TAGLINE?.trim() || "Everything I create, in one place.",
    avatarUrl: null,
    verifiedBadge: true,
    themePreset: process.env.DEFAULT_THEME_PRESET?.trim() || "creator-dark",
    customThemeJson: {},
    socialLinksJson: [],
    seoTitle: null,
    seoDescription: null,
    updatedAt: now,
    createdAt: now,
  };
  await db.insert(profiles).values(row);
  return row;
}

export type ResolvedBioBlock = BioBlockRow & { config: Record<string, unknown> };

/** Returns blocks merged with typed defaults for their block type. */
export function resolveBlockConfig<T extends BioBlockType>(type: T, raw: unknown): BlockConfigs[T] {
  const defaults = defaultConfigFor(type) as Record<string, unknown>;
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const merged = { ...defaults };
    for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
      if (value !== undefined) merged[key] = value;
    }
    return merged as BlockConfigs[T];
  }
  return defaults as BlockConfigs[T];
}

export async function listBioBlocks(
  profileId: string,
  options?: { activeOnly?: boolean },
): Promise<ResolvedBioBlock[]> {
  const now = new Date();
  const where = options?.activeOnly
    ? and(
        eq(bioBlocks.profileId, profileId),
        eq(bioBlocks.isActive, true),
        or(isNull(bioBlocks.scheduleStart), lte(bioBlocks.scheduleStart, now)),
        or(isNull(bioBlocks.scheduleEnd), gte(bioBlocks.scheduleEnd, now)),
      )
    : eq(bioBlocks.profileId, profileId);

  const rows = await db.select().from(bioBlocks).where(where).orderBy(asc(bioBlocks.sortOrder), asc(bioBlocks.createdAt));
  return rows.map((row) => ({
    ...row,
    config: resolveBlockConfig(row.type, row.configJson) as unknown as Record<string, unknown>,
  }));
}

export function profileTheme(profile: Pick<ProfileRow, "themePreset" | "customThemeJson">): ThemePreset {
  return resolveTheme(profile.themePreset, profile.customThemeJson);
}

export function profileSocialLinks(profile: Pick<ProfileRow, "socialLinksJson">): SocialLink[] {
  const links = profile.socialLinksJson;
  if (!Array.isArray(links)) return [];
  return links.filter(
    (l): l is SocialLink => Boolean(l && typeof l.platform === "string" && typeof l.url === "string"),
  );
}

/** Validates an automation flow stored as JSON, falling back safely. */
export function automationFlowOrNull(input: unknown) {
  const { flow } = parseFlow(input);
  return flow;
}

export function isProfileHandleAvailable(username: string): Promise<boolean> {
  return getProfileByUsername(username).then((p) => !p);
}

/**
 * Saves the bio builder: profile fields, theme/socials and the ordered block
 * list. Replaces all blocks for the profile atomically (delete + insert).
 */
export async function saveBioPage(profileId: string, input: SaveBioPageInput): Promise<ProfileRow> {
  const username = input.username.trim().toLowerCase();
  const clash = await getProfileByUsername(username);
  if (clash && clash.id !== profileId) throw new Error("That username is already taken.");
  const existing = await getProfileById(profileId);
  if (!existing) throw new Error("Profile not found.");

  const now = new Date();
  const custom = input.customTheme ?? {};
  const customTheme: CustomTheme = {};
  if (custom.bg) customTheme.bg = custom.bg;
  if (custom.surface) customTheme.surface = custom.surface;
  if (custom.text) customTheme.text = custom.text;
  if (custom.accent) customTheme.accent = custom.accent;
  if (custom.accentText) customTheme.accentText = custom.accentText;
  if (custom.radius) customTheme.radius = custom.radius;
  if (custom.font) customTheme.font = custom.font;

  const socials: SocialLink[] = [];
  for (const link of input.socialLinks) {
    const url = safeHttpUrl(link.url);
    if (!url) continue;
    socials.push({
      platform: link.platform.trim().toLowerCase().slice(0, 30),
      url,
      ...(link.label?.trim() ? { label: link.label.trim().slice(0, 40) } : {}),
    });
  }

  const [updated] = await db
    .update(profiles)
    .set({
      username,
      displayName: input.displayName.trim(),
      bio: input.bio.trim(),
      avatarUrl: safeImageUrl(input.avatarUrl) ?? null,
      verifiedBadge: input.verifiedBadge,
      themePreset: input.themePreset,
      customThemeJson: customTheme,
      socialLinksJson: socials,
      seoTitle: input.seoTitle?.trim() || null,
      seoDescription: input.seoDescription?.trim() || null,
      updatedAt: now,
    })
    .where(eq(profiles.id, profileId))
    .returning();
  if (!updated) throw new Error("Could not update profile.");

  const usedIds = new Set<string>();
  const rows = input.blocks.map((block, index) => {
    let id = block.id?.trim() || newId("blk");
    if (usedIds.has(id)) id = newId("blk");
    usedIds.add(id);
    const type = block.type as BioBlockType;
    const config = resolveBlockConfig(type, block.configJson) as unknown as Record<string, unknown>;
    const isLinkLike = type === "link" || type === "featured";
    const rawUrl = block.url?.trim() || "";
    const url = isLinkLike ? safeHttpUrl(rawUrl) : rawUrl ? safeHttpUrl(rawUrl) ?? rawUrl : null;
    return {
      id,
      profileId,
      type,
      title: block.title?.trim() || null,
      subtitle: block.subtitle?.trim() || null,
      url: url || null,
      thumbnailUrl: safeImageUrl(block.thumbnailUrl) ?? null,
      badgeText: block.badgeText?.trim() || null,
      configJson: config,
      scheduleStart: parseOptionalDate(block.scheduleStart),
      scheduleEnd: parseOptionalDate(block.scheduleEnd),
      sortOrder: index,
      isActive: block.isActive,
      createdAt: now,
    };
  });

  await db.delete(bioBlocks).where(eq(bioBlocks.profileId, profileId));
  if (rows.length > 0) await db.insert(bioBlocks).values(rows);
  return updated;
}

function parseOptionalDate(value: string | null | undefined): Date | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  const date = new Date(trimmed);
  return Number.isNaN(date.getTime()) ? null : date;
}
