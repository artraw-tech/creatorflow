import { NextResponse } from "next/server";
import { apiError, requireAdminProfile } from "@/lib/auth/guard";
import { leadsToCsv, listLeads } from "@/lib/data/leads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** CSV export of leads, with optional ?source= and ?q= filters. */
export async function GET(request: Request) {
  try {
    const profile = await requireAdminProfile();
    const url = new URL(request.url);
    const sourceParam = url.searchParams.get("source") ?? "all";
    const source = ["bio", "dm", "store", "booking"].includes(sourceParam) ? (sourceParam as "bio" | "dm" | "store" | "booking") : "all";
    const search = url.searchParams.get("q") ?? undefined;
    const rows = await listLeads(profile.id, { source, search, limit: 2000 });
    const csv = leadsToCsv(rows);
    const stamp = new Date().toISOString().slice(0, 10);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="leads-${stamp}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
