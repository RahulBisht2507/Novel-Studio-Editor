import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockRequireUser, mockPrisma } = vi.hoisted(() => ({
  mockRequireUser: vi.fn(),
  mockPrisma: {
    novel: { findFirst: vi.fn() },
    chapter: { findFirst: vi.fn(), create: vi.fn() },
    loreEntry: { findFirst: vi.fn(), create: vi.fn() },
  },
}));

vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/api-helpers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api-helpers")>();
  return { ...actual, requireUser: mockRequireUser };
});

import { POST } from "@/app/api/novels/[id]/import/route";

const ctx = (id = "n1") => ({ params: Promise.resolve({ id }) });

describe("POST /api/novels/[id]/import", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireUser.mockResolvedValue({ userId: "u1", email: "a@b.com", name: "Author" });
  });

  it("imports chapters and lore items", async () => {
    mockPrisma.novel.findFirst.mockResolvedValue({ id: "n1" });
    expect((await POST(new Request("http://localhost/api/novels/n1/import", { method: "POST", body: JSON.stringify({ items: [] }) }), ctx())).status).toBe(400);

    mockPrisma.chapter.findFirst.mockResolvedValue(null);
    mockPrisma.loreEntry.findFirst.mockResolvedValue(null);
    const res = await POST(
      new Request("http://localhost/api/novels/n1/import", {
        method: "POST",
        body: JSON.stringify({
          items: [
            { kind: "chapter", title: "Ch 1", content: "Hello world" },
            { kind: "character", title: "Aria", content: "Protagonist" },
          ],
        }),
      }),
      ctx()
    );
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ importedChapters: 1, importedLore: 1 });
  });
});
