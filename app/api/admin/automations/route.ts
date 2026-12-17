import { NextResponse } from "next/server";
import { apiError, domain, readJson, requireAdminProfile } from "@/lib/auth/guard";
import { automationSaveSchema } from "@/lib/validation/schemas";
import { createAutomation } from "@/lib/data/automations";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const profile = await requireAdminProfile();
    const body = await readJson(request, automationSaveSchema);
    const row = await domain(() => createAutomation(profile.id, {
      ...body,
      targetMediaId: body.targetMediaId || undefined,
      igAccountId: body.igAccountId || undefined,
    }));
    return NextResponse.json({ ok: true, id: row.id, status: row.status });
  } catch (error) {
    return apiError(error);
  }
}
