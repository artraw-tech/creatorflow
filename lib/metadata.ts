import type { Metadata } from "next";
import { siteConfig } from "@/lib/config";

export type PageMetaInput = {
  title: string;
  description?: string;
  path?: string;
  image?: string | null;
  noIndex?: boolean;
  type?: "website" | "article" | "profile";
};

/** Consistent metadata builder for public pages. */
export function buildPageMetadata(input: PageMetaInput): Metadata {
  const url = `${siteConfig.url}${input.path ?? ""}`;
  const description = input.description || siteConfig.tagline;
  const images = input.image ? [{ url: input.image, alt: input.title }] : undefined;
  return {
    title: input.title,
    description,
    alternates: { canonical: url },
    robots: input.noIndex ? { index: false, follow: false } : { index: true, follow: true },
    openGraph: {
      type: input.type ?? "website",
      title: input.title,
      description,
      url,
      siteName: siteConfig.brandName,
      ...(images ? { images } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title: input.title,
      description,
      ...(input.image ? { images: [input.image] } : {}),
    },
  };
}

/** Safe absolute URL to a given site path. */
export function absoluteSiteUrl(path = "/"): string {
  return `${siteConfig.url.replace(/\/$/, "")}${path.startsWith("/") ? path : `/${path}`}`;
}
