import { NextResponse } from "next/server";
import { jsonError, jsonOk, requireUser } from "@/lib/api-helpers";
import { createNovelChapter, listNovelChapters } from "@/lib/chapters";
import { withRequestLogging } from "@/lib/logger";

type Ctx = { params: Promise<{ id: string }> };

export const GET = withRequestLogging(async (request: Request, context: Ctx) => {
  const userOrRes = await requireUser(request);
  if (userOrRes instanceof NextResponse) return userOrRes;
  const { id } = await context.params;

  const chapters = await listNovelChapters(userOrRes.userId, id);
  if (!chapters) return jsonError("Novel not found", 404);

  return jsonOk({ chapters });
});

export const POST = withRequestLogging(async (request: Request, context: Ctx) => {
  const userOrRes = await requireUser(request);
  if (userOrRes instanceof NextResponse) return userOrRes;
  const { id } = await context.params;

  const body = await request.json();
  const chapter = await createNovelChapter(userOrRes.userId, id, body);
  if (!chapter) return jsonError("Novel not found", 404);

  return jsonOk({ chapter }, 201);
});
