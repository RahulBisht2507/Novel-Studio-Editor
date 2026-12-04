import { beforeEach, describe, expect, it, vi } from "vitest";
import { ChatRole } from "@prisma/client";

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: {
    novel: { findFirst: vi.fn() },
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
  getNovelChatMessages,
} from "@/lib/ai-chat";

describe("ai-chat store", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.$transaction.mockImplementation(async (fn: (tx: typeof mockPrisma) => unknown) =>
      fn(mockPrisma)
    );
  });

  it("returns null when novel is not owned by user", async () => {
    mockPrisma.novel.findFirst.mockResolvedValue(null);
    expect(await getNovelChatMessages("u1", "n1")).toBeNull();
    expect(await clearNovelChatMessages("u1", "n1")).toBe(false);
  });

  it("loads messages in chronological order", async () => {
    mockPrisma.novel.findFirst.mockResolvedValue({ id: "n1" });
    mockPrisma.aiChatMessage.findMany.mockResolvedValue([
      { role: ChatRole.ASSISTANT, content: "Reply 1" },
      { role: ChatRole.USER, content: "Prompt 1" },
    ]);

    const res = await getNovelChatMessages("u1", "n1");
    expect(res).toEqual([
      { role: "user", content: "Prompt 1" },
      { role: "assistant", content: "Reply 1" },
    ]);
  });

  it("appends messages, supports replacing last assistant, and prunes overflow", async () => {
    mockPrisma.novel.findFirst.mockResolvedValue({ id: "n1" });
    mockPrisma.aiChatMessage.findFirst.mockResolvedValue({ id: "old-a" });
    mockPrisma.aiChatMessage.findMany.mockResolvedValue([{ id: "overflow-1" }]);

    const ok = await appendNovelChatMessages(
      "u1",
      "n1",
      [{ role: "assistant", content: "New reply" }],
      { replaceLastAssistant: true }
    );

    expect(ok).toBe(true);
    expect(mockPrisma.aiChatMessage.delete).toHaveBeenCalledWith({ where: { id: "old-a" } });
    expect(mockPrisma.aiChatMessage.create).toHaveBeenCalledWith({
      data: { novelId: "n1", userId: "u1", role: ChatRole.ASSISTANT, content: "New reply" },
    });
    expect(mockPrisma.aiChatMessage.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: ["overflow-1"] } },
    });
  });

  it("clears messages for owned novel", async () => {
    mockPrisma.novel.findFirst.mockResolvedValue({ id: "n1" });
    expect(await clearNovelChatMessages("u1", "n1")).toBe(true);
    expect(mockPrisma.aiChatMessage.deleteMany).toHaveBeenCalledWith({
      where: { novelId: "n1", userId: "u1" },
    });
  });
});
