import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { countWords } from "@/lib/markdown";
import { jsonError, jsonOk, requireUser } from "@/lib/api-helpers";

type Ctx = { params: Promise<{ chapterId: string; revId: string }> };

export async function POST(request: Request, context: Ctx) {
  const userOrRes = await requireUser(request);
  if (userOrRes instanceof NextResponse) return userOrRes;
  const { chapterId, revId } = await context.params;

  const chapter = await prisma.chapter.findFirst({
    where: { id: chapterId, novel: { userId: userOrRes.userId } },
  });
  if (!chapter) return jsonError("Chapter not found", 404);

  const revision = await prisma.chapterRevision.findFirst({
    where: { id: revId, chapterId },
  });
  if (!revision) return jsonError("Revision not found", 404);

  // Save current state as a safety snapshot before restoring
  await prisma.chapterRevision.create({
    data: {
      chapterId: chapter.id,
      title: chapter.title,
      content: chapter.content,
      wordCount: chapter.wordCount,
      note: "Auto-backup before restore",
    },
  });

  const updated = await prisma.chapter.update({
    where: { id: chapterId },
    data: {
      title: revision.title,
      content: revision.content,
      wordCount: countWords(revision.content),
    },
  });

  return jsonOk({ chapter: updated });
}
