import { and, asc, desc, eq, lte, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  analyticsEvents,
  automationJobs,
  automationLogs,
  automationRuns,
  automations,
  igAccounts,
  shortLinks,
  webhookEvents,
  type AutomationRow,
  type AutomationRunRow,
  type IgAccountRow,
  type WebhookEventRow,
} from "@/lib/db/schema";
import { decryptString, newId } from "@/lib/crypto";
import { INTERNAL_PAYLOADS, parseFlow } from "@/lib/automation/types";
import { isInCooldown, matchTriggerText } from "@/lib/automation/matcher";
import { createAutomationRun, executeRun, logAction } from "@/lib/automation/engine";
import { parseInstagramWebhook, type ParsedIgEvent } from "@/lib/instagram/webhook";
import { GraphApiClient } from "@/lib/instagram/api";
import { siteConfig } from "@/lib/config";
import { truncate } from "@/lib/utils";

/* -------------------------------------------------------------------------- */
/*  Account resolution                                                        */
/* -------------------------------------------------------------------------- */

async function findAccountForEntry(entryId: string): Promise<IgAccountRow | null> {
  if (!entryId) return null;
  const rows = await db
    .select()
    .from(igAccounts)
    .where(
      and(
        eq(igAccounts.isActive, true),
        or(eq(igAccounts.igUserId, entryId), eq(igAccounts.pageId, entryId)),
      ),
    )
    .limit(1);
  return rows[0] ?? null;
}

export async function accountApi(account: IgAccountRow): Promise<
  { ok: true; api: GraphApiClient } | { ok: false; error: string }
> {
  try {
    const token = decryptString(account.accessTokenEncrypted);
    const api = new GraphApiClient({
      igUserId: account.igUserId,
      pageId: account.pageId,
      apiBase: account.apiBase,
      accessToken: token,
    });
    return { ok: true, api };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Could not decrypt Instagram token.",
    };
  }
}

/* -------------------------------------------------------------------------- */
/*  Cooldown                                                                  */
/* -------------------------------------------------------------------------- */

async function findMatchingAutomation(input: {
  profileId: string;
  igAccountId: string;
  triggerType: "comment" | "dm" | "story_reply";
  text: string;
  mediaId?: string | null;
}): Promise<AutomationRow | null> {
  const candidates = await db
    .select()
    .from(automations)
    .where(
      and(
        eq(automations.profileId, input.profileId),
        eq(automations.igAccountId, input.igAccountId),
        eq(automations.status, "active"),
        eq(automations.triggerType, input.triggerType),
      ),
    )
    .orderBy(desc(automations.updatedAt));

  for (const automation of candidates) {
    if (input.triggerType === "comment" && automation.postScope === "specific" && automation.targetMediaId) {
      if (!input.mediaId || input.mediaId !== automation.targetMediaId) continue;
    }
    const match = matchTriggerText({
      text: input.text,
      keywords: automation.keywordsJson ?? [],
      mode: automation.matchMode,
    });
    if (!match.matched) continue;
    return automation;
  }
  return null;
}

/* -------------------------------------------------------------------------- */
/*  Quick reply URL clicks (CF_URL:<slug>)                                    */
/* -------------------------------------------------------------------------- */

