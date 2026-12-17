import { and, asc, desc, eq, isNotNull, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  automationLogs,
  automationRuns,
  automations,
  igAccounts,
  webhookEvents,
  type AutomationLogRow,
  type AutomationRow,
  type AutomationRunRow,
  type IgAccountRow,
  type WebhookEventRow,
} from "@/lib/db/schema";
import { encryptString, newId } from "@/lib/crypto";
import { parseFlow } from "@/lib/automation/types";
import type { AutomationSaveInput } from "@/lib/validation/schemas";
import type { AutomationStatus } from "@/lib/automation/types";
import type { IgApiBase } from "@/lib/domain";

/* -------------------------------------------------------------------------- */
/*  Instagram accounts                                                        */
/* -------------------------------------------------------------------------- */

export async function listIgAccounts(profileId: string): Promise<IgAccountRow[]> {
  return db.select().from(igAccounts).where(eq(igAccounts.profileId, profileId)).orderBy(desc(igAccounts.connectedAt));
}

export async function getIgAccount(profileId: string, id: string): Promise<IgAccountRow | null> {
  const rows = await db
    .select()
    .from(igAccounts)
    .where(and(eq(igAccounts.id, id), eq(igAccounts.profileId, profileId)))
    .limit(1);
  return rows[0] ?? null;
}

export async function getActiveIgAccounts(profileId: string): Promise<IgAccountRow[]> {
  return db
    .select()
    .from(igAccounts)
    .where(and(eq(igAccounts.profileId, profileId), eq(igAccounts.isActive, true)))
    .orderBy(desc(igAccounts.connectedAt));
}

export type UpsertIgAccountInput = {
  profileId: string;
  igUserId: string;
  igUsername: string;
  apiBase: IgApiBase;
  accessToken: string;
  tokenExpiresAt?: Date | null;
  pageId?: string | null;
};

/** Stores a connected Instagram account. The token is AES-256-GCM encrypted. */
export async function upsertIgAccount(input: UpsertIgAccountInput): Promise<IgAccountRow> {
  const existing = (
    await db.select().from(igAccounts).where(eq(igAccounts.igUserId, input.igUserId)).limit(1)
  )[0];
  const encrypted = encryptString(input.accessToken);
  if (existing) {
    const [updated] = await db
      .update(igAccounts)
      .set({
        profileId: input.profileId,
        igUsername: input.igUsername,
        apiBase: input.apiBase,
        accessTokenEncrypted: encrypted,
        tokenExpiresAt: input.tokenExpiresAt ?? null,
        pageId: input.pageId ?? null,
        isActive: true,
        connectedAt: new Date(),
      })
      .where(eq(igAccounts.id, existing.id))
      .returning();
    return updated!;
  }
  const [created] = await db
    .insert(igAccounts)
    .values({
      id: newId("iga"),
      profileId: input.profileId,
      igUserId: input.igUserId,
      igUsername: input.igUsername,
      apiBase: input.apiBase,
      accessTokenEncrypted: encrypted,
      tokenExpiresAt: input.tokenExpiresAt ?? null,
      pageId: input.pageId ?? null,
      isActive: true,
      connectedAt: new Date(),
    })
    .returning();
  return created!;
}

export async function removeIgAccount(profileId: string, id: string): Promise<boolean> {
  const rows = await db
    .delete(igAccounts)
    .where(and(eq(igAccounts.id, id), eq(igAccounts.profileId, profileId)))
    .returning({ id: igAccounts.id });
  if (rows.length > 0) {
    await db
      .update(automations)
      .set({ igAccountId: null, status: "draft", updatedAt: new Date() })
      .where(and(eq(automations.profileId, profileId), eq(automations.igAccountId, id)));
  }
  return rows.length > 0;
}

/* -------------------------------------------------------------------------- */
/*  Automations CRUD                                                          */
/* -------------------------------------------------------------------------- */

export type AutomationListRow = AutomationRow & { igUsername: string | null };

