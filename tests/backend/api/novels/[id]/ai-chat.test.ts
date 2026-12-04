import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";

const { mockRequireUser, mockStore } = vi.hoisted(() => ({
  mockRequireUser: vi.fn(),
  mockStore: {
    getNovelChatState: vi.fn(),
    createNovelChatSession: vi.fn(),
    renameNovelChatSession: vi.fn(),
    deleteNovelChatSession: vi.fn(),
    clearNovelChatMessages: vi.fn(),
  },
}));

vi.mock("@/lib/api-helpers", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api-helpers")>("@/lib/api-helpers");
  return { ...actual, requireUser: mockRequireUser };
});
vi.mock("@/lib/ai-chat", () => mockStore);

import { DELETE, GET, PATCH, POST } from "@/app/api/novels/[id]/ai-chat/route";

describe("/api/novels/[id]/ai-chat", () => {
  beforeEach(() => vi.clearAllMocks());

  it("enforces auth, 404, and manages chat sessions", async () => {
    mockRequireUser.mockResolvedValueOnce(NextResponse.json({ error: "Unauthorized" }, { status: 401 }));
    expect(
      (await GET(new Request("http://localhost/api/novels/n1/ai-chat"), {
        params: Promise.resolve({ id: "n1" }),
      })).status
    ).toBe(401);

    mockRequireUser.mockResolvedValue({ userId: "u1", email: "a@b.com", name: "Al" });
    mockStore.getNovelChatState.mockResolvedValueOnce(null);
    expect(
      (await GET(new Request("http://localhost/api/novels/n1/ai-chat"), {
        params: Promise.resolve({ id: "n1" }),
      })).status
    ).toBe(404);

    mockStore.getNovelChatState.mockResolvedValueOnce({
      sessions: [{ id: "s1", title: "Thread 1", updatedAt: "2026-12-04T10:00:00.000Z" }],
      activeSessionId: "s1",
      messages: [{ role: "user", content: "Hello" }],
    });
    const okGet = await GET(new Request("http://localhost/api/novels/n1/ai-chat?sessionId=s1"), {
      params: Promise.resolve({ id: "n1" }),
    });
    expect(okGet.status).toBe(200);
    expect(mockStore.getNovelChatState).toHaveBeenCalledWith("u1", "n1", "s1");

    mockStore.createNovelChatSession.mockResolvedValueOnce({
      id: "s2",
      title: "New Chat",
      updatedAt: "2026-12-04T10:00:00.000Z",
    });
    const okPost = await POST(
      new Request("http://localhost/api/novels/n1/ai-chat", { method: "POST", body: "{}" }),
      { params: Promise.resolve({ id: "n1" }) }
    );
    expect(okPost.status).toBe(201);

    mockStore.renameNovelChatSession.mockResolvedValueOnce({
      id: "s2",
      title: "Act 2",
      updatedAt: "2026-12-04T10:00:00.000Z",
    });
    const okPatch = await PATCH(
      new Request("http://localhost/api/novels/n1/ai-chat", {
        method: "PATCH",
        body: JSON.stringify({ sessionId: "s2", title: "Act 2" }),
      }),
      { params: Promise.resolve({ id: "n1" }) }
    );
    expect(okPatch.status).toBe(200);

    mockStore.deleteNovelChatSession.mockResolvedValueOnce(true);
    const okDelSession = await DELETE(
      new Request("http://localhost/api/novels/n1/ai-chat?sessionId=s2", { method: "DELETE" }),
      { params: Promise.resolve({ id: "n1" }) }
    );
    expect(okDelSession.status).toBe(200);
    expect(mockStore.deleteNovelChatSession).toHaveBeenCalledWith("u1", "n1", "s2");
  });
});
