import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockRequireUser, mockPrisma } = vi.hoisted(() => ({
  mockRequireUser: vi.fn(),
  mockPrisma: { novel: { findFirst: vi.fn() } },
}));

vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/api-helpers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api-helpers")>();
  return { ...actual, requireUser: mockRequireUser };
});

import { GET } from "@/app/api/novels/[id]/export/route";

const ctx = (id = "n1") => ({ params: Promise.resolve({ id }) });

describe("GET /api/novels/[id]/export", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireUser.mockResolvedValue({ userId: "u1", email: "a@b.com", name: "Author" });
  });

  it("exports md, html, epub and rejects invalid format", async () => {
    mockPrisma.novel.findFirst.mockResolvedValue({
      id: "n1",
      title: "Time Novel",
      subtitle: "Book 1",
      chapters: [{ id: "c1", title: "Ch 1", content: "# Ch 1\n\nHello" }],
    });

    expect((await GET(new Request("http://localhost/api/novels/n1/export?format=md"), ctx())).headers.get("Content-Type")).toContain("text/markdown");
    expect((await GET(new Request("http://localhost/api/novels/n1/export?format=html"), ctx())).headers.get("Content-Type")).toContain("text/html");
    expect((await GET(new Request("http://localhost/api/novels/n1/export?format=epub"), ctx())).headers.get("Content-Type")).toBe("application/epub+zip");
    expect((await GET(new Request("http://localhost/api/novels/n1/export?format=pdf"), ctx())).status).toBe(400);
  });
});
