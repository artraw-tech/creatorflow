import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { leads, type LeadRow } from "@/lib/db/schema";
import { newId } from "@/lib/crypto";
import type { LeadSource } from "@/lib/domain";
import { isValidEmail, isValidPhone, normalizeEmail, normalizePhone } from "@/lib/utils";

export type LeadInput = {
  profileId: string;
  name?: string | null;
  email?: string | null;
  phone?: string | null;
  igUserId?: string | null;
  igUsername?: string | null;
  source: LeadSource;
  sourceRefId?: string | null;
  tags?: string[];
};

function cleanTags(tags?: string[] | null): string[] {
  if (!tags) return [];
  return Array.from(new Set(tags.map((t) => t.trim()).filter((t) => t.length > 0 && t.length <= 40))).slice(0, 25);
}

function mergeTags(existing: string[], incoming: string[]): string[] {
  return cleanTags([...(existing ?? []), ...incoming]);
}

function normalizeEmailOrNull(email?: string | null): string | null {
  if (!email) return null;
  const normalized = normalizeEmail(email);
  return isValidEmail(normalized) ? normalized : null;
}

function normalizePhoneOrNull(phone?: string | null): string | null {
  if (!phone) return null;
  const normalized = normalizePhone(phone);
  return isValidPhone(normalized) ? normalized : null;
}

/**
 * Creates or merges a CRM lead. Identity priority: igUserId, then email, then phone.
 * Re-submitting a form updates the name, fills missing fields and unions tags.
 */
export async function captureLead(input: LeadInput): Promise<{ lead: LeadRow; created: boolean }> {
  const email = normalizeEmailOrNull(input.email);
  const phone = normalizePhoneOrNull(input.phone);
  const igUserId = input.igUserId?.trim() || null;
  const name = input.name?.trim().slice(0, 80) || null;
  const tags = cleanTags(input.tags);
  if (!email && !phone && !igUserId) {
    throw new Error("At least an email, phone number or Instagram user is required.");
  }

  let existing: LeadRow | undefined;
  if (igUserId) {
    const rows = await db
      .select()
      .from(leads)
      .where(and(eq(leads.profileId, input.profileId), eq(leads.igUserId, igUserId)))
      .limit(1);
    existing = rows[0];
  }
  if (!existing && email) {
    const rows = await db
      .select()
      .from(leads)
      .where(and(eq(leads.profileId, input.profileId), eq(leads.email, email)))
      .orderBy(desc(leads.createdAt))
      .limit(1);
    existing = rows[0];
  }
  if (!existing && phone) {
    const rows = await db
      .select()
      .from(leads)
      .where(and(eq(leads.profileId, input.profileId), eq(leads.phone, phone)))
      .orderBy(desc(leads.createdAt))
      .limit(1);
    existing = rows[0];
  }

  if (existing) {
    const [updated] = await db
      .update(leads)
      .set({
        name: name ?? existing.name,
        email: existing.email ?? email,
        phone: existing.phone ?? phone,
        igUserId: existing.igUserId ?? igUserId,
        igUsername: existing.igUsername ?? (input.igUsername?.trim() || null),
        sourceRefId: input.sourceRefId ?? existing.sourceRefId,
        tagsJson: mergeTags(existing.tagsJson ?? [], tags),
      })
      .where(eq(leads.id, existing.id))
      .returning();
    return { lead: updated ?? existing, created: false };
  }

  const [created] = await db
    .insert(leads)
    .values({
      id: newId("led"),
      profileId: input.profileId,
      name,
      email,
      phone,
      igUserId,
      igUsername: input.igUsername?.trim() || null,
      source: input.source,
      sourceRefId: input.sourceRefId ?? null,
      tagsJson: tags,
      createdAt: new Date(),
    })
    .returning();
  if (!created) throw new Error("Could not save lead.");
  return { lead: created, created: true };
}

/** Upserts a lead by Instagram-scoped user id (used by DM lead capture). */
export async function upsertIgLead(input: {
  profileId: string;
  igUserId: string;
  igUsername?: string | null;
  email?: string | null;
  phone?: string | null;
  name?: string | null;
  tags?: string[];
  sourceRefId?: string | null;
}): Promise<{ lead: LeadRow; created: boolean }> {
  return captureLead({
    profileId: input.profileId,
    igUserId: input.igUserId,
    igUsername: input.igUsername,
    email: input.email,
    phone: input.phone,
    name: input.name,
    source: "dm",
    sourceRefId: input.sourceRefId,
    tags: input.tags ?? ["dm"],
  });
}

