import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockRequireUser, mockPrisma } = vi.hoisted(() => ({
  mockRequireUser: vi.fn(),
  mockPrisma: {
    chapter: { findFirst: vi.fn() },
    chapterRevision: { findMany: vi.fn(), create: vi.fn() },
  },
}));

vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/api-helpers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api-helpers")>();
  return { ...actual, requireUser: mockRequireUser };
});

import { GET, POST } from "@/app/api/chapters/[chapterId]/revisions/route";

const ctx = (chapterId = "c1") => ({ params: Promise.resolve({ chapterId }) });

describe("/api/chapters/[chapterId]/revisions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireUser.mockResolvedValue({ userId: "u1", email: "a@b.com", name: "Author" });
  });

  it("lists and creates revisions", async () => {
    mockPrisma.chapter.findFirst.mockResolvedValue({ id: "c1", title: "Ch 1", content: "Now", wordCount: 1 });
    mockPrisma.chapterRevision.findMany.mockResolvedValue([{ id: "r1" }]);
    expect((await GET(new Request("http://localhost/api/chapters/c1/revisions"), ctx())).status).toBe(200);

    mockPrisma.chapterRevision.create.mockResolvedValue({ id: "r2", note: "Save" });
    expect((await POST(new Request("http://localhost/api/chapters/c1/revisions", { method: "POST", body: JSON.stringify({ note: "Save" }) }), ctx())).status).toBe(201);
  });
});
