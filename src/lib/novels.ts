import { prisma } from "./prisma";

export interface CreateNovelInput {
  title?: unknown;
  subtitle?: unknown;
  synopsis?: unknown;
  dailyGoal?: unknown;
}

export interface UpdateNovelInput {
  title?: unknown;
  subtitle?: unknown;
  synopsis?: unknown;
  coverImage?: unknown;
  dailyGoal?: unknown;
}

export async function verifyNovelOwnership(userId: string, novelId: string): Promise<boolean> {
  const novel = await prisma.novel.findFirst({
    where: { id: novelId, userId },
    select: { id: true },
  });
  return Boolean(novel);
}

export async function listUserNovels(userId: string) {
  return prisma.novel.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    include: {
      chapters: {
        orderBy: { orderIndex: "asc" },
        select: { id: true, title: true, orderIndex: true, wordCount: true, updatedAt: true },
      },
      _count: { select: { chapters: true, loreEntries: true } },
    },
  });
}

export async function getOwnedNovelWithDetails(userId: string, novelId: string) {
  return prisma.novel.findFirst({
    where: { id: novelId, userId },
    include: {
      chapters: { orderBy: { orderIndex: "asc" } },
      loreEntries: { orderBy: [{ type: "asc" }, { orderIndex: "asc" }] },
    },
  });
}

export async function createNovel(userId: string, input: CreateNovelInput) {
  const title = typeof input.title === "string" ? input.title.trim() : "";
  if (!title) {
    return { ok: false as const, error: "Novel title is required", status: 400 };
  }

  const subtitle = typeof input.subtitle === "string" ? input.subtitle.trim() : "";
  const synopsis = typeof input.synopsis === "string" ? input.synopsis.trim() : "";
  const dailyGoal =
    typeof input.dailyGoal === "number" && input.dailyGoal > 0 ? Math.floor(input.dailyGoal) : 1000;

  const novel = await prisma.novel.create({
    data: {
      userId,
      title,
      subtitle,
      synopsis,
      dailyGoal,
      chapters: {
        create: {
          title: "Chapter 1",
          content: "# Chapter 1\n\nBegin your story here...\n",
          orderIndex: 0,
          wordCount: 6,
        },
      },
      loreEntries: {
        create: {
          type: "STORY_BIBLE",
          title: "World & Premise",
          content: "# World & Premise\n\nOutline your core rules, timeline, and themes.\n",
          orderIndex: 0,
        },
      },
    },
    include: {
      chapters: { orderBy: { orderIndex: "asc" } },
    },
  });

  return { ok: true as const, novel };
}

export async function updateOwnedNovel(
  userId: string,
  novelId: string,
  input: UpdateNovelInput
) {
  const existing = await prisma.novel.findFirst({
    where: { id: novelId, userId },
  });
  if (!existing) return null;

  return prisma.novel.update({
    where: { id: novelId },
    data: {
      title:
        typeof input.title === "string" && input.title.trim() ? input.title.trim() : existing.title,
      subtitle: typeof input.subtitle === "string" ? input.subtitle : existing.subtitle,
      synopsis: typeof input.synopsis === "string" ? input.synopsis : existing.synopsis,
      coverImage: typeof input.coverImage === "string" ? input.coverImage : existing.coverImage,
      dailyGoal:
        typeof input.dailyGoal === "number" && input.dailyGoal > 0
          ? Math.floor(input.dailyGoal)
          : existing.dailyGoal,
    },
  });
}

export async function deleteOwnedNovel(userId: string, novelId: string): Promise<boolean> {
  const existing = await prisma.novel.findFirst({
    where: { id: novelId, userId },
  });
  if (!existing) return false;

  await prisma.novel.delete({ where: { id: novelId } });
  return true;
}
