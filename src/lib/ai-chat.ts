import { ChatRole } from "@prisma/client";
import { prisma } from "./prisma";
import type { ChatMessage } from "./ai";

export const MAX_STORED_MESSAGES_PER_SESSION = 80;
export const MAX_SESSIONS_PER_NOVEL = 30;
export const DEFAULT_CHAT_TITLE = "New Chat";

export interface ChatSessionSummary {
  id: string;
  title: string;
  updatedAt: string;
}

export interface NovelChatState {
  sessions: ChatSessionSummary[];
  activeSessionId: string | null;
  messages: ChatMessage[];
}

export function deriveSessionTitle(text: string): string {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return DEFAULT_CHAT_TITLE;
  return cleaned.length <= 44 ? cleaned : `${cleaned.slice(0, 44).trimEnd()}…`;
}

async function verifyNovelOwnership(userId: string, novelId: string): Promise<boolean> {
  const novel = await prisma.novel.findFirst({
    where: { id: novelId, userId },
    select: { id: true },
  });
  return Boolean(novel);
}

function toSummary(row: { id: string; title: string; updatedAt: Date }): ChatSessionSummary {
  return {
    id: row.id,
    title: row.title,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listNovelChatSessions(
  userId: string,
  novelId: string
): Promise<ChatSessionSummary[] | null> {
  const ownsNovel = await verifyNovelOwnership(userId, novelId);
  if (!ownsNovel) return null;

  const rows = await prisma.chatSession.findMany({
    where: { novelId, userId },
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    take: MAX_SESSIONS_PER_NOVEL,
    select: { id: true, title: true, updatedAt: true },
  });

  return rows.map(toSummary);
}

export async function createNovelChatSession(
  userId: string,
  novelId: string,
  rawTitle?: string
): Promise<ChatSessionSummary | null> {
  const ownsNovel = await verifyNovelOwnership(userId, novelId);
  if (!ownsNovel) return null;

  const title = rawTitle?.trim().slice(0, 80) || DEFAULT_CHAT_TITLE;
  const created = await prisma.chatSession.create({
    data: { novelId, userId, title },
    select: { id: true, title: true, updatedAt: true },
  });

  return toSummary(created);
}

export async function renameNovelChatSession(
  userId: string,
  novelId: string,
  sessionId: string,
  rawTitle: string
): Promise<ChatSessionSummary | null> {
  const title = rawTitle.trim().slice(0, 80);
  if (!title) return null;

  const existing = await prisma.chatSession.findFirst({
    where: { id: sessionId, novelId, userId },
    select: { id: true },
  });
  if (!existing) return null;

  const updated = await prisma.chatSession.update({
    where: { id: sessionId },
    data: { title },
    select: { id: true, title: true, updatedAt: true },
  });

  return toSummary(updated);
}

export async function deleteNovelChatSession(
  userId: string,
  novelId: string,
  sessionId: string
): Promise<boolean> {
  const existing = await prisma.chatSession.findFirst({
    where: { id: sessionId, novelId, userId },
    select: { id: true },
  });
  if (!existing) return false;

  await prisma.chatSession.delete({ where: { id: sessionId } });
  return true;
}

export async function getNovelChatState(
  userId: string,
  novelId: string,
  requestedSessionId?: string
): Promise<NovelChatState | null> {
  const sessions = await listNovelChatSessions(userId, novelId);
  if (!sessions) return null;

  const targetSession = requestedSessionId
    ? sessions.find((s) => s.id === requestedSessionId) ?? null
    : sessions[0] ?? null;

  if (!targetSession) {
    // Fallback for any legacy messages created before ChatSession existed
    const legacyRows = await prisma.aiChatMessage.findMany({
      where: { novelId, userId, sessionId: null },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: MAX_STORED_MESSAGES_PER_SESSION,
      select: { role: true, content: true },
    });
    return {
      sessions,
      activeSessionId: null,
      messages: legacyRows.reverse().map((row) => ({
        role: row.role === ChatRole.ASSISTANT ? "assistant" : "user",
        content: row.content,
      })),
    };
  }

  const rows = await prisma.aiChatMessage.findMany({
    where: { novelId, userId, sessionId: targetSession.id },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: MAX_STORED_MESSAGES_PER_SESSION,
    select: { role: true, content: true },
  });

  return {
    sessions,
    activeSessionId: targetSession.id,
    messages: rows.reverse().map((row) => ({
      role: row.role === ChatRole.ASSISTANT ? "assistant" : "user",
      content: row.content,
    })),
  };
}

export async function appendNovelChatMessages(
  userId: string,
  novelId: string,
  entries: ChatMessage[],
  options?: { sessionId?: string; replaceLastAssistant?: boolean }
): Promise<ChatSessionSummary | null> {
  const ownsNovel = await verifyNovelOwnership(userId, novelId);
  if (!ownsNovel) return null;

  const validEntries = entries.filter((e) => e.content.trim().length > 0);
  if (validEntries.length === 0) return null;

  const firstUserEntry = validEntries.find((e) => e.role === "user");

  return prisma.$transaction(async (tx) => {
    let session = options?.sessionId
      ? await tx.chatSession.findFirst({
          where: { id: options.sessionId, novelId, userId },
          select: { id: true, title: true, updatedAt: true },
        })
      : await tx.chatSession.findFirst({
          where: { novelId, userId },
          orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
          select: { id: true, title: true, updatedAt: true },
        });

    if (!session) {
      session = await tx.chatSession.create({
        data: {
          novelId,
          userId,
          title: firstUserEntry ? deriveSessionTitle(firstUserEntry.content) : DEFAULT_CHAT_TITLE,
        },
        select: { id: true, title: true, updatedAt: true },
      });
    } else if (session.title === DEFAULT_CHAT_TITLE && firstUserEntry) {
      session = await tx.chatSession.update({
        where: { id: session.id },
        data: { title: deriveSessionTitle(firstUserEntry.content) },
        select: { id: true, title: true, updatedAt: true },
      });
    } else {
      session = await tx.chatSession.update({
        where: { id: session.id },
        data: { updatedAt: new Date() },
        select: { id: true, title: true, updatedAt: true },
      });
    }

    if (options?.replaceLastAssistant) {
      const lastAssistant = await tx.aiChatMessage.findFirst({
        where: { novelId, userId, sessionId: session.id, role: ChatRole.ASSISTANT },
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
          sessionId: session.id,
          role: entry.role === "assistant" ? ChatRole.ASSISTANT : ChatRole.USER,
          content: entry.content.trim(),
        },
      });
    }

    const overflow = await tx.aiChatMessage.findMany({
      where: { novelId, userId, sessionId: session.id },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: MAX_STORED_MESSAGES_PER_SESSION,
      select: { id: true },
    });

    if (overflow.length > 0) {
      await tx.aiChatMessage.deleteMany({
        where: { id: { in: overflow.map((m) => m.id) } },
      });
    }

    return toSummary(session);
  });
}

export async function clearNovelChatMessages(
  userId: string,
  novelId: string,
  sessionId?: string
): Promise<boolean> {
  const ownsNovel = await verifyNovelOwnership(userId, novelId);
  if (!ownsNovel) return false;

  if (sessionId) {
    await prisma.aiChatMessage.deleteMany({
      where: { novelId, userId, sessionId },
    });
    return true;
  }

  await prisma.$transaction([
    prisma.aiChatMessage.deleteMany({ where: { novelId, userId } }),
    prisma.chatSession.deleteMany({ where: { novelId, userId } }),
  ]);
  return true;
}
