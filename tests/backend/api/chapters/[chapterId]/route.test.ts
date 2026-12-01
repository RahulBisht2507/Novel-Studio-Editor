import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockRequireUser, mockPrisma } = vi.hoisted(() => ({
  mockRequireUser: vi.fn(),
  mockPrisma: {
    chapter: { findFirst: vi.fn(), update: vi.fn(), delete: vi.fn() },
    chapterRevision: { create: vi.fn() },
  },
}));

vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/api-helpers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api-helpers")>();
  return { ...actual, requireUser: mockRequireUser };
});

import { DELETE, GET, PATCH } from "@/app/api/chapters/[chapterId]/route";

const ctx = (chapterId = "c1") => ({ params: Promise.resolve({ chapterId }) });

describe("/api/chapters/[chapterId]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireUser.mockResolvedValue({ userId: "u1", email: "a@b.com", name: "Author" });
  });

  it("handles GET, PATCH (with revision snapshot), and DELETE", async () => {
    mockPrisma.chapter.findFirst.mockResolvedValue(null);
    expect((await GET(new Request("http://localhost/api/chapters/c1"), ctx())).status).toBe(404);

    const existing = { id: "c1", title: "Ch 1", content: "Old", orderIndex: 0, wordCount: 1 };
    mockPrisma.chapter.findFirst.mockResolvedValue(existing);
    expect((await GET(new Request("http://localhost/api/chapters/c1"), ctx())).status).toBe(200);

    mockPrisma.chapter.update.mockResolvedValue({ ...existing, content: "One two", wordCount: 2 });
    const patchRes = await PATCH(
      new Request("http://localhost/api/chapters/c1", { method: "PATCH", body: JSON.stringify({ content: "One two", createRevision: true }) }),
      ctx()
    );
    expect(patchRes.status).toBe(200);
    expect(mockPrisma.chapterRevision.create).toHaveBeenCalled();

    expect(await (await DELETE(new Request("http://localhost/api/chapters/c1", { method: "DELETE" }), ctx())).json()).toEqual({ deleted: true });
  });
});
