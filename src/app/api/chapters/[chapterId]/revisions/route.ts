import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { jsonError, jsonOk, requireUser } from "@/lib/api-helpers";

type Ctx = { params: Promise<{ chapterId: string }> };

export async function GET(request: Request, context: Ctx) {
  const userOrRes = await requireUser(request);
  if (userOrRes instanceof NextResponse) return userOrRes;
  const { chapterId } = await context.params;

  const chapter = await prisma.chapter.findFirst({
    where: { id: chapterId, novel: { userId: userOrRes.userId } },
    select: { id: true },
  });
  if (!chapter) return jsonError("Chapter not found", 404);

  const revisions = await prisma.chapterRevision.findMany({
    where: { chapterId },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return jsonOk({ revisions });
}

export async function POST(request: Request, context: Ctx) {
  const userOrRes = await requireUser(request);
  if (userOrRes instanceof NextResponse) return userOrRes;
  const { chapterId } = await context.params;

  const chapter = await prisma.chapter.findFirst({
    where: { id: chapterId, novel: { userId: userOrRes.userId } },
  });
  if (!chapter) return jsonError("Chapter not found", 404);

  const body = await request.json().catch(() => ({}));
  const note = typeof body.note === "string" && body.note.trim() ? body.note.trim() : "Snapshot";

  const revision = await prisma.chapterRevision.create({
    data: {
      chapterId: chapter.id,
      title: chapter.title,
      content: chapter.content,
      wordCount: chapter.wordCount,
      note,
    },
  });

  return jsonOk({ revision }, 201);
}
