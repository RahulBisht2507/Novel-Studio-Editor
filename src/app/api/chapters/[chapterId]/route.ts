import { NextResponse } from "next/server";
import { jsonError, jsonOk, requireUser } from "@/lib/api-helpers";
import { deleteOwnedChapter, getOwnedChapter, updateOwnedChapter } from "@/lib/chapters";
import { withRequestLogging } from "@/lib/logger";

type Ctx = { params: Promise<{ chapterId: string }> };

export const GET = withRequestLogging(async (request: Request, context: Ctx) => {
  const userOrRes = await requireUser(request);
  if (userOrRes instanceof NextResponse) return userOrRes;
  const { chapterId } = await context.params;

  const chapter = await getOwnedChapter(userOrRes.userId, chapterId);
  if (!chapter) return jsonError("Chapter not found", 404);

  return jsonOk({ chapter });
});

export const PATCH = withRequestLogging(async (request: Request, context: Ctx) => {
  const userOrRes = await requireUser(request);
  if (userOrRes instanceof NextResponse) return userOrRes;
  const { chapterId } = await context.params;

  const body = await request.json();
  const chapter = await updateOwnedChapter(userOrRes.userId, chapterId, body);
  if (!chapter) return jsonError("Chapter not found", 404);

  return jsonOk({ chapter });
});

export const DELETE = withRequestLogging(async (request: Request, context: Ctx) => {
  const userOrRes = await requireUser(request);
  if (userOrRes instanceof NextResponse) return userOrRes;
  const { chapterId } = await context.params;

  const deleted = await deleteOwnedChapter(userOrRes.userId, chapterId);
  if (!deleted) return jsonError("Chapter not found", 404);

  return jsonOk({ deleted: true });
});
