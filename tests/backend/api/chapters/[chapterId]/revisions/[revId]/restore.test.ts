import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockRequireUser, mockPrisma } = vi.hoisted(() => ({
  mockRequireUser: vi.fn(),
  mockPrisma: {
    chapter: { findFirst: vi.fn(), update: vi.fn() },
    chapterRevision: { findFirst: vi.fn(), create: vi.fn() },
  },
}));

vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/api-helpers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api-helpers")>();
  return { ...actual, requireUser: mockRequireUser };
});

import { POST } from "@/app/api/chapters/[chapterId]/revisions/[revId]/restore/route";

const ctx = (chapterId = "c1", revId = "r1") => ({ params: Promise.resolve({ chapterId, revId }) });

describe("POST /api/chapters/[chapterId]/revisions/[revId]/restore", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireUser.mockResolvedValue({ userId: "u1", email: "a@b.com", name: "Author" });
  });

  it("creates backup revision and restores selected revision", async () => {
    mockPrisma.chapter.findFirst.mockResolvedValue({ id: "c1", title: "Ch 1", content: "Now", wordCount: 1 });
    mockPrisma.chapterRevision.findFirst.mockResolvedValue({ id: "r1", title: "Old", content: "Old body" });
    mockPrisma.chapter.update.mockResolvedValue({ id: "c1", title: "Old", content: "Old body", wordCount: 2 });

    const res = await POST(new Request("http://localhost/api/chapters/c1/revisions/r1/restore", { method: "POST" }), ctx());
    expect(res.status).toBe(200);
    expect(mockPrisma.chapterRevision.create).toHaveBeenCalled();
  });
});