async function handleUrlQuickReply(input: {
  account: IgAccountRow;
  senderId: string;
  slug: string;
}): Promise<{ handled: boolean; error?: string }> {
  const slug = input.slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 80);
  if (!slug) return { handled: false };
  const link = (
    await db
      .select()
      .from(shortLinks)
      .where(and(eq(shortLinks.slug, slug), eq(shortLinks.profileId, input.account.profileId), eq(shortLinks.isActive, true)))
      .limit(1)
  )[0];

  const latestAutomation = (
    await db
      .select()
      .from(automations)
      .where(and(eq(automations.profileId, input.account.profileId), eq(automations.igAccountId, input.account.id)))
      .orderBy(desc(automations.updatedAt))
      .limit(1)
  )[0];

  if (!link) {
    await logAction({
      automationId: latestAutomation?.id ?? null,
      igUserId: input.senderId,
      actionType: "error",
      summary: { context: "dm_link_click", slug },
      errorMessage: `Short link "${slug}" was clicked in DM but does not exist or is inactive.`,
    });
    return { handled: true, error: "Short link missing." };
  }

  const apiResult = await accountApi(input.account);
  if (!apiResult.ok) {
    await logAction({
      automationId: latestAutomation?.id ?? null,
      igUserId: input.senderId,
      actionType: "error",
      summary: { context: "dm_link_click", slug },
      errorMessage: apiResult.error,
    });
    return { handled: true, error: apiResult.error };
  }
  const trackedUrl = `${siteConfig.url}/go/${link.slug}`;
  const result = await apiResult.api.sendDm(input.senderId, {
    text: `Here's your link 👉 ${trackedUrl}`,
  });
  if (result.ok) {
    if (latestAutomation) {
      await db
        .update(automations)
        .set({ statsClicks: sql`${automations.statsClicks} + 1` })
        .where(eq(automations.id, latestAutomation.id));
    }
    await logAction({
      automationId: latestAutomation?.id ?? null,
      igUserId: input.senderId,
      actionType: "quick_reply",
      summary: { label: "DM link button clicked", slug, url: trackedUrl, messageId: result.data?.message_id ?? null },
      responseStatus: result.status,
    });
    try {
      await db.insert(analyticsEvents).values({
        id: newId("evt"),
        profileId: input.account.profileId,
        eventType: "dm_link_click",
        refId: slug,
        countryCode: null,
      });
    } catch {
      // analytics failures must never block messaging
    }
  } else {
    await logAction({
      automationId: latestAutomation?.id ?? null,
      igUserId: input.senderId,
      actionType: "error",
      summary: { context: "dm_link_click", slug, retryable: result.retryable },
      responseStatus: result.status,
      errorMessage: truncate(result.error, 300),
    });
  }
  return { handled: true, error: result.ok ? undefined : result.error };
}

/* -------------------------------------------------------------------------- */
/*  Incoming event handling                                                   */
/* -------------------------------------------------------------------------- */

async function handleCommentEvent(event: ParsedIgEvent, webhookEventId: string | null): Promise<void> {
  const account = await findAccountForEntry(event.igAccountId);
  if (!account) return;
  const commenterId = event.fromId?.trim();
  if (!commenterId || commenterId === account.igUserId) return; // ignore own / missing author
  const text = (event.text ?? "").slice(0, 1000);

  const automation = await findMatchingAutomation({
    profileId: account.profileId,
    igAccountId: account.id,
    triggerType: "comment",
    text,
    mediaId: event.mediaId ?? null,
  });
  if (!automation) return;
  if (await isAutomationInCooldownForUser(automation, commenterId)) return;

  const run = await createAutomationRun({
    automation,
    webhookEventId,
    igUserId: commenterId,
    igUsername: event.fromUsername ?? null,
    triggerText: text,
    vars: {
      comment_id: event.commentId ?? "",
      media_id: event.mediaId ?? "",
      username: event.fromUsername ?? "",
      trigger_text: text,
      source: "comment",
    },
  });
  if (!run) return;
  await executeRun(run.id);
}

async function isAutomationInCooldownForUser(automation: AutomationRow, igUserId: string): Promise<boolean> {
  if (!automation.cooldownMinutes || automation.cooldownMinutes <= 0) return false;
  const lastRun = (
    await db
      .select({ createdAt: automationRuns.createdAt })
      .from(automationRuns)
      .where(and(eq(automationRuns.automationId, automation.id), eq(automationRuns.igUserId, igUserId)))
      .orderBy(desc(automationRuns.createdAt))
      .limit(1)
  )[0];
  if (!lastRun) return false;
  return isInCooldown(lastRun.createdAt, automation.cooldownMinutes);
}

