import type { Metadata } from "next";
import { InboxView, type InboxLogItem, type InboxRunItem, type InboxWebhookItem } from "@/components/admin/InboxView";
import { getAdminProfile } from "@/lib/data/profile";
import {
  getAutomationStats,
  listAutomationLogs,
  listAutomationRuns,
  listWebhookEvents,
} from "@/lib/data/automations";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Inbox & logs" };

export default async function AdminInboxPage() {
  const profile = await getAdminProfile();
  if (!profile) return null;

  const [logRows, runRows, webhookRows, stats] = await Promise.all([
    listAutomationLogs(profile.id, 120),
    listAutomationRuns(profile.id, 80),
    listWebhookEvents(60),
    getAutomationStats(profile.id),
  ]);

  const logs: InboxLogItem[] = logRows.map((row) => ({
    id: row.id,
    automationId: row.automationId,
    automationName: row.automationName,
    igUserId: row.igUserId,
    igUsername: row.igUsername,
    actionType: row.actionType,
    requestSummaryJson: row.requestSummaryJson ?? {},
    responseStatus: row.responseStatus,
    errorMessage: row.errorMessage,
    createdAt: row.createdAt.toISOString(),
  }));

  const runs: InboxRunItem[] = runRows.map((row) => ({
    id: row.id,
    automationId: row.automationId,
    automationName: row.automationName,
    igUserId: row.igUserId,
    igUsername: row.igUsername,
    triggerText: row.triggerText,
    currentNodeId: row.currentNodeId,
    status: row.status,
    stateJson: {
      waiting: row.stateJson?.waiting
        ? { kind: row.stateJson.waiting.kind, attempts: row.stateJson.waiting.attempts }
        : undefined,
    },
    lastActionAt: row.lastActionAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
  }));

  const webhooks: InboxWebhookItem[] = webhookRows.map((row) => ({
    id: row.id,
    provider: row.provider,
    externalEventId: row.externalEventId,
    processStatus: row.processStatus,
    retryCount: row.retryCount,
    errorMessage: row.errorMessage,
    signatureValid: row.signatureValid,
    receivedAt: row.receivedAt.toISOString(),
    processedAt: row.processedAt ? row.processedAt.toISOString() : null,
  }));

  return <InboxView logs={logs} runs={runs} webhooks={webhooks} stats={stats} />;
}
