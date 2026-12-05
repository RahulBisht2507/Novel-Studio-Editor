import { NextResponse } from "next/server";
import { jsonError, jsonOk, requireUser } from "@/lib/api-helpers";
import { withRequestLogging } from "@/lib/logger";
import { createNovel, listUserNovels } from "@/lib/novels";

export const GET = withRequestLogging(async (request: Request) => {
  const userOrRes = await requireUser(request);
  if (userOrRes instanceof NextResponse) return userOrRes;

  const novels = await listUserNovels(userOrRes.userId);
  return jsonOk({ novels });
});

export const POST = withRequestLogging(async (request: Request) => {
  const userOrRes = await requireUser(request);
  if (userOrRes instanceof NextResponse) return userOrRes;

  const body = await request.json();
  const result = await createNovel(userOrRes.userId, body);
  if (!result.ok) {
    return jsonError(result.error, result.status);
  }

  return jsonOk({ novel: result.novel }, 201);
});
