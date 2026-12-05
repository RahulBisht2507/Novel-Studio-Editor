import { LoreType } from "@prisma/client";
import { prisma } from "./prisma";
import { deleteSourceEmbeddings } from "./embeddings";
import { verifyNovelOwnership } from "./novels";

export interface CreateLoreInput {
  type?: unknown;
  title?: unknown;
  content?: unknown;
  metadata?: unknown;
}

export interface UpdateLoreInput {
  title?: unknown;
  content?: unknown;
  metadata?: unknown;
  orderIndex?: unknown;
}

export async function listNovelLore(
  userId: string,
  novelId: string,
  typeParam?: string | null
) {
  const ownsNovel = await verifyNovelOwnership(userId, novelId);
  if (!ownsNovel) return null;

  const typeFilter =
    typeParam === "STORY_BIBLE" || typeParam === "CHARACTER" ? (typeParam as LoreType) : undefined;

  return prisma.loreEntry.findMany({
    where: {
      novelId,
      ...(typeFilter ? { type: typeFilter } : {}),
    },
    orderBy: [{ type: "asc" }, { orderIndex: "asc" }],
  });
}

export async function createNovelLore(
  userId: string,
  novelId: string,
  input: CreateLoreInput
) {
  const ownsNovel = await verifyNovelOwnership(userId, novelId);
  if (!ownsNovel) {
    return { ok: false as const, error: "Novel not found", status: 404 };
  }

  const type: LoreType = input.type === "CHARACTER" ? "CHARACTER" : "STORY_BIBLE";
  const title = typeof input.title === "string" ? input.title.trim() : "";
  if (!title) {
    return { ok: false as const, error: "Title is required", status: 400 };
  }

  const lastEntry = await prisma.loreEntry.findFirst({
    where: { novelId, type },
    orderBy: { orderIndex: "desc" },
    select: { orderIndex: true },
  });

  const entry = await prisma.loreEntry.create({
    data: {
      novelId,
      type,
      title,
      content: typeof input.content === "string" ? input.content : `# ${title}\n\n`,
      metadata:
        typeof input.metadata === "string"
          ? input.metadata
          : JSON.stringify(input.metadata ?? {}),
      orderIndex: (lastEntry?.orderIndex ?? -1) + 1,
    },
  });

  return { ok: true as const, entry };
}

export async function getOwnedLore(userId: string, loreId: string) {
  return prisma.loreEntry.findFirst({
    where: { id: loreId, novel: { userId } },
  });
}

export async function updateOwnedLore(
  userId: string,
  loreId: string,
  input: UpdateLoreInput
) {
  const existing = await getOwnedLore(userId, loreId);
  if (!existing) return null;

  return prisma.loreEntry.update({
    where: { id: loreId },
    data: {
      title:
        typeof input.title === "string" && input.title.trim() ? input.title.trim() : existing.title,
      content: typeof input.content === "string" ? input.content : existing.content,
      metadata:
        typeof input.metadata === "string"
          ? input.metadata
          : input.metadata !== undefined
            ? JSON.stringify(input.metadata)
            : existing.metadata,
      orderIndex: typeof input.orderIndex === "number" ? input.orderIndex : existing.orderIndex,
    },
  });
}

export async function deleteOwnedLore(userId: string, loreId: string): Promise<boolean> {
  const existing = await getOwnedLore(userId, loreId);
  if (!existing) return false;

  await prisma.loreEntry.delete({ where: { id: loreId } });
  void deleteSourceEmbeddings(existing.novelId, "LORE", loreId).catch(() => {});
  return true;
}
