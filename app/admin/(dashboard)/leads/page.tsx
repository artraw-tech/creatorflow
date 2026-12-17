import type { Metadata } from "next";
import { LeadsTable, type AdminLead } from "@/components/admin/LeadsTable";
import { getAdminProfile } from "@/lib/data/profile";
import { getLeadCounts, listLeadTags, listLeads } from "@/lib/data/leads";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Leads" };

export default async function AdminLeadsPage() {
  const profile = await getAdminProfile();
  if (!profile) return null;

  const [rows, counts, tags] = await Promise.all([
    listLeads(profile.id, { limit: 2000 }),
    getLeadCounts(profile.id),
    listLeadTags(profile.id),
  ]);

  const leads: AdminLead[] = rows.map((row) => ({
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    igUsername: row.igUsername,
    igUserId: row.igUserId,
    source: row.source,
    sourceRefId: row.sourceRefId,
    tags: row.tagsJson ?? [],
    createdAt: row.createdAt.toISOString(),
  }));

  return <LeadsTable leads={leads} counts={counts} tags={tags} />;
}
