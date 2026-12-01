import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";

const { mockRequireUser, mockPrisma } = vi.hoisted(() => ({
  mockRequireUser: vi.fn(),
  mockPrisma: { novel: { findMany: vi.fn(), create: vi.fn() } },
}));

vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/api-helpers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api-helpers")>();
  return { ...actual, requireUser: mockRequireUser };
});

import { GET, POST } from "@/app/api/novels/route";

describe("/api/novels", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireUser.mockResolvedValue({ userId: "u1", email: "a@b.com", name: "Author" });
  });

  it("lists and creates novels, and rejects empty title or unauthenticated", async () => {
    mockPrisma.novel.findMany.mockResolvedValue([{ id: "n1", title: "Book" }]);
    expect((await GET(new Request("http://localhost/api/novels"))).status).toBe(200);

    expect((await POST(new Request("http://localhost/api/novels", { method: "POST", body: JSON.stringify({ title: "  " }) }))).status).toBe(400);

    mockPrisma.novel.create.mockResolvedValue({ id: "n2", title: "Chronos" });
    expect((await POST(new Request("http://localhost/api/novels", { method: "POST", body: JSON.stringify({ title: "Chronos" }) }))).status).toBe(201);

    mockRequireUser.mockResolvedValue(NextResponse.json({ error: "Unauthorized" }, { status: 401 }));
    expect((await GET(new Request("http://localhost/api/novels"))).status).toBe(401);
  });
});
