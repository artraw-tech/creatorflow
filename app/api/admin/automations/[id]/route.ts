import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError, domain, HttpError, readJson, requireAdminProfile } from "@/lib/auth/guard";
import { automationSaveSchema } from "@/lib/validation/schemas";
import { deleteAutomation, getAutomation, setAutomationStatus, updateAutomation } from "@/lib/data/automations";

export const runtime = "nodejs";

const statusSchema = z.object({ status: z.enum(["draft", "active", "paused"]) });
type Ctx = { params: Promise<{ id: string }> };

export async function PUT(request: Request, context: Ctx) {
  try {
    const profile = await requireAdminProfile();
    const { id } = await context.params;
    const body = await readJson(request, automationSaveSchema);
    const existing = await getAutomation(profile.id, id);
    if (!existing) throw new HttpError(404, "Automation not found.");
    const row = await domain(() => updateAutomation(profile.id, id, {
      ...body,
      id,
      targetMediaId: body.targetMediaId || undefined,
      igAccountId: body.igAccountId || undefined,
    }));
    return NextResponse.json({ ok: true, id: row.id, status: row.status });
  } catch (error) {
    return apiError(error);
  }
}

export async function PATCH(request: Request, context: Ctx) {
  try {
    const profile = await requireAdminProfile();
    const { id } = await context.params;
    const body = await readJson(request, statusSchema);
    const result = await setAutomationStatus(profile.id, id, body.status);
    if (!result.ok) throw new HttpError(409, result.error ?? "Could not update automation status.");
    return NextResponse.json({ ok: true, id, status: body.status });
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(_request: Request, context: Ctx) {
  try {
    const profile = await requireAdminProfile();
    const { id } = await context.params;
    const deleted = await deleteAutomation(profile.id, id);
    if (!deleted) throw new HttpError(404, "Automation not found.");
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
