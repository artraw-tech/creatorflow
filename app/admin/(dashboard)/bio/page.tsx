import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { BioBuilder, type BioBuilderBlock, type BioBuilderProfile } from "@/components/admin/BioBuilder";
import { getAdminProfile, listBioBlocks } from "@/lib/data/profile";
import { listAllProducts } from "@/lib/data/products";
import type { CustomTheme, ThemePresetId } from "@/lib/theme";
import type { SocialLink } from "@/lib/domain";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Bio page" };

function toLocalInput(date: Date | null): string {
  if (!date) return "";
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default async function AdminBioPage() {
  const profile = await getAdminProfile();
  if (!profile) redirect("/admin/login");

  const [rows, products] = await Promise.all([listBioBlocks(profile.id), listAllProducts(profile.id)]);

  const initialProfile: BioBuilderProfile = {
    username: profile.username,
    displayName: profile.displayName,
    bio: profile.bio,
    avatarUrl: profile.avatarUrl ?? "",
    verifiedBadge: profile.verifiedBadge,
    themePreset: profile.themePreset as ThemePresetId,
    customTheme: (profile.customThemeJson ?? {}) as CustomTheme,
    socialLinks: Array.isArray(profile.socialLinksJson) ? profile.socialLinksJson : [],
    seoTitle: profile.seoTitle ?? "",
    seoDescription: profile.seoDescription ?? "",
  };

  const initialBlocks: BioBuilderBlock[] = rows.map((row) => ({
    uid: row.id,
    id: row.id,
    type: row.type,
    title: row.title ?? "",
    subtitle: row.subtitle ?? "",
    url: row.url ?? "",
    thumbnailUrl: row.thumbnailUrl ?? "",
    badgeText: row.badgeText ?? "",
    configJson: JSON.parse(JSON.stringify(row.config)) as Record<string, unknown>,
    scheduleStart: toLocalInput(row.scheduleStart),
    scheduleEnd: toLocalInput(row.scheduleEnd),
    isActive: row.isActive,
  }));

  const productOptions = products.map((p) => ({
    slug: p.slug,
    title: p.title,
    shortDesc: p.shortDesc,
    priceInr: p.priceInr,
    comparePriceInr: p.comparePriceInr,
    isFree: p.isFree,
    coverImageUrl: p.coverImageUrl,
  }));

  return <BioBuilder initialProfile={initialProfile} initialBlocks={initialBlocks} products={productOptions} />;
}
