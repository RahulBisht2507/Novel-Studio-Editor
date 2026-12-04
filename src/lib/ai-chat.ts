import { ChatRole } from "@prisma/client";
import { prisma } from "./prisma";
import type { ChatMessage } from "./ai";

export const MAX_STORED_MESSAGES_PER_NOVEL = 80;

async function verifyNovelOwnership(userId: string, novelId: string): Promise<boolean> {
  const novel = await prisma.novel.findFirst({
    where: { id: novelId, userId },
    select: { id: true },
  });
  return Boolean(novel);
}

export async function getNovelChatMessages(
  userId: string,
  novelId: string
): Promise<ChatMessage[] | null> {
  const ownsNovel = await verifyNovelOwnership(userId, novelId);
  if (!ownsNovel) return null;

  const rows = await prisma.aiChatMessage.findMany({
    where: { novelId, userId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: MAX_STORED_MESSAGES_PER_NOVEL,
    select: { role: true, content: true },
  });

  return rows.reverse().map((row) => ({
    role: row.role === ChatRole.ASSISTANT ? "assistant" : "user",
    content: row.content,
  }));
}

export async function appendNovelChatMessages(
  userId: string,
  novelId: string,
  entries: ChatMessage[],
  options?: { replaceLastAssistant?: boolean }
): Promise<boolean> {
  const ownsNovel = await verifyNovelOwnership(userId, novelId);
  if (!ownsNovel) return false;

  const validEntries = entries.filter((e) => e.content.trim().length > 0);
  if (validEntries.length === 0) return true;

  await prisma.$transaction(async (tx) => {
    if (options?.replaceLastAssistant) {
      const lastAssistant = await tx.aiChatMessage.findFirst({
        where: { novelId, userId, role: ChatRole.ASSISTANT },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: { id: true },
      });
      if (lastAssistant) {
        await tx.aiChatMessage.delete({ where: { id: lastAssistant.id } });
      }
    }

    for (const entry of validEntries) {
      await tx.aiChatMessage.create({
        data: {
          novelId,
          userId,
          role: entry.role === "assistant" ? ChatRole.ASSISTANT : ChatRole.USER,
          content: entry.content.trim(),
        },
      });
    }

    const overflow = await tx.aiChatMessage.findMany({
      where: { novelId, userId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: MAX_STORED_MESSAGES_PER_NOVEL,
      select: { id: true },
    });

    if (overflow.length > 0) {
      await tx.aiChatMessage.deleteMany({
        where: { id: { in: overflow.map((m) => m.id) } },
      });
    }
  });

  return true;
}

export async function clearNovelChatMessages(
  userId: string,
  novelId: string
): Promise<boolean> {
  const ownsNovel = await verifyNovelOwnership(userId, novelId);
  if (!ownsNovel) return false;

  await prisma.aiChatMessage.deleteMany({
    where: { novelId, userId },
  });
  return true;
}
