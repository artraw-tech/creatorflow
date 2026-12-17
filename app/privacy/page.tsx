import type { Metadata } from "next";
import { LegalShell } from "@/components/legal/LegalShell";
import { siteConfig } from "@/lib/config";
import { buildPageMetadata } from "@/lib/metadata";

export const metadata: Metadata = buildPageMetadata({
  title: "Privacy Policy",
  description: `How ${siteConfig.brandName} collects, uses, stores and deletes your data, including data processed through the official Instagram Messaging APIs.`,
  path: "/privacy",
});

export default function PrivacyPage() {
  const brand = siteConfig.brandName;
  const contact = siteConfig.adminEmail;
  return (
    <LegalShell
      title="Privacy Policy"
      intro={`This policy explains what ${brand} ("we", "us") collects through this self-hosted CreatorFlow site, why we collect it, how it is stored, and the choices you have.`}
    >
      <h2>1. Who we are</h2>
      <p>
        This website and the store, booking and messaging tools on it are operated by <strong>{brand}</strong>. For
        privacy questions or requests, contact{" "}
        <a href={`mailto:${contact}`}>{contact}</a>.
      </p>

      <h2>2. Information we collect</h2>
      <ul>
        <li>
          <strong>Information you give us:</strong> name, email address, WhatsApp number, message or inquiry details
          when you submit a lead form, check out in the store, book a session or message us on Instagram.
        </li>
        <li>
          <strong>Order and payment details:</strong> product ordered, order code, amount, and the UPI reference (UTR)
          you submit. Payments happen in your own UPI app or payment gateway — we never receive your UPI PIN, card
          number or bank credentials.
        </li>
        <li>
          <strong>Instagram messaging data:</strong> when you comment on, reply to a story or send a direct message to
          our connected Instagram professional account, we receive your Instagram-scoped user ID (IGSID), username
          (when provided by Meta) and the content of the message/comment through Meta&apos;s official Graph API and
          webhooks. We use it only to run the automation you triggered (for example, replying publicly, sending you a
          DM with a link, collecting a lead you choose to share, or answering with AI) and to show logs to the account
          owner.
        </li>
        <li>
          <strong>Usage analytics:</strong> page views, clicks on links/blocks, device category, referral URL, UTM
          parameters and country derived from your request. We use this in aggregate to improve the page and content.
        </li>
        <li>
          <strong>Technical data:</strong> IP address (used transiently for rate limiting and abuse prevention),
          Cloudflare Turnstile verification tokens where enabled, and server logs.
        </li>
      </ul>

      <h2>3. How we use information</h2>
      <ul>
        <li>To deliver free downloads, digital products and services you request, and to verify manual UPI payments.</li>
        <li>To confirm, remind you about and manage booked sessions.</li>
        <li>To operate Instagram automations (comment-to-DM, story replies, keyword replies) strictly through official Meta APIs.</li>
        <li>To send transactional emails (download links, order updates, booking confirmations) and, if configured, to trigger owner-side automation workflows (e.g. a self-hosted n8n instance).</li>
        <li>To understand aggregate traffic and improve our offers, and to prevent abuse, fraud and duplicate requests.</li>
      </ul>

      <h2>4. Legal bases</h2>
      <p>
        Depending on where you live, we process data to perform a contract with you (delivering a order or booking),
        based on your consent (submitting a form, messaging us), for our legitimate interests (operating and securing
        the service, aggregate analytics) and to comply with legal obligations. You can withdraw consent at any time by
        contacting us.
      </p>

      <h2>5. Sharing and processors</h2>
      <p>We do not sell your personal data. Data is shared only with service providers needed to run this site:</p>
      <ul>
        <li>
          <strong>Meta Platforms (Instagram):</strong> messaging features use the official Instagram Graph API and
          webhooks. Your use of Instagram is also governed by Meta&apos;s own privacy policy.
        </li>
        <li>
          <strong>Hosting and database:</strong> the site and database are hosted on infrastructure chosen by the
          operator (for example a Supabase free-tier PostgreSQL database and a static/app host such as Vercel or
          Cloudflare).
        </li>
        <li>
          <strong>Cloudflare R2 / S3-compatible storage:</strong> for paid or large files delivered through short-lived
          signed URLs.
        </li>
        <li>
          <strong>Email providers (Resend or Brevo, if configured):</strong> to deliver transactional emails such as
          download links and booking confirmations.
        </li>
        <li>
          <strong>Optional AI providers (if enabled by the operator):</strong> messages handled by an AI-reply step may
          be sent to the configured provider (e.g. Google Gemini, Groq, OpenRouter, NVIDIA) solely to generate a reply.
        </li>
        <li>
          <strong>Optional payment gateways (Razorpay / Cashfree, if enabled):</strong> hosted checkout data is
          processed by that provider under its own terms.
        </li>
        <li>
          <strong>Optional owner automation (n8n):</strong> if the operator configures an outbound webhook, event data
          (such as new leads or bookings) is sent to the operator&apos;s own instance.
        </li>
      </ul>

      <h2>6. Storage, security and retention</h2>
      <p>
        Data is stored in a PostgreSQL database. Instagram access tokens and optional AI provider keys are encrypted
        at rest with AES-256-GCM. Passwords for the admin area are hashed with scrypt. Downloaded files are served
        through expiring, download-limited signed links. We keep leads and order records for as long as needed to
        provide the service and meet tax/accounting needs, then delete or anonymise them. Instagram webhook events and
        automation logs are retained for a limited period for debugging and abuse prevention.
      </p>

      <h2>7. Your rights</h2>
      <p>
        You can ask to access, correct, export or delete your personal data, or object to processing. Use the{" "}
        <a href="/data-deletion">Data Deletion page</a> or email <a href={`mailto:${contact}`}>{contact}</a>. We respond
        within a reasonable period and may need to verify your identity (for example by matching your email or
        Instagram user ID).
      </p>

      <h2>8. Instagram data deletion</h2>
      <p>
        If you interacted with our Instagram account, you can request deletion of the data we received from Meta. Visit
        our <a href="/data-deletion">Data Deletion instructions</a> page, or use Instagram&apos;s own &ldquo;Apps and
        websites&rdquo; settings to remove this app. Meta also sends data-deletion callbacks to us when you remove the
        app; we record those requests with a confirmation code and process them.
      </p>

      <h2>9. Cookies and local storage</h2>
      <p>
        We use a single HTTP-only session cookie for the site administrator login. Visitor-side analytics uses
        in-browser storage only to attribute page views within a session and does not set advertising cookies. If
        Cloudflare Turnstile is enabled, Cloudflare sets its own challenge-related data to block bots.
      </p>

      <h2>10. Children</h2>
      <p>
        This service is not directed at children under 13 (or the minimum age of digital consent in your country). We
        do not knowingly collect data from children.
      </p>

      <h2>11. Changes to this policy</h2>
      <p>
        We may update this policy to reflect changes in the service or the law. The &ldquo;last updated&rdquo; date at
        the top shows when it changed. Material changes will be highlighted on this page.
      </p>

      <h2>12. Contact</h2>
      <p>
        Questions or requests: <a href={`mailto:${contact}`}>{contact}</a>.
      </p>
    </LegalShell>
  );
}
