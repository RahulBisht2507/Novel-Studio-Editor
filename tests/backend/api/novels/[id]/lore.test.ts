import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockRequireUser, mockPrisma } = vi.hoisted(() => ({
  mockRequireUser: vi.fn(),
  mockPrisma: {
    novel: { findFirst: vi.fn() },
    loreEntry: { findMany: vi.fn(), findFirst: vi.fn(), create: vi.fn() },
  },
}));

vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/api-helpers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api-helpers")>();
  return { ...actual, requireUser: mockRequireUser };
});

import { GET, POST } from "@/app/api/novels/[id]/lore/route";

const ctx = (id = "n1") => ({ params: Promise.resolve({ id }) });

describe("/api/novels/[id]/lore", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireUser.mockResolvedValue({ userId: "u1", email: "a@b.com", name: "Author" });
  });

  it("lists and creates lore entries", async () => {
    mockPrisma.novel.findFirst.mockResolvedValue({ id: "n1" });
    mockPrisma.loreEntry.findMany.mockResolvedValue([]);
    expect((await GET(new Request("http://localhost/api/novels/n1/lore?type=CHARACTER"), ctx())).status).toBe(200);

    expect((await POST(new Request("http://localhost/api/novels/n1/lore", { method: "POST", body: JSON.stringify({ title: "" }) }), ctx())).status).toBe(400);

    mockPrisma.loreEntry.findFirst.mockResolvedValue(null);
    mockPrisma.loreEntry.create.mockResolvedValue({ id: "l1", title: "Hero" });
    expect((await POST(new Request("http://localhost/api/novels/n1/lore", { method: "POST", body: JSON.stringify({ type: "CHARACTER", title: "Hero" }) }), ctx())).status).toBe(201);
  });
});