export async function listAutomations(profileId: string): Promise<AutomationListRow[]> {
  const rows = await db
    .select({ automation: automations, igUsername: igAccounts.igUsername })
    .from(automations)
    .leftJoin(igAccounts, eq(automations.igAccountId, igAccounts.id))
    .where(eq(automations.profileId, profileId))
    .orderBy(desc(automations.updatedAt));
  return rows.map((r) => ({ ...r.automation, igUsername: r.igUsername }));
}

export async function getAutomation(profileId: string, id: string): Promise<AutomationListRow | null> {
  const rows = await db
    .select({ automation: automations, igUsername: igAccounts.igUsername })
    .from(automations)
    .leftJoin(igAccounts, eq(automations.igAccountId, igAccounts.id))
    .where(and(eq(automations.id, id), eq(automations.profileId, profileId)))
    .limit(1);
  const row = rows[0];
  return row ? { ...row.automation, igUsername: row.igUsername } : null;
}

function assertFlowValid(input: AutomationSaveInput): void {
  const { flow, issues } = parseFlow(input.flow);
  if (!flow) {
    const first = issues.find((i) => i.level === "error");
    throw new Error(first?.message ?? "The automation flow is invalid.");
  }
  const errors = issues.filter((i) => i.level === "error");
  if (errors.length > 0) throw new Error(errors[0]!.message);
}

export async function createAutomation(profileId: string, input: AutomationSaveInput): Promise<AutomationRow> {
  assertFlowValid(input);
  const accountId = input.igAccountId?.trim() || null;
  if (accountId) {
    const account = await getIgAccount(profileId, accountId);
    if (!account) throw new Error("Selected Instagram account was not found.");
  }
  const now = new Date();
  const [created] = await db
    .insert(automations)
    .values({
      id: newId("aut"),
      profileId,
      igAccountId: accountId,
      name: input.name,
      triggerType: input.triggerType,
      postScope: input.postScope,
      targetMediaId: input.postScope === "specific" ? input.targetMediaId?.trim() || null : null,
      matchMode: input.matchMode,
      keywordsJson: input.keywords,
      cooldownMinutes: input.cooldownMinutes,
      flowJson: input.flow,
      status: input.status === "active" && !accountId ? "draft" : input.status,
      createdAt: now,
      updatedAt: now,
    })
    .returning();
  return created!;
}

export async function updateAutomation(
  profileId: string,
  id: string,
  input: AutomationSaveInput,
): Promise<AutomationRow> {
  assertFlowValid(input);
  const existing = await getAutomation(profileId, id);
  if (!existing) throw new Error("Automation not found.");
  const accountId = input.igAccountId?.trim() || null;
  if (accountId) {
    const account = await getIgAccount(profileId, accountId);
    if (!account) throw new Error("Selected Instagram account was not found.");
  }
  const [updated] = await db
    .update(automations)
    .set({
      igAccountId: accountId,
      name: input.name,
      triggerType: input.triggerType,
      postScope: input.postScope,
      targetMediaId: input.postScope === "specific" ? input.targetMediaId?.trim() || null : null,
      matchMode: input.matchMode,
      keywordsJson: input.keywords,
      cooldownMinutes: input.cooldownMinutes,
      flowJson: input.flow,
      status: input.status === "active" && !accountId ? "draft" : input.status,
      updatedAt: new Date(),
    })
    .where(and(eq(automations.id, id), eq(automations.profileId, profileId)))
    .returning();
  return updated!;
}

export async function setAutomationStatus(
  profileId: string,
  id: string,
  status: AutomationStatus,
): Promise<{ ok: boolean; error?: string }> {
  const existing = await getAutomation(profileId, id);
  if (!existing) return { ok: false, error: "Automation not found." };
  if (status === "active" && !existing.igAccountId) {
    return { ok: false, error: "Connect and select an Instagram account before activating this automation." };
  }
  await db
    .update(automations)
    .set({ status, updatedAt: new Date() })
    .where(and(eq(automations.id, id), eq(automations.profileId, profileId)));
  return { ok: true };
}

export async function deleteAutomation(profileId: string, id: string): Promise<boolean> {
  const rows = await db
    .delete(automations)
    .where(and(eq(automations.id, id), eq(automations.profileId, profileId)))
    .returning({ id: automations.id });
  return rows.length > 0;
}

