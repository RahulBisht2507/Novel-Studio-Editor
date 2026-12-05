import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { countWords } from "@/lib/markdown";
import { jsonError, jsonOk, requireUser } from "@/lib/api-helpers";
import { deleteSourceEmbeddings } from "@/lib/embeddings";

type Ctx = { params: Promise<{ chapterId: string }> };

async function getOwnedChapter(chapterId: string, userId: string) {
  return prisma.chapter.findFirst({
    where: {
      id: chapterId,
      novel: { userId },
    },
  });
}

export async function GET(request: Request, context: Ctx) {
  const userOrRes = await requireUser(request);
  if (userOrRes instanceof NextResponse) return userOrRes;
  const { chapterId } = await context.params;

  const chapter = await getOwnedChapter(chapterId, userOrRes.userId);
  if (!chapter) return jsonError("Chapter not found", 404);

  return jsonOk({ chapter });
}

export async function PATCH(request: Request, context: Ctx) {
  const userOrRes = await requireUser(request);
  if (userOrRes instanceof NextResponse) return userOrRes;
  const { chapterId } = await context.params;

  const existing = await getOwnedChapter(chapterId, userOrRes.userId);
  if (!existing) return jsonError("Chapter not found", 404);

  const body = await request.json();
  const nextContent = typeof body.content === "string" ? body.content : existing.content;
  const nextTitle =
    typeof body.title === "string" && body.title.trim() ? body.title.trim() : existing.title;
  const nextOrder =
    typeof body.orderIndex === "number" ? body.orderIndex : existing.orderIndex;

  if (body.createRevision === true) {
    await prisma.chapterRevision.create({
      data: {
        chapterId: existing.id,
        title: existing.title,
        content: existing.content,
        wordCount: existing.wordCount,
        note: typeof body.revisionNote === "string" ? body.revisionNote : "Manual snapshot",
      },
    });
  }

  const chapter = await prisma.chapter.update({
    where: { id: chapterId },
    data: {
      title: nextTitle,
      content: nextContent,
      orderIndex: nextOrder,
      wordCount: countWords(nextContent),
    },
  });

  return jsonOk({ chapter });
}

export async function DELETE(request: Request, context: Ctx) {
  const userOrRes = await requireUser(request);
  if (userOrRes instanceof NextResponse) return userOrRes;
  const { chapterId } = await context.params;

  const existing = await getOwnedChapter(chapterId, userOrRes.userId);
  if (!existing) return jsonError("Chapter not found", 404);

  await prisma.chapter.delete({ where: { id: chapterId } });
  void deleteSourceEmbeddings(existing.novelId, "CHAPTER", chapterId).catch(() => {});
  return jsonOk({ deleted: true });
}
