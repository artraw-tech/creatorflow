import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { AdminNav } from "@/components/admin/AdminNav";
import { getSession } from "@/lib/auth/session";
import { getAdminProfile } from "@/lib/data/profile";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { default: "Studio", template: "%s · CreatorFlow Studio" },
  robots: { index: false, follow: false },
};

export default async function AdminDashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/admin/login");
  const profile = await getAdminProfile();

  if (!profile) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#08080b] px-4 text-foreground">
        <div className="max-w-md rounded-2xl border border-border bg-card p-7 text-center">
          <h1 className="text-lg font-semibold">No creator profile yet</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Run <code className="rounded bg-black/40 px-1.5 py-0.5 font-mono text-xs">npm run db:setup</code> (migrate +
            seed) on the server, then reload this page. The seed creates the creator profile, products, links and
            sample automations.
          </p>
          <Link href="/admin/login" className="mt-5 inline-block text-sm font-medium text-primary hover:underline">
            Back to sign in
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-[#08080b] text-foreground">
      <AdminNav displayName={profile.displayName} username={profile.username} email={session.email} />
      <div className="lg:pl-64">
        <main className="mx-auto w-full max-w-[1420px] px-4 pb-20 pt-6 sm:px-6 lg:px-8 lg:pt-8">{children}</main>
      </div>
    </div>
  );
}
