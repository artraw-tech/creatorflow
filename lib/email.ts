import { siteConfig } from "@/lib/config";
import { escapeHtml, safeHttpUrl, stripHtml } from "@/lib/safe";
import { formatDateIst } from "@/lib/utils";

export type EmailInput = { to: string; subject: string; text: string; html?: string };

export type EmailResult = { ok: boolean; provider: "resend" | "brevo" | "console"; error?: string };

function parseSender(from: string): { name?: string; email: string } {
  const match = /^\s*(.*?)\s*<([^>]+)>\s*$/.exec(from);
  if (match) return { name: match[1] || undefined, email: match[2]! };
  return { email: from.trim() };
}

/** Sends transactional email through Resend or Brevo free tiers, console in dev. */
export async function sendEmail(input: EmailInput): Promise<EmailResult> {
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const brevoKey = process.env.BREVO_API_KEY?.trim();
  const text = input.text;
  const html = input.html ?? `<div style="font-family:system-ui,sans-serif;line-height:1.6;color:#111">${text
    .split("\n")
    .map((line) => `<p style="margin:0 0 12px">${escapeHtml(line)}</p>`)
    .join("")}</div>`;

  if (resendKey) {
    try {
      const res = await fetchWithTimeout("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: siteConfig.emailFrom,
          to: [input.to],
          subject: input.subject,
          text,
          html,
        }),
      }, 10_000);
      if (!res.ok) {
        const body = await res.text().catch(() => "");
        console.error(`[email] Resend error ${res.status}: ${body.slice(0, 300)}`);
        return { ok: false, provider: "resend", error: `Email provider returned ${res.status}` };
      }
      return { ok: true, provider: "resend" };
    } catch (error) {
      console.error("[email] Resend request failed:", error instanceof Error ? error.message : error);
      return { ok: false, provider: "resend", error: "Email provider unreachable" };
    }
  }

  if (brevoKey) {
    try {
      const sender = parseSender(siteConfig.emailFrom);
      const res = await fetchWithTimeout("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
          "api-key": brevoKey,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          sender: { email: sender.email, name: sender.name ?? siteConfig.brandName },
          to: [{ email: input.to }],
          subject: input.subject,
          textContent: text,
          htmlContent: html,
        }),
      }, 10_000);
      if (!res.ok) {
        const body = await res.text().catch(() => "");
        console.error(`[email] Brevo error ${res.status}: ${body.slice(0, 300)}`);
        return { ok: false, provider: "brevo", error: `Email provider returned ${res.status}` };
      }
      return { ok: true, provider: "brevo" };
    } catch (error) {
      console.error("[email] Brevo request failed:", error instanceof Error ? error.message : error);
      return { ok: false, provider: "brevo", error: "Email provider unreachable" };
    }
  }

  console.info(`[email:console] to=${input.to} subject="${input.subject}"\n${text}`);
  return { ok: true, provider: "console" };
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal, cache: "no-store" });
  } finally {
    clearTimeout(timer);
  }
}

/* -------------------------------------------------------------------------- */
/*  Branded email templates                                                   */
/* -------------------------------------------------------------------------- */

function wrapHtml(title: string, bodyHtml: string): string {
  return `<!doctype html><html><body style="margin:0;padding:24px;background:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#18181b">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e4e4e7">
    <div style="padding:22px 26px;background:#18181b;color:#ffffff;font-size:16px;font-weight:700;letter-spacing:-0.01em">${escapeHtml(siteConfig.brandName)}</div>
    <div style="padding:26px">
      <h1 style="margin:0 0 14px;font-size:20px;line-height:1.3">${escapeHtml(title)}</h1>
      ${bodyHtml}
    </div>
    <div style="padding:16px 26px;border-top:1px solid #e4e4e7;font-size:12px;color:#71717a">
      You are receiving this email because you requested a download or booked a session with ${escapeHtml(siteConfig.brandName)}.
      <br/><a href="${escapeHtml(siteConfig.url)}/data-deletion" style="color:#71717a">Data deletion request</a> ·
      <a href="${escapeHtml(siteConfig.url)}/privacy" style="color:#71717a">Privacy</a>
    </div>
  </div></body></html>`;
}

