import { NextResponse } from "next/server";
import { apiError, domain, HttpError, readJson, requireAdminProfile } from "@/lib/auth/guard";
import { deleteBookingRule, saveBookingRule } from "@/lib/data/bookings";
import { bookingRuleSchema } from "@/lib/validation/schemas";
import { z } from "zod";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

/** Update a weekly availability rule by id. */
export async function PATCH(request: Request, context: Ctx) {
  try {
    const profile = await requireAdminProfile();
    const { id } = await context.params;
    const body = await readJson(request, bookingRuleSchema.partial());
    const merged = bookingRuleSchema.parse({ ...body, id });
    const row = await domain(() => saveBookingRule(profile.id, { ...merged, id }));
    return NextResponse.json({ ok: true, rule: row });
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(_request: Request, context: Ctx) {
  try {
    const profile = await requireAdminProfile();
    const { id } = await context.params;
    const deleted = await deleteBookingRule(profile.id, id);
    if (!deleted) throw new HttpError(404, "Rule not found.");
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
