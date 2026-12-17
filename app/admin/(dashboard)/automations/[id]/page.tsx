import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FlowBuilder, type FlowBuilderAutomation } from "@/components/admin/FlowBuilder";
import { getAdminProfile } from "@/lib/data/profile";
import { getAutomation, listIgAccounts } from "@/lib/data/automations";
import { getShortLinkSlugs } from "@/lib/data/links";
import { createEmptyFlow, parseFlow } from "@/lib/automation/types";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Flow builder" };

export default async function AutomationEditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const profile = await getAdminProfile();
  if (!profile) return null;

  const [row, accounts, links] = await Promise.all([
    getAutomation(profile.id, id),
    listIgAccounts(profile.id),
    getShortLinkSlugs(profile.id, 100),
  ]);
  if (!row) notFound();

  const parsed = parseFlow(row.flowJson);
  const flow = parsed.flow ?? createEmptyFlow();

  const automation: FlowBuilderAutomation = {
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
    updatedAt: row.updatedAt.toISOString(),
    flow,
  };

  return (
    <div className="space-y-4">
      {!parsed.flow ? (
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/[0.07] px-4 py-3 sm:flex-row sm:items-center">
          <p className="text-sm text-amber-100">
            The saved flow was invalid, so a blank canvas was loaded. Saving will replace it.
          </p>
          <Button asChild variant="outline" size="sm" className="shrink-0 border-amber-500/30 text-amber-100">
            <Link href="/admin/automations">Back to list</Link>
          </Button>
        </div>
      ) : null}
      <FlowBuilder
        automation={automation}
        igAccounts={accounts.map((a) => ({ id: a.id, igUsername: a.igUsername, isActive: a.isActive }))}
        linkSlugs={links}
        username={profile.username}
      />
    </div>
  );
}
