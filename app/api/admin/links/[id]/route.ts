import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError, readJson, requireAdminProfile } from "@/lib/auth/guard";
import { deleteShortLink, setShortLinkActive } from "@/lib/data/links";

export const runtime = "nodejs";

const patchSchema = z.object({ isActive: z.boolean() });
type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Ctx) {
  try {
    const profile = await requireAdminProfile();
    const { id } = await context.params;
    const body = await readJson(request, patchSchema);
    await setShortLinkActive(profile.id, id, body.isActive);
    return NextResponse.json({ ok: true, id, isActive: body.isActive });
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(_request: Request, context: Ctx) {
  try {
    const profile = await requireAdminProfile();
    const { id } = await context.params;
    await deleteShortLink(profile.id, id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
