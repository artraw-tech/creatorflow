import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BioPage } from "@/components/bio/BioPage";
import { getDefaultProfile } from "@/lib/data/profile";
import { bioMetadata, loadBioView } from "@/lib/data/bio-view";
import { siteConfig } from "@/lib/config";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const profile = await getDefaultProfile();
  if (!profile) {
    return { title: `${siteConfig.brandName} — ${siteConfig.tagline}`, description: siteConfig.tagline };
  }
  return bioMetadata(profile);
}

export default async function HomePage() {
  const profile = await getDefaultProfile();
  if (!profile) {
    return (
      <main className="cf-container flex min-h-dvh max-w-lg flex-col items-center justify-center py-16 text-center">
        <div className="rounded-2xl border border-border bg-card p-8">
          <h1 className="text-xl font-semibold">Setup needed</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            No creator profile found yet. Run <code className="rounded bg-black/40 px-1.5 py-0.5">npm run db:setup</code> to
            migrate and seed, then reload this page.
          </p>
        </div>
      </main>
    );
  }
  const view = await loadBioView(profile);
  return <BioPage profile={view.profile} blocks={view.blocks} products={view.products} />;
}
