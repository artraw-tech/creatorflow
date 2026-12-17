import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError, HttpError, readJson, requireAdminProfile } from "@/lib/auth/guard";
import { approveOrder, rejectOrder } from "@/lib/data/orders";

export const runtime = "nodejs";

const verifySchema = z.object({
  action: z.enum(["approve", "reject"]),
  reason: z.string().trim().max(300).optional(),
});

type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Ctx) {
  try {
    const profile = await requireAdminProfile();
    const { id } = await context.params;
    const body = await readJson(request, verifySchema);

    if (body.action === "approve") {
      const result = await approveOrder(id, profile.id);
      return NextResponse.json({
        ok: true,
        action: "approve",
        orderCode: result.order.orderCode,
        alreadyPaid: result.alreadyPaid,
        emailSent: result.emailSent,
        downloadUrl: result.downloadUrl,
      });
    }

    const result = await rejectOrder(id, profile.id, body.reason);
    if (!result.ok) throw new HttpError(409, result.error);
    return NextResponse.json({ ok: true, action: "reject" });
  } catch (error) {
    return apiError(error);
  }
}
