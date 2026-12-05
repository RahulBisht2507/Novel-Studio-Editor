import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { mockPrisma, mockSearchNovelEmbeddings, mockSyncStaleNovelEmbeddings } = vi.hoisted(() => ({
  mockPrisma: {
    novel: { findFirst: vi.fn() },
  },
  mockSearchNovelEmbeddings: vi.fn().mockResolvedValue([]),
  mockSyncStaleNovelEmbeddings: vi.fn().mockResolvedValue(null),
}));

vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/embeddings", () => ({
  searchNovelEmbeddings: mockSearchNovelEmbeddings,
  syncStaleNovelEmbeddings: mockSyncStaleNovelEmbeddings,
}));

import {
  buildNovelSystemPrompt,
  checkAiRateLimit,
  generateGeminiReply,
  loadNovelChatContext,
  normalizeChatMessages,
  RATE_LIMIT_PER_MINUTE,
  resetAiRateLimits,
  streamGeminiReply,
} from "@/lib/ai";

describe("ai service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetAiRateLimits();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("normalizes chat messages and requires trailing user message", () => {
    expect(normalizeChatMessages([])).toBeNull();
    expect(normalizeChatMessages([{ role: "assistant", content: "Hi" }])).toBeNull();
    expect(
      normalizeChatMessages([
        { role: "user", content: "  Hello  " },
        { role: "assistant", content: "Hi!" },
        { role: "user", content: "Help with chapter 1" },
      ])
    ).toEqual([
      { role: "user", content: "Hello" },
      { role: "assistant", content: "Hi!" },
      { role: "user", content: "Help with chapter 1" },
    ]);
  });

  it("enforces per-minute rate limit", () => {
    const base = 1_700_000_000_000;
    for (let i = 0; i < RATE_LIMIT_PER_MINUTE; i++) {
      expect(checkAiRateLimit("u1", base + i * 100)).toEqual({ allowed: true });
    }
    const blocked = checkAiRateLimit("u1", base + 5000);
    expect(blocked.allowed).toBe(false);
  });

  it("loads novel context and builds system prompt", async () => {
    mockPrisma.novel.findFirst.mockResolvedValue({
      title: "Clockwork Dawn",
      synopsis: "A time-traveling merchant.",
      loreEntries: [{ type: "CHARACTER", title: "Elena", content: "Clever watchmaker." }],
      chapters: [{ title: "Chapter 1", content: "<p>The clock struck midnight.</p>" }],
    });

    mockSearchNovelEmbeddings.mockResolvedValueOnce([
      {
        id: "e1",
        sourceType: "CHAPTER",
        sourceId: "c2",
        sourceTitle: "Chapter 2",
        chunkIndex: 0,
        content: "Elena hid the brass key under the floorboards.",
        similarity: 0.91,
      },
    ]);

    const ctx = await loadNovelChatContext("u1", "n1", "c1", "Where is the brass key?");
    expect(mockSyncStaleNovelEmbeddings).toHaveBeenCalledWith("u1", "n1");
    expect(ctx?.novelTitle).toBe("Clockwork Dawn");
    expect(ctx?.chapterExcerpt).toContain("The clock struck midnight.");
    expect(ctx?.retrievedExcerpts).toHaveLength(1);

    const prompt = buildNovelSystemPrompt(ctx);
    expect(prompt).toContain("Clockwork Dawn");
    expect(prompt).toContain("[Character] Elena");
    expect(prompt).toContain("Relevant Excerpts from Novel & Lore (Semantic Search):");
    expect(prompt).toContain("Elena hid the brass key under the floorboards.");
    expect(prompt).toContain("Active Chapter (Chapter 1)");
  });

  it("returns 503 when GEMINI_API_KEY is missing and handles Gemini responses", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    const missing = await generateGeminiReply([{ role: "user", content: "Hi" }], null);
    expect(missing).toMatchObject({ ok: false, status: 503 });

    vi.stubEnv("GEMINI_API_KEY", "test-key");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce({ ok: false, status: 429, json: async () => ({}) })
    );
    const limited = await generateGeminiReply([{ role: "user", content: "Hi" }], null);
    expect(limited).toMatchObject({ ok: false, status: 429 });

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: "Try opening with tension." }] } }],
        }),
      })
    );
    const ok = await generateGeminiReply([{ role: "user", content: "Opening tips?" }], null);
    expect(ok).toEqual({
      ok: true,
      reply: "Try opening with tension.",
      model: "gemini-3.5-flash-lite",
    });
  });

  it("streams SSE deltas from Gemini streamGenerateContent", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    const encoder = new TextEncoder();
    const bodyStream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          encoder.encode('data: {"candidates":[{"content":{"parts":[{"text":"Hello "}]}}]}\n\n')
        );
        controller.enqueue(
          encoder.encode('data: {"candidates":[{"content":{"parts":[{"text":"writer!"}]}}]}\n\n')
        );
        controller.close();
      },
    });

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce({ ok: true, status: 200, body: bodyStream })
    );

    const res = await streamGeminiReply([{ role: "user", content: "Hi" }], null);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const reader = res.stream.getReader();
    const decoder = new TextDecoder();
    let output = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      output += decoder.decode(value, { stream: true });
    }

    expect(output).toContain('"delta":"Hello "');
    expect(output).toContain('"delta":"writer!"');
    expect(output).toContain('"done":true');
  });
});
