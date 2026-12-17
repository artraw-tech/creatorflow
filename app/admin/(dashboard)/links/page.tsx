import type { Metadata } from "next";
import QRCode from "qrcode";
import { LinksManager, type AdminLink } from "@/components/admin/LinksManager";
import { getAdminProfile } from "@/lib/data/profile";
import { buildTrackedTarget, listShortLinks } from "@/lib/data/links";
import { siteConfig } from "@/lib/config";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Short links & QR" };

async function makeQrDataUrl(text: string): Promise<string> {
  try {
    return await QRCode.toDataURL(text, {
      errorCorrectionLevel: "M",
      margin: 2,
      width: 512,
      color: { dark: "#0b0b0d", light: "#ffffff" },
    });
  } catch (error) {
    console.error("[links] QR generation failed:", error instanceof Error ? error.message : error);
    return "";
  }
}

export default async function AdminLinksPage() {
  const profile = await getAdminProfile();
  if (!profile) return null;

  const rows = await listShortLinks(profile.id);
  const links: AdminLink[] = await Promise.all(
    rows.map(async (row) => {
      const shortUrl = `${siteConfig.url}/go/${row.slug}`;
      return {
        id: row.id,
        slug: row.slug,
        targetUrl: row.targetUrl,
        title: row.title,
        utmSource: row.utmSource,
        utmMedium: row.utmMedium,
        utmCampaign: row.utmCampaign,
        clickCount: row.clickCount,
        isActive: row.isActive,
        createdAt: row.createdAt.toISOString(),
        shortUrl,
        trackedUrl: buildTrackedTarget(row),
        qrDataUrl: await makeQrDataUrl(shortUrl),
      };
    }),
  );

  return <LinksManager links={links} />;
}
