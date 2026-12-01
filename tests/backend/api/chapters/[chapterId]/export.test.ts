import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockRequireUser, mockPrisma } = vi.hoisted(() => ({
  mockRequireUser: vi.fn(),
  mockPrisma: { chapter: { findFirst: vi.fn() } },
}));

vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/api-helpers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api-helpers")>();
  return { ...actual, requireUser: mockRequireUser };
});

import { GET } from "@/app/api/chapters/[chapterId]/export/route";

const ctx = (chapterId = "c1") => ({ params: Promise.resolve({ chapterId }) });

describe("GET /api/chapters/[chapterId]/export", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireUser.mockResolvedValue({ userId: "u1", email: "a@b.com", name: "Author" });
  });

  it("exports md, html, and rejects unsupported formats", async () => {
    mockPrisma.chapter.findFirst.mockResolvedValue({ id: "c1", title: "Chapter One", content: "# Hello" });
    expect((await GET(new Request("http://localhost/api/chapters/c1/export?format=md"), ctx())).headers.get("Content-Type")).toContain("text/markdown");
    expect((await GET(new Request("http://localhost/api/chapters/c1/export?format=html"), ctx())).headers.get("Content-Type")).toContain("text/html");
    expect((await GET(new Request("http://localhost/api/chapters/c1/export?format=docx"), ctx())).status).toBe(400);
  });
});