function button(url: string, label: string): string {
  const href = safeHttpUrl(url, false) ?? siteConfig.url;
  return `<a href="${escapeHtml(href)}" style="display:inline-block;margin:16px 0;padding:12px 22px;background:#18181b;color:#ffffff;text-decoration:none;border-radius:10px;font-weight:600;font-size:14px">${escapeHtml(label)}</a>`;
}

export async function sendDownloadEmail(input: {
  to: string;
  name?: string | null;
  productTitle: string;
  downloadUrl: string;
  isFree: boolean;
}): Promise<EmailResult> {
  const greeting = input.name ? `Hi ${input.name},` : "Hi there,";
  const title = input.isFree ? `Your free copy: ${input.productTitle}` : `Your order is ready: ${input.productTitle}`;
  const text = `${greeting}\n\nYour download for "${input.productTitle}" is ready.\n\n${input.downloadUrl}\n\nThis link is time-limited and has a download cap. If it expires, reply to this email or contact us via WhatsApp.\n\n— ${siteConfig.brandName}`;
  const html = wrapHtml(
    title,
    `<p style="margin:0 0 12px;font-size:15px">${escapeHtml(greeting)}</p>
     <p style="margin:0 0 12px;font-size:15px">Your download for <strong>${escapeHtml(input.productTitle)}</strong> is ready.</p>
     ${button(input.downloadUrl, "Download now")}
     <p style="margin:0 0 12px;font-size:14px;color:#52525b">This link is time-limited and has a download cap. If the button doesn't work, copy this URL:</p>
     <p style="margin:0 0 12px;font-size:12px;word-break:break-all;color:#3f3f46">${escapeHtml(input.downloadUrl)}</p>`,
  );
  return sendEmail({ to: input.to, subject: title, text, html });
}

export async function sendOrderAwaitingVerificationEmail(input: {
  to: string;
  name: string;
  productTitle: string;
  orderCode: string;
  amountInr: number;
  utr: string;
  statusUrl: string;
}): Promise<EmailResult> {
  const text = `Hi ${input.name},\n\nWe received your UPI payment reference for "${input.productTitle}" (Order ${input.orderCode}) — ₹${input.amountInr}.\n\nUTR: ${input.utr}\n\nOur team verifies UPI references manually, usually within a few hours. As soon as it is approved, your download link will be emailed to you automatically.\n\nCheck status: ${input.statusUrl}\n\n— ${siteConfig.brandName}`;
  const html = wrapHtml(
    "We're verifying your UPI payment",
    `<p style="margin:0 0 12px;font-size:15px">Hi ${escapeHtml(input.name)},</p>
     <p style="margin:0 0 12px;font-size:15px">We received your UPI reference for <strong>${escapeHtml(input.productTitle)}</strong> (Order <code>${escapeHtml(input.orderCode)}</code>).</p>
     <p style="margin:0 0 12px;font-size:14px;background:#fafafa;border:1px solid #e4e4e7;border-radius:10px;padding:12px">Amount: <strong>₹${input.amountInr.toLocaleString("en-IN")}</strong><br/>UTR: <strong>${escapeHtml(input.utr)}</strong></p>
     <p style="margin:0 0 8px;font-size:14px;color:#52525b">UPI references are verified manually, usually within a few hours. Your download link arrives automatically once approved.</p>
     ${button(input.statusUrl, "Check order status")}`,
  );
  return sendEmail({
    to: input.to,
    subject: `Payment under verification — Order ${input.orderCode}`,
    text,
    html,
  });
}

