import { createHash } from "node:crypto";

/**
 * Normalizes Meta Instagram webhook payloads into flat, typed events.
 * Supports:
 *  - object: "instagram" (Instagram Login webhooks) — entry[].changes[].field = comments | messages
 *  - object: "page" (Facebook Login / Messenger-style) — entry[].changes for Instagram-linked page
 *
 * Only official webhook fields are read. Unsupported fields return [].
 */

export type ParsedIgEvent = {
  kind: "comment" | "message" | "unsupported";
  externalEventId: string;
  igAccountId: string;
  field: string;
  // comment
  commentId?: string;
  mediaId?: string | null;
  parentId?: string | null;
  text?: string;
  fromId?: string | null;
  fromUsername?: string | null;
  // message
  senderId?: string;
  recipientId?: string;
  messageId?: string | null;
  isEcho?: boolean;
  quickReplyPayload?: string | null;
  isStoryReply?: boolean;
  timestamp?: number;
  raw: Record<string, unknown>;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function asString(value: unknown): string | null {
  return typeof value === "string" ? value : typeof value === "number" ? String(value) : null;
}

function hashValue(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value ?? null)).digest("hex").slice(0, 24);
}

function parseCommentChange(
  entryId: string,
  value: Record<string, unknown>,
  field: string,
): ParsedIgEvent {
  const from = asRecord(value.from);
  const media = asRecord(value.media);
  const commentId = asString(value.id);
  const externalEventId = commentId ? `igc:${commentId}` : `igc:${entryId}:${hashValue(value)}`;
  return {
    kind: "comment",
    externalEventId,
    igAccountId: entryId,
    field,
    commentId: commentId ?? undefined,
    mediaId: asString(media?.id),
    parentId: asString(value.parent_id),
    text: asString(value.text) ?? "",
    fromId: asString(from?.id),
    fromUsername: asString(from?.username),
    raw: value,
  };
}

function parseMessageChange(entryId: string, value: Record<string, unknown>, field: string): ParsedIgEvent {
  const sender = asRecord(value.sender);
  const recipient = asRecord(value.recipient);
  const message = asRecord(value.message) ?? {};
  const quickReply = asRecord(message.quick_reply);
  const replyTo = asRecord(message.reply_to);
  const story = asRecord(replyTo?.story);
  const mid = asString(message.mid);
  const externalEventId = mid ? `igm:${mid}` : `igm:${entryId}:${asString(value.timestamp) ?? ""}:${hashValue(value)}`;
  const timestampRaw = value.timestamp;
  const timestamp = typeof timestampRaw === "number" ? timestampRaw : Number(timestampRaw) || Date.now();
  return {
    kind: "message",
    externalEventId,
    igAccountId: entryId,
    field,
    senderId: asString(sender?.id) ?? undefined,
    recipientId: asString(recipient?.id) ?? undefined,
    messageId: mid,
    isEcho: message.is_echo === true,
    quickReplyPayload: asString(quickReply?.payload),
    isStoryReply: Boolean(story || replyTo?.story),
    text: asString(message.text) ?? "",
    timestamp,
    raw: value,
  };
}

export function parseInstagramWebhook(payload: unknown): ParsedIgEvent[] {
  const root = asRecord(payload);
  if (!root) return [];
  const object = asString(root.object) ?? "";
  const entries = Array.isArray(root.entry) ? root.entry : [];
  const events: ParsedIgEvent[] = [];

  for (const entryRaw of entries) {
    const entry = asRecord(entryRaw);
    if (!entry) continue;
    const entryId = asString(entry.id) ?? "";
    const changes = Array.isArray(entry.changes) ? entry.changes : [];

    // Instagram Login webhooks use changes[]; some payloads also include messaging[].
    for (const changeRaw of changes) {
      const change = asRecord(changeRaw);
      if (!change) continue;
      const field = asString(change.field) ?? "";
      const value = asRecord(change.value);
      if (!value) continue;

      if (field === "comments") {
        if (!entryId) continue;
        events.push(parseCommentChange(entryId, value, field));
        continue;
      }
      if (field === "messages" || field === "message_reactions" || field === "message_edits") {
        if (!entryId) continue;
        if (field !== "messages") continue; // reactions/edits are not actionable
        events.push(parseMessageChange(entryId, value, field));
        continue;
      }
      // Other fields (mentions, live_comments, story_insights…) are ignored.
    }

    // Messenger-platform style webhook entries (object "page" / "instagram").
    const messaging = Array.isArray(entry.messaging) ? entry.messaging : [];
    for (const msgRaw of messaging) {
      const value = asRecord(msgRaw);
      if (!value) continue;
      if (asRecord(value.message)) {
        events.push(parseMessageChange(entryId, value, "messages"));
      }
    }
    void object;
  }

  // Deduplicate within one delivery by externalEventId.
  const seen = new Set<string>();
  return events.filter((event) => {
    if (seen.has(event.externalEventId)) return false;
    seen.add(event.externalEventId);
    return true;
  });
}
