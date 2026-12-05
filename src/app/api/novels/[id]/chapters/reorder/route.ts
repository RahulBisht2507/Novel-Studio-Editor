import { NextResponse } from "next/server";
import { jsonError, jsonOk, requireUser } from "@/lib/api-helpers";
import { reorderNovelChapters } from "@/lib/chapters";
import { withRequestLogging } from "@/lib/logger";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = withRequestLogging(async (request: Request, context: Ctx) => {
  const userOrRes = await requireUser(request);
  if (userOrRes instanceof NextResponse) return userOrRes;
  const { id } = await context.params;

  const body = await request.json();
  const result = await reorderNovelChapters(userOrRes.userId, id, body.orderedIds);
  if (!result.ok) {
    return jsonError(result.error, result.status);
  }

  return jsonOk({ chapters: result.chapters });
});
