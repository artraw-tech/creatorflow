import type { Metadata } from "next";
import type { BioBlockData, BioPageProfileData, BioProductData } from "@/components/bio/BioPage";
import { listBioBlocks } from "@/lib/data/profile";
import { listPublishedProducts } from "@/lib/data/products";
import type { ProfileRow } from "@/lib/db/schema";
import { siteConfig } from "@/lib/config";

export type BioViewData = {
  profile: BioPageProfileData;
  blocks: BioBlockData[];
  products: Record<string, BioProductData>;
};

/** Loads everything the public BioPage renderer needs for one profile. */
export async function loadBioView(profile: ProfileRow, options?: { includeInactive?: boolean }): Promise<BioViewData> {
  const [blocks, products] = await Promise.all([
    listBioBlocks(profile.id, { activeOnly: !options?.includeInactive }),
    listPublishedProducts(profile.id),
  ]);
  const productMap: Record<string, BioProductData> = {};
  for (const p of products) {
    productMap[p.slug] = {
      slug: p.slug,
      title: p.title,
      shortDesc: p.shortDesc,
      priceInr: p.priceInr,
      comparePriceInr: p.comparePriceInr,
      isFree: p.isFree || p.priceInr === 0,
      coverImageUrl: p.coverImageUrl,
    };
  }
  return {
    profile: {
      username: profile.username,
      displayName: profile.displayName,
      bio: profile.bio,
      avatarUrl: profile.avatarUrl,
      verifiedBadge: profile.verifiedBadge,
      themePreset: profile.themePreset,
      customThemeJson: profile.customThemeJson ?? null,
      socialLinksJson: profile.socialLinksJson ?? [],
    },
    blocks: blocks.map((b) => ({
      id: b.id,
      type: b.type,
      title: b.title,
      subtitle: b.subtitle,
      url: b.url,
      thumbnailUrl: b.thumbnailUrl,
      badgeText: b.badgeText,
      configJson: b.config ?? {},
    })),
    products: productMap,
  };
}

export function bioMetadata(profile: ProfileRow): Metadata {
  const title = profile.seoTitle?.trim() || `${profile.displayName} (@${profile.username})`;
  const description = profile.seoDescription?.trim() || profile.bio?.trim() || siteConfig.tagline;
  const url = `${siteConfig.url}${profile.username === process.env.DEFAULT_PROFILE_USERNAME ? "/" : `/u/${profile.username}`}`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: "profile",
      title,
      description,
      url,
      siteName: siteConfig.brandName,
    },
    twitter: { card: "summary_large_image", title, description },
  };
}
