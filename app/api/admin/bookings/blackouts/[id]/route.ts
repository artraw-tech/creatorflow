import { NextResponse } from "next/server";
import { apiError, HttpError, requireAdminProfile } from "@/lib/auth/guard";
import { removeBlackout } from "@/lib/data/bookings";

export const runtime = "nodejs";

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const profile = await requireAdminProfile();
    const { id } = await context.params;
    const removed = await removeBlackout(profile.id, id);
    if (!removed) throw new HttpError(404, "Blackout not found.");
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
