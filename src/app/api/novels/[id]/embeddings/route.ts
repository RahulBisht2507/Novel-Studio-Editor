import { NextResponse } from "next/server";
import { jsonError, jsonOk, requireUser } from "@/lib/api-helpers";
import { reindexNovelEmbeddings } from "@/lib/embeddings";
import { withRequestLogging } from "@/lib/logger";

type Ctx = { params: Promise<{ id: string }> };

export const POST = withRequestLogging(async (request: Request, context: Ctx) => {
  const userOrRes = await requireUser(request);
  if (userOrRes instanceof NextResponse) return userOrRes;

  const { id } = await context.params;
  if (!id.trim()) return jsonError("Novel ID is required", 400);

  const summary = await reindexNovelEmbeddings(userOrRes.userId, id);
  if (!summary) return jsonError("Novel not found", 404);

  return jsonOk(summary);
});