async function findWaitingRun(profileId: string, igUserId: string, accountId: string): Promise<AutomationRunRow | null> {
  const nowIso = new Date().toISOString();
  const rows = await db
    .select({ run: automationRuns })
    .from(automationRuns)
    .innerJoin(automations, eq(automationRuns.automationId, automations.id))
    .where(
      and(
        eq(automationRuns.igUserId, igUserId),
        eq(automationRuns.status, "waiting_reply"),
        eq(automations.profileId, profileId),
        or(eq(automations.igAccountId, accountId), sql`${automations.igAccountId} is null`),
        or(sql`${automationRuns.expiresAt} is null`, sql`${automationRuns.expiresAt} > ${nowIso}`),
      ),
    )
    .orderBy(desc(automationRuns.lastActionAt))
    .limit(1);
  return rows[0]?.run ?? null;
}

async function handleMessageEvent(event: ParsedIgEvent, webhookEventId: string | null): Promise<void> {
  const account = await findAccountForEntry(event.igAccountId);
  if (!account) return;
  const senderId = event.senderId?.trim();
  if (!senderId || senderId === account.igUserId || event.isEcho) return;
  const payload = event.quickReplyPayload?.trim() || null;
  const text = (event.text ?? "").slice(0, 1000);

  // 1. URL button payload from a previous DM.
  if (payload?.startsWith(INTERNAL_PAYLOADS.urlPrefix)) {
    await handleUrlQuickReply({
      account,
      senderId,
      slug: payload.slice(INTERNAL_PAYLOADS.urlPrefix.length),
    });
    return;
  }

  // 2. A waiting conversation (lead capture / follow gate / generic wait).
  const waitingRun = await findWaitingRun(account.profileId, senderId, account.id);
  if (waitingRun) {
    await executeRun(waitingRun.id, { incomingText: text, incomingPayload: payload });
    return;
  }

  // Internal payloads without a waiting run are stale button taps — ignore.
  if (payload === INTERNAL_PAYLOADS.followConfirmed || payload === INTERNAL_PAYLOADS.followSkip) return;

  // 3. New DM / story-reply triggered automation.
  const triggerType = event.isStoryReply ? "story_reply" : "dm";
  const automation = await findMatchingAutomation({
    profileId: account.profileId,
    igAccountId: account.id,
    triggerType,
    text,
  });
  if (!automation) return;
  if (await isAutomationInCooldownForUser(automation, senderId)) return;

  const run = await createAutomationRun({
    automation,
    webhookEventId,
    igUserId: senderId,
    igUsername: null,
    triggerText: text,
    vars: {
      trigger_text: text,
      source: triggerType,
    },
  });
  if (!run) return;
  await executeRun(run.id);
}

/** Processes the parsed events inside a stored webhook row. */
export async function processWebhookEventRow(row: WebhookEventRow): Promise<{ handled: number; errors: string[] }> {
  const errors: string[] = [];
  let handled = 0;
  const events = parseInstagramWebhook(row.payloadJson);
  for (const event of events) {
    if (event.kind === "comment") {
      try {
        await handleCommentEvent(event, row.id);
        handled++;
      } catch (error) {
        const message = error instanceof Error ? error.message : "Comment handling failed.";
        errors.push(message);
        await logAction({ igUserId: event.fromId ?? null, actionType: "error", summary: { context: "comment_event", externalEventId: event.externalEventId }, errorMessage: truncate(message, 300) });
      }
    } else if (event.kind === "message") {
      try {
        await handleMessageEvent(event, row.id);
        handled++;
      } catch (error) {
        const message = error instanceof Error ? error.message : "Message handling failed.";
        errors.push(message);
        await logAction({ igUserId: event.senderId ?? null, actionType: "error", summary: { context: "message_event", externalEventId: event.externalEventId }, errorMessage: truncate(message, 300) });
      }
    }
  }
  return { handled, errors };
}

/* -------------------------------------------------------------------------- */
/*  Queue workers                                                             */
/* -------------------------------------------------------------------------- */

