import type { Metadata } from "next";
import { AutomationsManager, type AdminAutomation } from "@/components/admin/AutomationsManager";
import { getAdminProfile } from "@/lib/data/profile";
import { getAutomationStats, listAutomations, listIgAccounts } from "@/lib/data/automations";
import { getShortLinkSlugs } from "@/lib/data/links";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Automations" };

export default async function AdminAutomationsPage() {
  const profile = await getAdminProfile();
  if (!profile) return null;

  const [rows, accounts, stats, links] = await Promise.all([
    listAutomations(profile.id),
    listIgAccounts(profile.id),
    getAutomationStats(profile.id),
    getShortLinkSlugs(profile.id, 100),
  ]);

  const automations: AdminAutomation[] = rows.map((row) => ({
    id: row.id,
    name: row.name,
    triggerType: row.triggerType,
    postScope: row.postScope,
    targetMediaId: row.targetMediaId,
    matchMode: row.matchMode,
    keywords: row.keywordsJson ?? [],
    cooldownMinutes: row.cooldownMinutes,
    status: row.status,
    igAccountId: row.igAccountId,
    igUsername: row.igUsername,
    statsTriggers: row.statsTriggers,
    statsDmsSent: row.statsDmsSent,
    statsClicks: row.statsClicks,
    flowJson: row.flowJson,
    updatedAt: row.updatedAt.toISOString(),
  }));

  return (
    <AutomationsManager
      automations={automations}
      igAccounts={accounts.map((a) => ({ id: a.id, igUsername: a.igUsername, isActive: a.isActive }))}
      stats={stats}
      username={profile.username}
      linkSlugs={links.map((l) => l.slug)}
    />
  );
}
