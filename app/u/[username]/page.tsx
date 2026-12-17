import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BioPage } from "@/components/bio/BioPage";
import { getProfileByUsername } from "@/lib/data/profile";
import { bioMetadata, loadBioView } from "@/lib/data/bio-view";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ username: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { username } = await params;
  const profile = await getProfileByUsername(decodeURIComponent(username));
  if (!profile) return { title: "Profile not found", robots: { index: false, follow: false } };
  return bioMetadata(profile);
}

export default async function UsernameBioPage({ params }: Props) {
  const { username } = await params;
  const profile = await getProfileByUsername(decodeURIComponent(username));
  if (!profile) notFound();
  const view = await loadBioView(profile);
  return <BioPage profile={view.profile} blocks={view.blocks} products={view.products} />;
}
