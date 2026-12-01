import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockRequireUser, mockPrisma } = vi.hoisted(() => ({
  mockRequireUser: vi.fn(),
  mockPrisma: {
    novel: { findFirst: vi.fn() },
    chapter: { findMany: vi.fn(), findFirst: vi.fn(), create: vi.fn() },
  },
}));

vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/api-helpers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api-helpers")>();
  return { ...actual, requireUser: mockRequireUser };
});

import { GET, POST } from "@/app/api/novels/[id]/chapters/route";

const ctx = (id = "n1") => ({ params: Promise.resolve({ id }) });

describe("/api/novels/[id]/chapters", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireUser.mockResolvedValue({ userId: "u1", email: "a@b.com", name: "Author" });
  });

  it("lists and creates chapters", async () => {
    mockPrisma.novel.findFirst.mockResolvedValue({ id: "n1" });
    mockPrisma.chapter.findMany.mockResolvedValue([{ id: "c1", title: "Ch 1" }]);
    expect((await GET(new Request("http://localhost/api/novels/n1/chapters"), ctx())).status).toBe(200);

    mockPrisma.chapter.findFirst.mockResolvedValue({ orderIndex: 0 });
    mockPrisma.chapter.create.mockResolvedValue({ id: "c2", title: "Chapter 2", orderIndex: 1 });
    expect((await POST(new Request("http://localhost/api/novels/n1/chapters", { method: "POST", body: JSON.stringify({}) }), ctx())).status).toBe(201);
  });
});
