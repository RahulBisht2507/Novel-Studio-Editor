import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";

const { mockRequireUser, mockReindex } = vi.hoisted(() => ({
  mockRequireUser: vi.fn(),
  mockReindex: vi.fn(),
}));

vi.mock("@/lib/api-helpers", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api-helpers")>("@/lib/api-helpers");
  return { ...actual, requireUser: mockRequireUser };
});
vi.mock("@/lib/embeddings", () => ({
  reindexNovelEmbeddings: mockReindex,
}));

import { POST } from "@/app/api/novels/[id]/embeddings/route";

describe("POST /api/novels/[id]/embeddings", () => {
  beforeEach(() => vi.clearAllMocks());

  it("requires auth, returns 404 for missing novel, and returns reindex summary", async () => {
    mockRequireUser.mockResolvedValueOnce(NextResponse.json({ error: "Unauthorized" }, { status: 401 }));
    const unauth = await POST(new Request("http://localhost/api/novels/n1/embeddings", { method: "POST" }), {
      params: Promise.resolve({ id: "n1" }),
    });
    expect(unauth.status).toBe(401);

    mockRequireUser.mockResolvedValue({ userId: "u1", email: "a@b.com", name: "Al" });
    mockReindex.mockResolvedValueOnce(null);
    const missing = await POST(new Request("http://localhost/api/novels/n1/embeddings", { method: "POST" }), {
      params: Promise.resolve({ id: "n1" }),
    });
    expect(missing.status).toBe(404);

    mockReindex.mockResolvedValueOnce({
      novelId: "n1",
      sourcesProcessed: 4,
      indexed: 6,
      skipped: 2,
      deleted: 0,
    });
    const ok = await POST(new Request("http://localhost/api/novels/n1/embeddings", { method: "POST" }), {
      params: Promise.resolve({ id: "n1" }),
    });
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({
      novelId: "n1",
      sourcesProcessed: 4,
      indexed: 6,
      skipped: 2,
      deleted: 0,
    });
  });
});
