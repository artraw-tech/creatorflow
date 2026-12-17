import { NextResponse } from "next/server";
import { apiError, domain, readJson, requireAdminProfile } from "@/lib/auth/guard";
import { saveBioPageSchema } from "@/lib/validation/schemas";
import { saveBioPage } from "@/lib/data/profile";

export const runtime = "nodejs";

export async function PUT(request: Request) {
  try {
    const profile = await requireAdminProfile();
    const body = await readJson(request, saveBioPageSchema);
    const updated = await domain(() => saveBioPage(profile.id, body));
    return NextResponse.json({ ok: true, username: updated.username, updatedAt: updated.updatedAt.toISOString() });
  } catch (error) {
    return apiError(error);
  }
}
