import { NextResponse } from "next/server";
import { LoreType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { countWords } from "@/lib/markdown";
import { jsonError, jsonOk, requireUser } from "@/lib/api-helpers";

type Ctx = { params: Promise<{ id: string }> };

interface ImportItem {
  kind: "chapter" | "story_bible" | "character";
  title: string;
  content: string;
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
  const rawItems = Array.isArray(body.items) ? (body.items as ImportItem[]) : [];
  if (rawItems.length === 0) {
    return jsonError("No items provided to import", 400);
  }

  const lastChapter = await prisma.chapter.findFirst({
    where: { novelId: id },
    orderBy: { orderIndex: "desc" },
    select: { orderIndex: true },
  });
  let nextChapterOrder = (lastChapter?.orderIndex ?? -1) + 1;

  const lastLore = await prisma.loreEntry.findFirst({
    where: { novelId: id },
    orderBy: { orderIndex: "desc" },
    select: { orderIndex: true },
  });
  let nextLoreOrder = (lastLore?.orderIndex ?? -1) + 1;

  let importedChapters = 0;
  let importedLore = 0;

  for (const item of rawItems) {
    const title = typeof item.title === "string" ? item.title.trim() : "";
    const content = typeof item.content === "string" ? item.content : "";
    if (!title) continue;

    if (item.kind === "chapter") {
      await prisma.chapter.create({
        data: {
          novelId: id,
          title,
          content,
          orderIndex: nextChapterOrder++,
          wordCount: countWords(content),
        },
      });
      importedChapters++;
    } else {
      const loreType: LoreType = item.kind === "character" ? "CHARACTER" : "STORY_BIBLE";
      await prisma.loreEntry.create({
        data: {
          novelId: id,
          type: loreType,
          title,
          content,
          orderIndex: nextLoreOrder++,
        },
      });
      importedLore++;
    }
  }

  return jsonOk({ importedChapters, importedLore }, 201);
}
