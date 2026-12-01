import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockRequireUser, mockPrisma } = vi.hoisted(() => ({
  mockRequireUser: vi.fn(),
  mockPrisma: {
    novel: { findFirst: vi.fn() },
    chapter: { findMany: vi.fn(), updateMany: vi.fn() },
    $transaction: vi.fn(async (ops: Promise<unknown>[]) => Promise.all(ops)),
  },
}));

vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/api-helpers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api-helpers")>();
  return { ...actual, requireUser: mockRequireUser };
});

import { PATCH } from "@/app/api/novels/[id]/chapters/reorder/route";

const ctx = (id = "n1") => ({ params: Promise.resolve({ id }) });

describe("PATCH /api/novels/[id]/chapters/reorder", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireUser.mockResolvedValue({ userId: "u1", email: "a@b.com", name: "Author" });
  });

  it("validates orderedIds and updates order", async () => {
    mockPrisma.novel.findFirst.mockResolvedValue({ id: "n1" });
    expect((await PATCH(new Request("http://localhost/api/novels/n1/chapters/reorder", { method: "PATCH", body: JSON.stringify({ orderedIds: [] }) }), ctx())).status).toBe(400);

    mockPrisma.chapter.updateMany.mockResolvedValue({ count: 1 });
    mockPrisma.chapter.findMany.mockResolvedValue([{ id: "c2", orderIndex: 0 }, { id: "c1", orderIndex: 1 }]);
    expect((await PATCH(new Request("http://localhost/api/novels/n1/chapters/reorder", { method: "PATCH", body: JSON.stringify({ orderedIds: ["c2", "c1"] }) }), ctx())).status).toBe(200);
  });
});
