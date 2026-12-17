import type { Metadata } from "next";
import { LegalShell } from "@/components/legal/LegalShell";
import { siteConfig } from "@/lib/config";
import { buildPageMetadata } from "@/lib/metadata";

export const metadata: Metadata = buildPageMetadata({
  title: "Terms of Service",
  description: `Terms for buying digital products, booking sessions and using the free resources and messaging automations offered by ${siteConfig.brandName}.`,
  path: "/terms",
});

export default function TermsPage() {
  const brand = siteConfig.brandName;
  const contact = siteConfig.adminEmail;
  return (
    <LegalShell
      title="Terms of Service"
      intro={`By using this website, buying a product, booking a session or messaging our Instagram account, you agree to these terms.`}
    >
      <h2>1. About these terms</h2>
      <p>
        This website is operated by <strong>{brand}</strong>. These terms form an agreement between you and {brand}. If
        you do not agree, please do not use the site or place an order.
      </p>

      <h2>2. Digital products and lead magnets</h2>
      <ul>
        <li>Products are described on their store page. Please read the description before buying.</li>
        <li>
          Free resources are delivered through a signed download page and email. Paid products unlock the same way once
          a manual UPI payment is verified, or after a payment gateway confirms payment.
        </li>
        <li>
          Download links are personal, time-limited and download-count limited. Do not share, resell or redistribute
          links or files. We may revoke links that are abused.
        </li>
        <li>
          You receive a personal, non-transferable licence to use the material for your own creator work unless the
          product page says otherwise. You may not resell or repackage the files.
        </li>
      </ul>

      <h2>3. Payments and UPI verification</h2>
      <ul>
        <li>
          For UPI orders, the amount shown at checkout must be paid to the displayed UPI ID; then you submit the
          12-digit UTR / UPI reference number for us to verify.
        </li>
        <li>
          Verifying a UTR requires the payment to have actually been received. Submitting a false, reused or
          mismatched UTR may result in order rejection. We never ask for your UPI PIN or one-time password.
        </li>
        <li>
          Orders are typically verified quickly during working hours. Once verified, your download page and email link
          are unlocked automatically.
        </li>
        <li>
          Prices are shown in Indian Rupees (INR) and may change at any time before you place an order. Any gateway
          charges are shown by the gateway; our direct UPI option has no platform fee.
        </li>
      </ul>

      <h2>4. Digital product refunds</h2>
      <p>
        Because digital products are delivered instantly and cannot be returned once a link is opened, all sales are
        final. If you were charged twice, cannot access your download, or received a file that is materially different
        from its description, contact <a href={`mailto:${contact}`}>{contact}</a> with your order code and we will make
        it right (including a full refund where appropriate). Nothing in these terms limits rights you have under
        applicable consumer law.
      </p>

      <h2>5. Sessions and bookings</h2>
      <ul>
        <li>Sessions are confirmed when you complete the booking form and receive a confirmation with a meeting link.</li>
        <li>Please join on time. If you cannot attend, reply to the confirmation email as early as possible to cancel or reschedule.</li>
        <li>Session fees, where applicable, are agreed separately and are shown on the product or discussed before the call.</li>
        <li>
          Recordings: unless agreed otherwise, neither party may record or publish a session. During sessions you receive
          advice and opinions, not guarantees of any business or income result.
        </li>
      </ul>

      <h2>6. Instagram messaging automations</h2>
      <ul>
        <li>
          When you comment, reply to a story or DM our Instagram account, an automation may reply publicly and send you
          a direct message (for example a link you asked for) using Meta&apos;s official Instagram Platform APIs.
        </li>
        <li>
          Automations may include keyword filters, follow-gates where you confirm you follow the account, lead capture
          (your email or phone shared voluntarily), delays, quick-reply buttons, optional AI-generated replies and
          outbound notifications to the operator&apos;s own tools.
        </li>
        <li>
          We respect Meta&apos;s 24-hour messaging window and platform rules. Do not use the automations to send spam,
          abuse, misleading content or anything unlawful.
        </li>
        <li>
          You can stop automated messages at any time by messaging us or using Instagram&apos;s option to remove the
          connected experience. AI replies are generated automatically and may occasionally be inaccurate; they are not
          professional advice.
        </li>
      </ul>

      <h2>7. No income or result guarantees</h2>
      <p>
        Guides, templates, prompt packs, courses, sessions and automations are provided for educational and
        productivity purposes. Any examples or case studies do not guarantee that you will achieve similar views,
        followers, sales or income. Your results depend on your own effort, market and choices.
      </p>

      <h2>8. Acceptable use</h2>
      <p>You agree not to:</p>
      <ul>
        <li>use this site or any automation in a way that breaks applicable law or Meta&apos;s terms;</li>
        <li>attempt to access the admin area, other buyers&apos; orders, or files you have not paid for;</li>
        <li>probe, scan, overload or disrupt the service, or bypass rate limits and Turnstile checks;</li>
        <li>submit false payment references or impersonate another person;</li>
        <li>copy, scrape, resell or redistribute our content or downloads without permission.</li>
      </ul>

      <h2>9. Intellectual property</h2>
      <p>
        All content on this site, including text, files, graphics, templates and automations, belongs to {brand} or its
        licensors and is protected by applicable intellectual property laws. You may not reproduce or exploit it
        except as expressly permitted on a product page. &ldquo;Instagram&rdquo;, &ldquo;WhatsApp&rdquo; and other marks
        belong to their respective owners; we are not affiliated with or endorsed by Meta Platforms except where we use
        its official developer platform.
      </p>

      <h2>10. Third-party services and links</h2>
      <p>
        The site links to third-party resources, payment gateways, AI providers and video platforms. We do not control
        and are not responsible for their content or policies. Your use of a third-party service is governed by its own
        terms.
      </p>

      <h2>11. Disclaimers and limitation of liability</h2>
      <p>
        To the extent permitted by law, the site and all products and services are provided &ldquo;as is&rdquo; and
        &ldquo;as available&rdquo; without warranties of any kind, express or implied, including fitness for a
        particular purpose. {brand} is not liable for indirect, incidental, special or consequential damages, or for
        any loss of data, revenue or profits arising from your use of the site. Where liability cannot be excluded, our
        total liability for any claim relating to an order or booking is limited to the amount you paid for that
        order or booking.
      </p>

      <h2>12. Indemnity</h2>
      <p>
        You agree to indemnify and hold {brand} harmless from claims, damages and costs arising out of your misuse of
        the site, breach of these terms, or violation of another person&apos;s rights.
      </p>

      <h2>13. Termination</h2>
      <p>
        We may suspend or end access to the site, downloads or automations for conduct that violates these terms,
        without affecting rights that have already accrued.
      </p>

      <h2>14. Changes to these terms</h2>
      <p>
        We may update these terms from time to time. The updated version is effective when posted on this page; your
        continued use of the site or purchase after changes means you accept the updated terms.
      </p>

      <h2>15. Governing law and contact</h2>
      <p>
        These terms are governed by the laws of India, and courts in India have exclusive jurisdiction over disputes,
        without limiting mandatory consumer protections in your country of residence. Questions? Email{" "}
        <a href={`mailto:${contact}`}>{contact}</a>.
      </p>
    </LegalShell>
  );
}
