import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError, HttpError, readJson, requireAdminProfile } from "@/lib/auth/guard";
import { simulateSchema } from "@/lib/validation/schemas";
import { getAutomation } from "@/lib/data/automations";
import { parseFlow } from "@/lib/automation/types";
import { simulateFlow } from "@/lib/automation/simulator";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const profile = await requireAdminProfile();
    const body = await readJson(request, simulateSchema);
    const row = await getAutomation(profile.id, body.automationId);
    if (!row) throw new HttpError(404, "Automation not found.");

    const flow = body.flow ?? parseFlow(row.flowJson).flow;
    if (!flow) throw new HttpError(422, "This automation's saved flow is invalid.");
    const result = simulateFlow({
      flow,
      triggerText: body.triggerText,
      username: body.username,
      igUserId: body.igUserId,
      replies: body.replies,
    });
    return NextResponse.json({ ok: true, result });
  } catch (error) {
    return apiError(error);
  }
}