/* -------------------------------------------------------------------------- */
/*  Inbox: runs, logs, webhook events                                         */
/* -------------------------------------------------------------------------- */

export type InboxLog = AutomationLogRow & { automationName: string | null; igUsername: string | null };
export type InboxRun = AutomationRunRow & { automationName: string };
export type InboxWebhookEvent = Pick<
  WebhookEventRow,
  "id" | "provider" | "externalEventId" | "processStatus" | "retryCount" | "errorMessage" | "receivedAt" | "processedAt" | "signatureValid"
>;

export async function listAutomationLogs(profileId: string, limit = 80): Promise<InboxLog[]> {
  const rows = await db
    .select({ log: automationLogs, automationName: automations.name, runIgUsername: automationRuns.igUsername })
    .from(automationLogs)
    .innerJoin(automations, eq(automationLogs.automationId, automations.id))
    .leftJoin(automationRuns, eq(automationLogs.runId, automationRuns.id))
    .where(eq(automations.profileId, profileId))
    .orderBy(desc(automationLogs.createdAt))
    .limit(Math.min(limit, 300));
  return rows.map((r) => ({ ...r.log, automationName: r.automationName, igUsername: r.runIgUsername }));
}

export async function listAutomationRuns(profileId: string, limit = 50): Promise<InboxRun[]> {
  const rows = await db
    .select({ run: automationRuns, automationName: automations.name })
    .from(automationRuns)
    .innerJoin(automations, eq(automationRuns.automationId, automations.id))
    .where(eq(automations.profileId, profileId))
    .orderBy(desc(automationRuns.createdAt))
    .limit(Math.min(limit, 200));
  return rows.map((r) => ({ ...r.run, automationName: r.automationName }));
}

export async function listWebhookEvents(limit = 50): Promise<InboxWebhookEvent[]> {
  return db
    .select({
      id: webhookEvents.id,
      provider: webhookEvents.provider,
      externalEventId: webhookEvents.externalEventId,
      processStatus: webhookEvents.processStatus,
      retryCount: webhookEvents.retryCount,
      errorMessage: webhookEvents.errorMessage,
      receivedAt: webhookEvents.receivedAt,
      processedAt: webhookEvents.processedAt,
      signatureValid: webhookEvents.signatureValid,
    })
    .from(webhookEvents)
    .orderBy(desc(webhookEvents.receivedAt))
    .limit(Math.min(limit, 200));
}

export async function getAutomationStats(profileId: string): Promise<{
  total: number;
  active: number;
  triggers: number;
  dms: number;
  errors24h: number;
}> {
  const [row] = await db
    .select({
      total: sql<number>`count(*)::int`,
      active: sql<number>`count(*) filter (where ${automations.status} = 'active')::int`,
      triggers: sql<number>`coalesce(sum(${automations.statsTriggers}), 0)::int`,
      dms: sql<number>`coalesce(sum(${automations.statsDmsSent}), 0)::int`,
    })
    .from(automations)
    .where(eq(automations.profileId, profileId));
  const since = new Date(Date.now() - 86_400_000);
  const [errRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(automationLogs)
    .innerJoin(automations, eq(automationLogs.automationId, automations.id))
    .where(
      and(
        eq(automations.profileId, profileId),
        eq(automationLogs.actionType, "error"),
        sql`${automationLogs.createdAt} >= ${since.toISOString()}`,
      ),
    );
  return {
    total: row?.total ?? 0,
    active: row?.active ?? 0,
    triggers: row?.triggers ?? 0,
    dms: row?.dms ?? 0,
    errors24h: errRow?.count ?? 0,
  };
}

export async function listStaleWaitingRuns(olderThan: Date): Promise<AutomationRunRow[]> {
  return db
    .select()
    .from(automationRuns)
    .where(
      and(
        eq(automationRuns.status, "waiting_reply"),
        isNotNull(automationRuns.expiresAt),
        sql`${automationRuns.expiresAt} < ${olderThan.toISOString()}`,
      ),
    )
    .orderBy(asc(automationRuns.lastActionAt))
    .limit(50);
}