export type WebhookProcessSummary = { processed: number; failed: number; handled: number };

export async function processPendingWebhookEvents(limit = 15): Promise<WebhookProcessSummary> {
  const now = new Date();
  // Reclaim rows stuck in "processing" for a long time (e.g. process crashed mid-run).
  const staleCutoff = new Date(now.getTime() - 10 * 60_000);
  await db
    .update(webhookEvents)
    .set({ processStatus: "pending", nextAttemptAt: now })
    .where(and(eq(webhookEvents.processStatus, "processing"), lte(webhookEvents.receivedAt, staleCutoff)));

  const pending = await db
    .select()
    .from(webhookEvents)
    .where(and(eq(webhookEvents.processStatus, "pending"), lte(webhookEvents.nextAttemptAt, now)))
    .orderBy(asc(webhookEvents.receivedAt))
    .limit(limit);

  let processed = 0;
  let failed = 0;
  let handled = 0;

  for (const row of pending) {
    const claimed = await db
      .update(webhookEvents)
      .set({ processStatus: "processing" })
      .where(and(eq(webhookEvents.id, row.id), eq(webhookEvents.processStatus, "pending")))
      .returning({ id: webhookEvents.id });
    if (claimed.length === 0) continue;
    try {
      const result = await processWebhookEventRow(row);
      handled += result.handled;
      await db
        .update(webhookEvents)
        .set({
          processStatus: "done",
          processedAt: new Date(),
          errorMessage: result.errors.length ? truncate(result.errors.join("; "), 500) : null,
        })
        .where(eq(webhookEvents.id, row.id));
      processed++;
    } catch (error) {
      const attempts = row.retryCount + 1;
      const message = truncate(error instanceof Error ? error.message : "Webhook processing failed.", 500);
      const willRetry = attempts < 4;
      await db
        .update(webhookEvents)
        .set({
          processStatus: willRetry ? "pending" : "failed",
          retryCount: attempts,
          errorMessage: message,
          nextAttemptAt: new Date(Date.now() + Math.min(30 * 60_000, 30_000 * 2 ** attempts)),
        })
        .where(eq(webhookEvents.id, row.id));
      failed++;
    }
  }
  return { processed, failed, handled };
}

export type JobProcessSummary = { processed: number; failed: number };

export async function processDueJobs(limit = 20): Promise<JobProcessSummary> {
  const now = new Date();
  const jobs = await db
    .select()
    .from(automationJobs)
    .where(and(eq(automationJobs.status, "pending"), lte(automationJobs.runAt, now)))
    .orderBy(asc(automationJobs.runAt))
    .limit(limit);

  let processed = 0;
  let failed = 0;
  for (const job of jobs) {
    const payload = job.payloadJson ?? {};
    const runId = typeof payload.runId === "string" ? payload.runId : null;
    if (!runId) {
      await db
        .update(automationJobs)
        .set({ status: "failed", lastError: "Job payload missing runId.", updatedAt: new Date() })
        .where(eq(automationJobs.id, job.id));
      failed++;
      continue;
    }
    const startNodeId = typeof payload.nodeId === "string" ? payload.nodeId : undefined;
    const retryAttempt = typeof payload.retryAttempt === "number" ? payload.retryAttempt : 0;
    try {
      const result = await executeRun(runId, { startNodeId, retryAttempt });
      if (result.ok) {
        await db
          .update(automationJobs)
          .set({ status: "done", updatedAt: new Date() })
          .where(eq(automationJobs.id, job.id));
        processed++;
      } else {
        const attempts = job.attempts + 1;
        const message = truncate(result.error ?? "Job failed.", 300);
        if (attempts < 4) {
          await db
            .update(automationJobs)
            .set({
              attempts,
              runAt: new Date(Date.now() + Math.min(30 * 60_000, 30_000 * 2 ** attempts)),
              lastError: message,
              updatedAt: new Date(),
            })
            .where(eq(automationJobs.id, job.id));
        } else {
          await db
            .update(automationJobs)
            .set({ status: "failed", attempts, lastError: message, updatedAt: new Date() })
            .where(eq(automationJobs.id, job.id));
        }
        failed++;
      }
    } catch (error) {
      const attempts = job.attempts + 1;
      const message = truncate(error instanceof Error ? error.message : "Job execution error.", 300);
      await db
        .update(automationJobs)
        .set({
          status: attempts >= 4 ? "failed" : "pending",
          attempts,
          lastError: message,
          runAt: new Date(Date.now() + Math.min(30 * 60_000, 30_000 * 2 ** attempts)),
          updatedAt: new Date(),
        })
        .where(eq(automationJobs.id, job.id));
      failed++;
    }
  }
  return { processed, failed };
}

