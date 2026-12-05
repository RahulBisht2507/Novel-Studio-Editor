import { NextResponse } from "next/server";
import { jsonError, jsonOk, requireUser } from "@/lib/api-helpers";
import { withRequestLogging } from "@/lib/logger";
import { deleteOwnedNovel, getOwnedNovelWithDetails, updateOwnedNovel } from "@/lib/novels";

type Ctx = { params: Promise<{ id: string }> };

export const GET = withRequestLogging(async (request: Request, context: Ctx) => {
  const userOrRes = await requireUser(request);
  if (userOrRes instanceof NextResponse) return userOrRes;
  const { id } = await context.params;

  const novel = await getOwnedNovelWithDetails(userOrRes.userId, id);
  if (!novel) return jsonError("Novel not found", 404);
  return jsonOk({ novel });
});

export const PATCH = withRequestLogging(async (request: Request, context: Ctx) => {
  const userOrRes = await requireUser(request);
  if (userOrRes instanceof NextResponse) return userOrRes;
  const { id } = await context.params;

  const body = await request.json();
  const novel = await updateOwnedNovel(userOrRes.userId, id, body);
  if (!novel) return jsonError("Novel not found", 404);

  return jsonOk({ novel });
});

export const DELETE = withRequestLogging(async (request: Request, context: Ctx) => {
  const userOrRes = await requireUser(request);
  if (userOrRes instanceof NextResponse) return userOrRes;
  const { id } = await context.params;

  const deleted = await deleteOwnedNovel(userOrRes.userId, id);
  if (!deleted) return jsonError("Novel not found", 404);

  return jsonOk({ deleted: true });
});
