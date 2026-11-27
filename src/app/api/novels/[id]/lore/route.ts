import { NextResponse } from "next/server";
import { LoreType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { jsonError, jsonOk, requireUser } from "@/lib/api-helpers";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Ctx) {
  const userOrRes = await requireUser(request);
  if (userOrRes instanceof NextResponse) return userOrRes;
  const { id } = await context.params;

  const novel = await prisma.novel.findFirst({
    where: { id, userId: userOrRes.userId },
    select: { id: true },
  });
  if (!novel) return jsonError("Novel not found", 404);

  const { searchParams } = new URL(request.url);
  const typeParam = searchParams.get("type");
  const typeFilter =
    typeParam === "STORY_BIBLE" || typeParam === "CHARACTER" ? (typeParam as LoreType) : undefined;

  const loreEntries = await prisma.loreEntry.findMany({
    where: {
      novelId: id,
      ...(typeFilter ? { type: typeFilter } : {}),
    },
    orderBy: [{ type: "asc" }, { orderIndex: "asc" }],
  });

  return jsonOk({ loreEntries });
}

export async function POST(request: Request, context: Ctx) {
  const userOrRes = await requireUser(request);
  if (userOrRes instanceof NextResponse) return userOrRes;
  const { id } = await context.params;

  const novel = await prisma.novel.findFirst({
    where: { id, userId: userOrRes.userId },
    select: { id: true },
  });
  if (!novel) return jsonError("Novel not found", 404);

  const body = await request.json();
  const type: LoreType = body.type === "CHARACTER" ? "CHARACTER" : "STORY_BIBLE";
  const title = typeof body.title === "string" ? body.title.trim() : "";
  if (!title) return jsonError("Title is required", 400);

  const lastEntry = await prisma.loreEntry.findFirst({
    where: { novelId: id, type },
    orderBy: { orderIndex: "desc" },
    select: { orderIndex: true },
  });

  const entry = await prisma.loreEntry.create({
    data: {
      novelId: id,
      type,
      title,
      content: typeof body.content === "string" ? body.content : `# ${title}\n\n`,
      metadata: typeof body.metadata === "string" ? body.metadata : JSON.stringify(body.metadata ?? {}),
      orderIndex: (lastEntry?.orderIndex ?? -1) + 1,
    },
  });

  return jsonOk({ entry }, 201);
}
