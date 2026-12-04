import { beforeEach, describe, expect, it, vi } from "vitest";
import { ChatRole } from "@prisma/client";

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: {
    novel: { findFirst: vi.fn() },
    chatSession: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      deleteMany: vi.fn(),
    },
    aiChatMessage: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      delete: vi.fn(),
      deleteMany: vi.fn(),
    },
    $transaction: vi.fn(),
  },
}));

vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));

import {
  appendNovelChatMessages,
  clearNovelChatMessages,
  createNovelChatSession,
  deleteNovelChatSession,
  deriveSessionTitle,
  getNovelChatState,
  renameNovelChatSession,
} from "@/lib/ai-chat";

describe("ai-chat store with ChatSession", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.$transaction.mockImplementation(async (arg: unknown) => {
      if (Array.isArray(arg)) return Promise.all(arg);
      if (typeof arg === "function") return arg(mockPrisma);
      return null;
    });
  });

  it("derives clean session titles", () => {
    expect(deriveSessionTitle("   ")).toBe("New Chat");
    expect(deriveSessionTitle("Fix   opening   dialogue")).toBe("Fix opening dialogue");
    expect(deriveSessionTitle("a".repeat(60))).toHaveLength(45);
  });

  it("returns null when novel is not owned by user", async () => {
    mockPrisma.novel.findFirst.mockResolvedValue(null);
    expect(await getNovelChatState("u1", "n1")).toBeNull();
    expect(await createNovelChatSession("u1", "n1")).toBeNull();
    expect(await clearNovelChatMessages("u1", "n1")).toBe(false);
  });

  it("creates, renames, and deletes chat sessions", async () => {
    mockPrisma.novel.findFirst.mockResolvedValue({ id: "n1" });
    const now = new Date("2026-12-04T10:00:00.000Z");
    mockPrisma.chatSession.create.mockResolvedValue({ id: "s1", title: "Plot Ideas", updatedAt: now });

    const created = await createNovelChatSession("u1", "n1", "Plot Ideas");
    expect(created).toEqual({ id: "s1", title: "Plot Ideas", updatedAt: now.toISOString() });

    mockPrisma.chatSession.findFirst.mockResolvedValue({ id: "s1" });
    mockPrisma.chatSession.update.mockResolvedValue({ id: "s1", title: "Renamed", updatedAt: now });
    expect(await renameNovelChatSession("u1", "n1", "s1", "Renamed")).toEqual({
      id: "s1",
      title: "Renamed",
      updatedAt: now.toISOString(),
    });

    expect(await deleteNovelChatSession("u1", "n1", "s1")).toBe(true);
    expect(mockPrisma.chatSession.delete).toHaveBeenCalledWith({ where: { id: "s1" } });
  });

  it("loads active session state in chronological order", async () => {
    mockPrisma.novel.findFirst.mockResolvedValue({ id: "n1" });
    const now = new Date("2026-12-04T10:00:00.000Z");
    mockPrisma.chatSession.findMany.mockResolvedValue([{ id: "s1", title: "Thread 1", updatedAt: now }]);
    mockPrisma.aiChatMessage.findMany.mockResolvedValue([
      { role: ChatRole.ASSISTANT, content: "Reply 1" },
      { role: ChatRole.USER, content: "Prompt 1" },
    ]);

    const state = await getNovelChatState("u1", "n1");
    expect(state).toEqual({
      sessions: [{ id: "s1", title: "Thread 1", updatedAt: now.toISOString() }],
      activeSessionId: "s1",
      messages: [
        { role: "user", content: "Prompt 1" },
        { role: "assistant", content: "Reply 1" },
      ],
    });
  });

  it("auto-creates/auto-titles session on append, replaces last assistant, and prunes overflow", async () => {
    mockPrisma.novel.findFirst.mockResolvedValue({ id: "n1" });
    const now = new Date("2026-12-04T10:00:00.000Z");
    mockPrisma.chatSession.findFirst.mockResolvedValue(null);
    mockPrisma.chatSession.create.mockResolvedValue({
      id: "s-new",
      title: "Brainstorm chapter 2",
      updatedAt: now,
    });
    mockPrisma.aiChatMessage.findFirst.mockResolvedValue({ id: "old-a" });
    mockPrisma.aiChatMessage.findMany.mockResolvedValue([{ id: "overflow-1" }]);

    const session = await appendNovelChatMessages(
      "u1",
      "n1",
      [
        { role: "user", content: "Brainstorm chapter 2" },
        { role: "assistant", content: "New reply" },
      ],
      { replaceLastAssistant: true }
    );

    expect(session).toEqual({
      id: "s-new",
      title: "Brainstorm chapter 2",
      updatedAt: now.toISOString(),
    });
    expect(mockPrisma.aiChatMessage.delete).toHaveBeenCalledWith({ where: { id: "old-a" } });
    expect(mockPrisma.aiChatMessage.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: ["overflow-1"] } },
    });
  });
});