export async function sendOrderRejectedEmail(input: {
  to: string;
  name: string;
  productTitle: string;
  orderCode: string;
  reason?: string;
}): Promise<EmailResult> {
  const text = `Hi ${input.name},\n\nWe could not verify the UPI reference for Order ${input.orderCode} ("${input.productTitle}")${input.reason ? `: ${input.reason}` : "."}\n\nIf you completed the payment, reply with a screenshot of the successful UPI transaction and we'll fix it right away.\n\n— ${siteConfig.brandName}`;
  return sendEmail({
    to: input.to,
    subject: `We couldn't verify your payment — Order ${input.orderCode}`,
    text,
    html: wrapHtml(
      "We couldn't verify that UPI reference",
      `<p style="margin:0 0 12px;font-size:15px">Hi ${escapeHtml(input.name)},</p>
       <p style="margin:0 0 12px;font-size:15px">We could not match the UTR submitted for order <strong>${escapeHtml(input.orderCode)}</strong> (${escapeHtml(input.productTitle)}).</p>
       ${input.reason ? `<p style="margin:0 0 12px;font-size:14px;color:#52525b">Reason: ${escapeHtml(input.reason)}</p>` : ""}
       <p style="margin:0 0 12px;font-size:14px;color:#52525b">If money left your account, reply with a UPI payment screenshot and we will resolve it manually.</p>`,
    ),
  });
}

export async function sendBookingConfirmationEmail(input: {
  to: string;
  name: string;
  topic: string;
  startUtc: Date;
  timezone: string;
  meetingUrl: string;
  bookingId: string;
  isCancellation?: boolean;
  isReschedule?: boolean;
}): Promise<EmailResult> {
  const when = `${formatDateIst(input.startUtc, { weekday: "short", hour: "2-digit", minute: "2-digit", hour12: true, timeZone: input.timezone })} (${input.timezone})`;
  const title = input.isCancellation
    ? "Your session has been cancelled"
    : input.isReschedule
      ? "Your session has been rescheduled"
      : "Your session is confirmed";
  const text = input.isCancellation
    ? `Hi ${input.name},\n\nYour session "${input.topic}" scheduled for ${when} has been cancelled. If this was unexpected, reply to this email.\n\n— ${siteConfig.brandName}`
    : `Hi ${input.name},\n\nYour 1:1 session is confirmed.\n\nTopic: ${input.topic}\nWhen: ${when}\nJoin: ${input.meetingUrl}\nReference: ${input.bookingId}\n\nPlease join 2 minutes early. To cancel or reschedule, reply to this email.\n\n— ${siteConfig.brandName}`;
  const html = wrapHtml(
    title,
    `<p style="margin:0 0 12px;font-size:15px">Hi ${escapeHtml(input.name)},</p>
     <p style="margin:0 0 12px;font-size:15px">${input.isCancellation ? `Your session <strong>${escapeHtml(input.topic)}</strong> on ${escapeHtml(when)} has been cancelled.` : `Your session is confirmed for <strong>${escapeHtml(when)}</strong>.`}</p>
     ${input.isCancellation ? "" : `<p style="margin:0 0 12px;font-size:14px">Topic: ${escapeHtml(input.topic)}<br/>Reference: <code>${escapeHtml(input.bookingId)}</code></p>${button(input.meetingUrl, "Join meeting")}`}`,
  );
  return sendEmail({ to: input.to, subject: `${title} — ${input.topic}`, text, html });
}

/* -------------------------------------------------------------------------- */
/*  Admin notifications (Telegram free bot, or console)                       */
/* -------------------------------------------------------------------------- */

export async function notifyAdmin(subject: string, details: string): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim();
  const text = `🔔 ${siteConfig.brandName}\n${subject}\n\n${details}`.slice(0, 3900);
  if (token && chatId) {
    try {
      await fetchWithTimeout(
        `https://api.telegram.org/bot${token}/sendMessage`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }),
        },
        6000,
      );
      return;
    } catch (error) {
      console.error("[notify] Telegram failed:", error instanceof Error ? error.message : error);
    }
  }
  const adminEmail = process.env.ADMIN_EMAIL?.trim();
  if (adminEmail && (process.env.RESEND_API_KEY || process.env.BREVO_API_KEY)) {
    await sendEmail({ to: adminEmail, subject: `[${siteConfig.brandName}] ${subject}`, text: stripHtml(text) });
    return;
  }
  console.info(`[notify:console] ${subject} — ${details.slice(0, 300)}`);
}
