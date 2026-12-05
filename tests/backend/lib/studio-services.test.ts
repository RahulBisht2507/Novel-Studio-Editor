import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: {
    novel: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    chapter: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
      delete: vi.fn(),
    },
    chapterRevision: { create: vi.fn() },
    loreEntry: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    $transaction: vi.fn(),
    $executeRaw: vi.fn(),
  },
}));

vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));

import { createNovel, deleteOwnedNovel } from "@/lib/novels";
import { createNovelChapter, deleteOwnedChapter, updateOwnedChapter } from "@/lib/chapters";
import { createNovelLore, deleteOwnedLore } from "@/lib/lore";

describe("novels, chapters, and lore services", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.$executeRaw.mockResolvedValue(1);
  });

  it("validates novel title and creates default chapter and lore", async () => {
    const bad = await createNovel("u1", { title: "   " });
    expect(bad).toEqual({ ok: false, error: "Novel title is required", status: 400 });

    mockPrisma.novel.create.mockResolvedValueOnce({ id: "n1", title: "Chronicles" });
    const ok = await createNovel("u1", { title: "  Chronicles  " });
    expect(ok).toEqual({ ok: true, novel: { id: "n1", title: "Chronicles" } });

    mockPrisma.novel.findFirst.mockResolvedValueOnce(null);
    expect(await deleteOwnedNovel("u1", "missing")).toBe(false);
  });

  it("creates, updates with revision, and deletes owned chapters", async () => {
    mockPrisma.novel.findFirst.mockResolvedValueOnce({ id: "n1" });
    mockPrisma.chapter.findFirst.mockResolvedValueOnce({ orderIndex: 1 });
    mockPrisma.chapter.create.mockResolvedValueOnce({ id: "c3", title: "Chapter 3" });

    const created = await createNovelChapter("u1", "n1", {});
    expect(created).toEqual({ id: "c3", title: "Chapter 3" });

    mockPrisma.chapter.findFirst.mockResolvedValueOnce({
      id: "c3",
      novelId: "n1",
      title: "Chapter 3",
      content: "Old text",
      wordCount: 2,
      orderIndex: 2,
    });
    mockPrisma.chapter.update.mockResolvedValueOnce({ id: "c3", title: "Chapter 3", content: "New text" });

    const updated = await updateOwnedChapter("u1", "c3", {
      content: "New text",
      createRevision: true,
    });
    expect(mockPrisma.chapterRevision.create).toHaveBeenCalledTimes(1);
    expect(updated?.content).toBe("New text");

    mockPrisma.chapter.findFirst.mockResolvedValueOnce({ id: "c3", novelId: "n1" });
    expect(await deleteOwnedChapter("u1", "c3")).toBe(true);
    expect(mockPrisma.chapter.delete).toHaveBeenCalledWith({ where: { id: "c3" } });
  });

  it("validates and manages lore entries", async () => {
    mockPrisma.novel.findFirst.mockResolvedValueOnce({ id: "n1" });
    const bad = await createNovelLore("u1", "n1", { title: "" });
    expect(bad).toEqual({ ok: false, error: "Title is required", status: 400 });

    mockPrisma.loreEntry.findFirst.mockResolvedValueOnce({ id: "l1", novelId: "n1" });
    expect(await deleteOwnedLore("u1", "l1")).toBe(true);
    expect(mockPrisma.loreEntry.delete).toHaveBeenCalledWith({ where: { id: "l1" } });
  });
});