/** Fails conversations whose 24-hour window closed while waiting for a reply. */
export async function expireStaleWaitingRuns(limit = 50): Promise<number> {
  const nowIso = new Date().toISOString();
  const stale = await db
    .select({ run: automationRuns, automationId: automations.id, automationName: automations.name })
    .from(automationRuns)
    .innerJoin(automations, eq(automationRuns.automationId, automations.id))
    .where(
      and(
        eq(automationRuns.status, "waiting_reply"),
        sql`${automationRuns.expiresAt} is not null`,
        sql`${automationRuns.expiresAt} < ${nowIso}`,
      ),
    )
    .limit(limit);

  let count = 0;
  for (const item of stale) {
    const state = { ...(item.run.stateJson ?? { vars: {}, collected: {}, history: [] }) };
    state.waiting = undefined;
    await db
      .update(automationRuns)
      .set({ status: "failed", stateJson: state, lastActionAt: new Date() })
      .where(eq(automationRuns.id, item.run.id));
    await logAction({
      runId: item.run.id,
      automationId: item.automationId,
      igUserId: item.run.igUserId,
      actionType: "error",
      summary: { context: "window_expired", automation: item.automationName },
      errorMessage: "24-hour messaging window closed before the user replied.",
    });
    count++;
  }
  return count;
}

export type QueueRunSummary = {
  expiredRuns: number;
  webhooks: WebhookProcessSummary;
  jobs: JobProcessSummary;
  ranAt: string;
};

/** One full queue tick — called by /api/cron/process-queue and after() in dev. */
export async function runQueue(): Promise<QueueRunSummary> {
  const expiredRuns = await expireStaleWaitingRuns();
  const webhooks = await processPendingWebhookEvents();
  const jobs = await processDueJobs();
  return { expiredRuns, webhooks, jobs, ranAt: new Date().toISOString() };
}

/** Triggers processing in-process right after a webhook is accepted (best effort). */
export async function processNewestWebhookEvent(eventId: string): Promise<void> {
  const row = (await db.select().from(webhookEvents).where(eq(webhookEvents.id, eventId)).limit(1))[0];
  if (!row) return;
  const claimed = await db
    .update(webhookEvents)
    .set({ processStatus: "processing" })
    .where(and(eq(webhookEvents.id, row.id), eq(webhookEvents.processStatus, "pending")))
    .returning({ id: webhookEvents.id });
  if (claimed.length === 0) return;
  try {
    const result = await processWebhookEventRow(row);
    await db
      .update(webhookEvents)
      .set({
        processStatus: "done",
        processedAt: new Date(),
        errorMessage: result.errors.length ? truncate(result.errors.join("; "), 500) : null,
      })
      .where(eq(webhookEvents.id, row.id));
  } catch (error) {
    const message = truncate(error instanceof Error ? error.message : "Webhook processing failed.", 500);
    await db
      .update(webhookEvents)
      .set({
        processStatus: "pending",
        retryCount: row.retryCount + 1,
        errorMessage: message,
        nextAttemptAt: new Date(Date.now() + 60_000),
      })
      .where(eq(webhookEvents.id, row.id));
  }
}
