import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockRequireUser, mockPrisma } = vi.hoisted(() => ({
  mockRequireUser: vi.fn(),
  mockPrisma: {
    novel: { findFirst: vi.fn() },
    chapter: { findMany: vi.fn() },
    loreEntry: { findMany: vi.fn() },
  },
}));

vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/api-helpers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api-helpers")>();
  return { ...actual, requireUser: mockRequireUser };
});

import { GET } from "@/app/api/novels/[id]/search/route";

const ctx = (id = "n1") => ({ params: Promise.resolve({ id }) });

describe("GET /api/novels/[id]/search", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireUser.mockResolvedValue({ userId: "u1", email: "a@b.com", name: "Author" });
  });

  it("returns matching chapters and lore entries", async () => {
    mockPrisma.novel.findFirst.mockResolvedValue({ id: "n1" });
    expect(await (await GET(new Request("http://localhost/api/novels/n1/search"), ctx())).json()).toEqual({ results: [] });

    mockPrisma.chapter.findMany.mockResolvedValue([{ id: "c1", title: "Clock", content: "The clock ticked." }]);
    mockPrisma.loreEntry.findMany.mockResolvedValue([{ id: "l1", type: "STORY_BIBLE", title: "Time", content: "Clockwork." }]);
    const res = await GET(new Request("http://localhost/api/novels/n1/search?q=clock"), ctx());
    expect((await res.json()).results).toHaveLength(2);
  });
});
