import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { shortLinks, type ShortLinkRow } from "@/lib/db/schema";
import { newId } from "@/lib/crypto";
import { slugify } from "@/lib/utils";
import { safeHttpUrl } from "@/lib/safe";

export async function listShortLinks(profileId: string): Promise<ShortLinkRow[]> {
  return db.select().from(shortLinks).where(eq(shortLinks.profileId, profileId)).orderBy(desc(shortLinks.createdAt));
}

export async function getShortLinkBySlug(slug: string): Promise<ShortLinkRow | null> {
  const normalized = slug.trim().toLowerCase();
  if (!normalized) return null;
  const rows = await db.select().from(shortLinks).where(eq(shortLinks.slug, normalized)).limit(1);
  return rows[0] ?? null;
}

export async function getShortLinkById(profileId: string, id: string): Promise<ShortLinkRow | null> {
  const rows = await db
    .select()
    .from(shortLinks)
    .where(and(eq(shortLinks.id, id), eq(shortLinks.profileId, profileId)))
    .limit(1);
  return rows[0] ?? null;
}

export async function getShortLinkSlugs(profileId: string, limit = 100): Promise<{ slug: string; title: string | null }[]> {
  return db
    .select({ slug: shortLinks.slug, title: shortLinks.title })
    .from(shortLinks)
    .where(eq(shortLinks.profileId, profileId))
    .orderBy(desc(shortLinks.createdAt))
    .limit(limit);
}

function randomSlug(): string {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(7));
  let out = "";
  for (const b of bytes) out += alphabet[b % alphabet.length];
  return out;
}

/** Generates a unique slug, optionally suggesting one from a title. */
export async function suggestUniqueSlug(title: string): Promise<string> {
  const base = slugify(title).slice(0, 28) || `link-${randomSlug()}`;
  let candidate = base;
  for (let i = 0; i < 15; i++) {
    if (!(await getShortLinkBySlug(candidate))) return candidate;
    candidate = `${base}-${randomSlug().slice(0, 4)}`;
  }
  return `l-${randomSlug()}`;
}

export type ShortLinkInput = {
  profileId: string;
  id?: string;
  slug: string;
  targetUrl: string;
  title?: string | null;
  utmSource?: string | null;
  utmMedium?: string | null;
  utmCampaign?: string | null;
  isActive?: boolean;
};

export async function upsertShortLink(input: ShortLinkInput): Promise<{ link: ShortLinkRow; error?: string }> {
  const slug = input.slug.trim().toLowerCase();
  const target = safeHttpUrl(input.targetUrl, false);
  if (!target || target.startsWith("/")) return { link: null as unknown as ShortLinkRow, error: "Enter a valid https:// target URL." };
  const existingWithSlug = await getShortLinkBySlug(slug);
  if (existingWithSlug && existingWithSlug.id !== input.id) {
    return { link: null as unknown as ShortLinkRow, error: `The slug "${slug}" is already in use.` };
  }
  const values = {
    slug,
    targetUrl: target,
    title: input.title?.trim() || null,
    utmSource: input.utmSource?.trim() || null,
    utmMedium: input.utmMedium?.trim() || null,
    utmCampaign: input.utmCampaign?.trim() || null,
    isActive: input.isActive ?? true,
  };
  if (input.id) {
    const [updated] = await db
      .update(shortLinks)
      .set(values)
      .where(and(eq(shortLinks.id, input.id), eq(shortLinks.profileId, input.profileId)))
      .returning();
    if (!updated) return { link: null as unknown as ShortLinkRow, error: "Link not found." };
    return { link: updated };
  }
  const [created] = await db
    .insert(shortLinks)
    .values({ id: newId("lnk"), profileId: input.profileId, ...values })
    .returning();
  return { link: created! };
}

export async function deleteShortLink(profileId: string, id: string): Promise<void> {
  await db.delete(shortLinks).where(and(eq(shortLinks.id, id), eq(shortLinks.profileId, profileId)));
}

export async function setShortLinkActive(profileId: string, id: string, isActive: boolean): Promise<void> {
  await db
    .update(shortLinks)
    .set({ isActive })
    .where(and(eq(shortLinks.id, id), eq(shortLinks.profileId, profileId)));
}

export async function incrementShortLinkClicks(id: string): Promise<void> {
  await db
    .update(shortLinks)
    .set({ clickCount: sql`${shortLinks.clickCount} + 1` })
    .where(eq(shortLinks.id, id));
}

/** Appends stored UTM parameters to the target URL without clobbering existing ones. */
export function buildTrackedTarget(link: Pick<ShortLinkRow, "targetUrl" | "utmSource" | "utmMedium" | "utmCampaign">): string {
  const target = safeHttpUrl(link.targetUrl, false);
  if (!target || target.startsWith("/")) return link.targetUrl;
  const utms: [string, string | null][] = [
    ["utm_source", link.utmSource],
    ["utm_medium", link.utmMedium],
    ["utm_campaign", link.utmCampaign],
  ];
  if (!utms.some(([, v]) => v && v.trim())) return target;
  try {
    const url = new URL(target);
    for (const [key, value] of utms) {
      if (value && value.trim() && !url.searchParams.has(key)) {
        url.searchParams.set(key, value.trim());
      }
    }
    return url.toString();
  } catch {
    return target;
  }
}
