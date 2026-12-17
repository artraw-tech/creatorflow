import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError, domain, readJson, requireAdminProfile } from "@/lib/auth/guard";
import { deleteLead, updateLead } from "@/lib/data/leads";

export const runtime = "nodejs";

const patchSchema = z.object({
  name: z.string().trim().max(80).optional(),
  email: z.string().trim().max(254).optional(),
  phone: z.string().trim().max(24).optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
});

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Ctx) {
  try {
    const profile = await requireAdminProfile();
    const { id } = await context.params;
    const body = await readJson(request, patchSchema);
    const updated = await domain(() =>
      updateLead(profile.id, {
        id,
        name: body.name ?? null,
        email: body.email ?? null,
        phone: body.phone ?? null,
        tags: body.tags,
      }),
    );
    if (!updated) return NextResponse.json({ ok: false, error: "Lead not found." }, { status: 404 });
    return NextResponse.json({ ok: true, id: updated.id });
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(_request: Request, context: Ctx) {
  try {
    const profile = await requireAdminProfile();
    const { id } = await context.params;
    await deleteLead(profile.id, id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