export async function addLeadTags(profileId: string, leadId: string, tags: string[]): Promise<LeadRow | null> {
  const rows = await db
    .select()
    .from(leads)
    .where(and(eq(leads.id, leadId), eq(leads.profileId, profileId)))
    .limit(1);
  const existing = rows[0];
  if (!existing) return null;
  const [updated] = await db
    .update(leads)
    .set({ tagsJson: mergeTags(existing.tagsJson ?? [], tags) })
    .where(eq(leads.id, existing.id))
    .returning();
  return updated ?? null;
}

export async function updateLead(
  profileId: string,
  input: { id: string; name?: string | null; email?: string | null; phone?: string | null; tags: string[] },
): Promise<LeadRow | null> {
  const email = input.email ? normalizeEmail(input.email) : null;
  if (email && !isValidEmail(email)) throw new Error("Enter a valid email address.");
  const phone = input.phone ? normalizePhone(input.phone) : null;
  if (phone && !isValidPhone(phone)) throw new Error("Enter a valid phone number.");
  const [updated] = await db
    .update(leads)
    .set({
      name: input.name?.trim() || null,
      email,
      phone,
      tagsJson: cleanTags(input.tags),
    })
    .where(and(eq(leads.id, input.id), eq(leads.profileId, profileId)))
    .returning();
  return updated ?? null;
}

export async function deleteLead(profileId: string, id: string): Promise<void> {
  await db.delete(leads).where(and(eq(leads.id, id), eq(leads.profileId, profileId)));
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (m) => `\\${m}`);
}

export async function listLeads(
  profileId: string,
  options?: { search?: string; source?: LeadSource | "all"; limit?: number },
): Promise<LeadRow[]> {
  const filters = [eq(leads.profileId, profileId)];
  if (options?.source && options.source !== "all") filters.push(eq(leads.source, options.source));
  const search = options?.search?.trim();
  if (search) {
    const pattern = `%${escapeLike(search)}%`;
    filters.push(
      or(
        ilike(leads.name, pattern),
        ilike(leads.email, pattern),
        ilike(leads.phone, pattern),
        ilike(leads.igUsername, pattern),
        sql`${leads.tagsJson}::text ILIKE ${pattern}`,
      )!,
    );
  }
  return db
    .select()
    .from(leads)
    .where(and(...filters))
    .orderBy(desc(leads.createdAt))
    .limit(Math.min(options?.limit ?? 500, 2000));
}

export async function getLeadCounts(profileId: string): Promise<{ total: number; today: number; withEmail: number }> {
  const startOfToday = new Date();
  startOfToday.setUTCHours(0, 0, 0, 0);
  const [row] = await db
    .select({
      total: sql<number>`count(*)::int`,
      today: sql<number>`count(*) filter (where ${leads.createdAt} >= ${startOfToday})::int`,
      withEmail: sql<number>`count(*) filter (where ${leads.email} is not null)::int`,
    })
    .from(leads)
    .where(eq(leads.profileId, profileId));
  return { total: row?.total ?? 0, today: row?.today ?? 0, withEmail: row?.withEmail ?? 0 };
}

/** Collects all distinct tags used by a profile's leads (for filters/autocomplete). */
export async function listLeadTags(profileId: string): Promise<string[]> {
  const rows = await db.select({ tags: leads.tagsJson }).from(leads).where(eq(leads.profileId, profileId));
  const tags = new Set<string>();
  for (const row of rows) for (const tag of row.tags ?? []) tags.add(tag);
  return Array.from(tags).sort((a, b) => a.localeCompare(b));
}

export function leadsToCsv(rows: LeadRow[]): string {
  const header = ["id", "name", "email", "phone", "instagram_username", "instagram_user_id", "source", "source_ref", "tags", "created_at_ist"];
  const escape = (value: unknown): string => {
    if (value === null || value === undefined) return "";
    const text = String(value);
    // Mitigate CSV formula injection in spreadsheet apps.
    const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
    return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
  };
  const lines = rows.map((r) =>
    [
      r.id,
      r.name,
      r.email,
      r.phone,
      r.igUsername,
      r.igUserId,
      r.source,
      r.sourceRefId,
      (r.tagsJson ?? []).join("; "),
      new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }).format(r.createdAt),
    ]
      .map(escape)
      .join(","),
  );
  return `\uFEFF${header.join(",")}\n${lines.join("\n")}\n`;
}
