import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError, HttpError, readJson, requireAdminProfile } from "@/lib/auth/guard";
import { deleteProduct, setProductPublished } from "@/lib/data/products";

export const runtime = "nodejs";

const patchSchema = z.object({ isPublished: z.boolean() });

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Ctx) {
  try {
    const profile = await requireAdminProfile();
    const { id } = await context.params;
    const body = await readJson(request, patchSchema);
    await setProductPublished(profile.id, id, body.isPublished);
    return NextResponse.json({ ok: true, id, isPublished: body.isPublished });
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(_request: Request, context: Ctx) {
  try {
    const profile = await requireAdminProfile();
    const { id } = await context.params;
    const result = await deleteProduct(profile.id, id);
    if (!result.ok) throw new HttpError(409, result.error ?? "Could not delete this product.");
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
