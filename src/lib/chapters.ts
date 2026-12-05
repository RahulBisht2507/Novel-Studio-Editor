import { prisma } from "./prisma";
import { countWords } from "./markdown";
import { deleteSourceEmbeddings } from "./embeddings";
import { verifyNovelOwnership } from "./novels";

export interface CreateChapterInput {
  title?: unknown;
  content?: unknown;
  orderIndex?: unknown;
}

export interface UpdateChapterInput {
  title?: unknown;
  content?: unknown;
  orderIndex?: unknown;
  createRevision?: unknown;
  revisionNote?: unknown;
}

export async function listNovelChapters(userId: string, novelId: string) {
  const ownsNovel = await verifyNovelOwnership(userId, novelId);
  if (!ownsNovel) return null;

  return prisma.chapter.findMany({
    where: { novelId },
    orderBy: { orderIndex: "asc" },
  });
}

export async function createNovelChapter(
  userId: string,
  novelId: string,
  input: CreateChapterInput
) {
  const ownsNovel = await verifyNovelOwnership(userId, novelId);
  if (!ownsNovel) return null;

  const lastChapter = await prisma.chapter.findFirst({
    where: { novelId },
    orderBy: { orderIndex: "desc" },
    select: { orderIndex: true },
  });

  const nextOrder = (lastChapter?.orderIndex ?? -1) + 1;
  const title =
    typeof input.title === "string" && input.title.trim()
      ? input.title.trim()
      : `Chapter ${nextOrder + 1}`;
  const content = typeof input.content === "string" ? input.content : `# ${title}\n\n`;

  return prisma.chapter.create({
    data: {
      novelId,
      title,
      content,
      orderIndex: typeof input.orderIndex === "number" ? input.orderIndex : nextOrder,
      wordCount: countWords(content),
    },
  });
}

export async function reorderNovelChapters(
  userId: string,
  novelId: string,
  rawOrderedIds: unknown
) {
  const ownsNovel = await verifyNovelOwnership(userId, novelId);
  if (!ownsNovel) {
    return { ok: false as const, error: "Novel not found", status: 404 };
  }

  const orderedIds = Array.isArray(rawOrderedIds)
    ? rawOrderedIds.filter((x): x is string => typeof x === "string")
    : [];

  if (orderedIds.length === 0) {
    return { ok: false as const, error: "orderedIds array is required", status: 400 };
  }

  await prisma.$transaction(
    orderedIds.map((chapterId, index) =>
      prisma.chapter.updateMany({
        where: { id: chapterId, novelId },
        data: { orderIndex: index },
      })
    )
  );

  const chapters = await prisma.chapter.findMany({
    where: { novelId },
    orderBy: { orderIndex: "asc" },
  });

  return { ok: true as const, chapters };
}

export async function getOwnedChapter(userId: string, chapterId: string) {
  return prisma.chapter.findFirst({
    where: {
      id: chapterId,
      novel: { userId },
    },
  });
}

export async function updateOwnedChapter(
  userId: string,
  chapterId: string,
  input: UpdateChapterInput
) {
  const existing = await getOwnedChapter(userId, chapterId);
  if (!existing) return null;

  const nextContent = typeof input.content === "string" ? input.content : existing.content;
  const nextTitle =
    typeof input.title === "string" && input.title.trim() ? input.title.trim() : existing.title;
  const nextOrder =
    typeof input.orderIndex === "number" ? input.orderIndex : existing.orderIndex;

  if (input.createRevision === true) {
    await prisma.chapterRevision.create({
      data: {
        chapterId: existing.id,
        title: existing.title,
        content: existing.content,
        wordCount: existing.wordCount,
        note: typeof input.revisionNote === "string" ? input.revisionNote : "Manual snapshot",
      },
    });
  }

  return prisma.chapter.update({
    where: { id: chapterId },
    data: {
      title: nextTitle,
      content: nextContent,
      orderIndex: nextOrder,
      wordCount: countWords(nextContent),
    },
  });
}

export async function deleteOwnedChapter(userId: string, chapterId: string): Promise<boolean> {
  const existing = await getOwnedChapter(userId, chapterId);
  if (!existing) return false;

  await prisma.chapter.delete({ where: { id: chapterId } });
  void deleteSourceEmbeddings(existing.novelId, "CHAPTER", chapterId).catch(() => {});
  return true;
}
