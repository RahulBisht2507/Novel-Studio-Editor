import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";

const { mockRequireUser, mockAi, mockAiChat } = vi.hoisted(() => ({
  mockRequireUser: vi.fn(),
  mockAi: {
    normalizeChatMessages: vi.fn(),
    checkAiRateLimit: vi.fn(),
    loadNovelChatContext: vi.fn(),
    generateGeminiReply: vi.fn(),
    streamGeminiReply: vi.fn(),
  },
  mockAiChat: {
    appendNovelChatMessages: vi.fn().mockResolvedValue({
      id: "s1",
      title: "Help",
      updatedAt: "2026-12-04T10:00:00.000Z",
    }),
  },
}));

vi.mock("@/lib/api-helpers", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api-helpers")>("@/lib/api-helpers");
  return { ...actual, requireUser: mockRequireUser };
});
vi.mock("@/lib/ai", () => mockAi);
vi.mock("@/lib/ai-chat", () => mockAiChat);

import { POST } from "@/app/api/ai/chat/route";

describe("POST /api/ai/chat", () => {
  beforeEach(() => vi.clearAllMocks());

  it("handles auth, validation, rate limit, and Gemini reply", async () => {
    mockRequireUser.mockResolvedValueOnce(NextResponse.json({ error: "Unauthorized" }, { status: 401 }));
    const unauth = await POST(
      new Request("http://localhost/api/ai/chat", { method: "POST", body: JSON.stringify({}) })
    );
    expect(unauth.status).toBe(401);

    mockRequireUser.mockResolvedValue({ userId: "u1", email: "a@b.com", name: "Al" });
    mockAi.normalizeChatMessages.mockReturnValueOnce(null);
    const bad = await POST(
      new Request("http://localhost/api/ai/chat", { method: "POST", body: JSON.stringify({ messages: [] }) })
    );
    expect(bad.status).toBe(400);

    mockAi.normalizeChatMessages.mockReturnValue([{ role: "user", content: "Help" }]);
    mockAi.checkAiRateLimit.mockReturnValueOnce({
      allowed: false,
      retryAfterSeconds: 30,
      reason: "Too many AI requests",
    });
    const limited = await POST(
      new Request("http://localhost/api/ai/chat", {
        method: "POST",
        body: JSON.stringify({ messages: [{ role: "user", content: "Help" }] }),
      })
    );
    expect(limited.status).toBe(429);

    mockAi.checkAiRateLimit.mockReturnValue({ allowed: true });
    mockAi.loadNovelChatContext.mockResolvedValue({ novelTitle: "My Novel", novelSynopsis: "" });
    mockAi.generateGeminiReply.mockResolvedValue({
      ok: true,
      reply: "Here is a scene idea.",
      model: "gemini-3.5-flash-lite",
    });

    const ok = await POST(
      new Request("http://localhost/api/ai/chat", {
        method: "POST",
        body: JSON.stringify({
          novelId: "n1",
          chapterId: "c1",
          messages: [{ role: "user", content: "Help" }],
        }),
      })
    );
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({
      reply: "Here is a scene idea.",
      model: "gemini-3.5-flash-lite",
      session: { id: "s1", title: "Help", updatedAt: "2026-12-04T10:00:00.000Z" },
    });

    mockAi.streamGeminiReply.mockResolvedValue({
      ok: true,
      model: "gemini-3.5-flash-lite",
      stream: new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('data: {"delta":"Hi"}\n\n'));
          controller.close();
        },
      }),
    });
    const streamed = await POST(
      new Request("http://localhost/api/ai/chat", {
        method: "POST",
        body: JSON.stringify({
          stream: true,
          messages: [{ role: "user", content: "Stream please" }],
        }),
      })
    );
    expect(streamed.status).toBe(200);
    expect(streamed.headers.get("Content-Type")).toContain("text/event-stream");
  });
});
