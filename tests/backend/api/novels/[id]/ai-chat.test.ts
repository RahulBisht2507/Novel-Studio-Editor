import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";

const { mockRequireUser, mockStore } = vi.hoisted(() => ({
  mockRequireUser: vi.fn(),
  mockStore: {
    getNovelChatMessages: vi.fn(),
    clearNovelChatMessages: vi.fn(),
  },
}));

vi.mock("@/lib/api-helpers", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api-helpers")>("@/lib/api-helpers");
  return { ...actual, requireUser: mockRequireUser };
});
vi.mock("@/lib/ai-chat", () => mockStore);

import { DELETE, GET } from "@/app/api/novels/[id]/ai-chat/route";

describe("GET / DELETE /api/novels/[id]/ai-chat", () => {
  beforeEach(() => vi.clearAllMocks());

  it("enforces auth, 404, and loads/clears chat messages", async () => {
    mockRequireUser.mockResolvedValueOnce(NextResponse.json({ error: "Unauthorized" }, { status: 401 }));
    expect(
      (await GET(new Request("http://localhost"), { params: Promise.resolve({ id: "n1" }) })).status
    ).toBe(401);

    mockRequireUser.mockResolvedValue({ userId: "u1", email: "a@b.com", name: "Al" });
    mockStore.getNovelChatMessages.mockResolvedValueOnce(null);
    expect(
      (await GET(new Request("http://localhost"), { params: Promise.resolve({ id: "n1" }) })).status
    ).toBe(404);

    mockStore.getNovelChatMessages.mockResolvedValueOnce([{ role: "user", content: "Hello" }]);
    const okGet = await GET(new Request("http://localhost"), { params: Promise.resolve({ id: "n1" }) });
    expect(okGet.status).toBe(200);
    expect(await okGet.json()).toEqual({ messages: [{ role: "user", content: "Hello" }] });

    mockStore.clearNovelChatMessages.mockResolvedValueOnce(true);
    const okDel = await DELETE(new Request("http://localhost", { method: "DELETE" }), {
      params: Promise.resolve({ id: "n1" }),
    });
    expect(okDel.status).toBe(200);
  });
});
