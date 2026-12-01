import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockRequireUser, mockPrisma } = vi.hoisted(() => ({
  mockRequireUser: vi.fn(),
  mockPrisma: { novel: { findFirst: vi.fn(), update: vi.fn(), delete: vi.fn() } },
}));

vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/api-helpers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api-helpers")>();
  return { ...actual, requireUser: mockRequireUser };
});

import { DELETE, GET, PATCH } from "@/app/api/novels/[id]/route";

const ctx = (id = "n1") => ({ params: Promise.resolve({ id }) });

describe("/api/novels/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireUser.mockResolvedValue({ userId: "u1", email: "a@b.com", name: "Author" });
  });

  it("handles GET, PATCH, DELETE and 404", async () => {
    mockPrisma.novel.findFirst.mockResolvedValue(null);
    expect((await GET(new Request("http://localhost/api/novels/n1"), ctx())).status).toBe(404);

    const existing = { id: "n1", title: "Old", subtitle: "", synopsis: "", coverImage: "", dailyGoal: 1000 };
    mockPrisma.novel.findFirst.mockResolvedValue(existing);
    expect((await GET(new Request("http://localhost/api/novels/n1"), ctx())).status).toBe(200);

    mockPrisma.novel.update.mockResolvedValue({ ...existing, title: "New" });
    expect((await PATCH(new Request("http://localhost/api/novels/n1", { method: "PATCH", body: JSON.stringify({ title: "New" }) }), ctx())).status).toBe(200);

    mockPrisma.novel.delete.mockResolvedValue(existing);
    expect(await (await DELETE(new Request("http://localhost/api/novels/n1", { method: "DELETE" }), ctx())).json()).toEqual({ deleted: true });
  });
});
