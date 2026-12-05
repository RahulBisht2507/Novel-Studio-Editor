import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: {
    novel: { findFirst: vi.fn() },
    $queryRaw: vi.fn(),
    $executeRaw: vi.fn(),
  },
}));

vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));

import {
  chunkText,
  formatVectorLiteral,
  generateEmbedding,
  hashChunkContent,
  reindexNovelEmbeddings,
  searchNovelEmbeddings,
  syncStaleNovelEmbeddings,
  upsertSourceEmbeddings,
} from "@/lib/embeddings";

describe("embeddings service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("chunks long text into bounded overlapping pieces", () => {
    expect(chunkText("")).toEqual([]);
    expect(chunkText("Short paragraph.")).toEqual(["Short paragraph."]);

    const para1 = "A".repeat(700);
    const para2 = "B".repeat(700);
    const chunks = chunkText(`${para1}\n\n${para2}`, 900, 100);
    expect(chunks.length).toBeGreaterThanOrEqual(2);
    expect(chunks[0]).toContain("A");
    expect(chunks[chunks.length - 1]).toContain("B");
  });

  it("formats vector literals and hashes content deterministically", () => {
    expect(formatVectorLiteral([0.1, -0.25, Number.NaN])).toBe("[0.1,-0.25,0]");
    expect(hashChunkContent("hello")).toBe(hashChunkContent("hello"));
    expect(hashChunkContent("hello")).not.toBe(hashChunkContent("world"));
  });

  it("returns null when GEMINI_API_KEY is missing and parses Gemini embedContent response", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    expect(await generateEmbedding("Elena entered the hall.", "RETRIEVAL_DOCUMENT")).toBeNull();

    vi.stubEnv("GEMINI_API_KEY", "test-key");
    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ embedding: { values: [0.12, 0.34, -0.56] } }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const vec = await generateEmbedding("Elena entered the hall.", "RETRIEVAL_DOCUMENT", "Chapter 1");
    expect(vec).toEqual([0.12, 0.34, -0.56]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("gemini-embedding-001:embedContent");
    expect(JSON.parse(String(init.body))).toMatchObject({
      taskType: "RETRIEVAL_DOCUMENT",
      outputDimensionality: 768,
      title: "Chapter 1",
    });
  });

  it("skips unchanged chunks and upserts changed chunks", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    const existingText = "The clocktower chimed at midnight.";
    mockPrisma.$queryRaw.mockResolvedValueOnce([
      { chunk_index: 0, content_hash: hashChunkContent(existingText) },
    ]);
    mockPrisma.$executeRaw.mockResolvedValue(1);

    const unchanged = await upsertSourceEmbeddings({
      novelId: "n1",
      sourceType: "CHAPTER",
      sourceId: "c1",
      sourceTitle: "Chapter 1",
      rawContent: `<p>${existingText}</p>`,
      isHtml: true,
    });
    expect(unchanged).toEqual({ indexed: 0, skipped: 1, deleted: 0 });

    mockPrisma.$queryRaw.mockResolvedValueOnce([]);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ embedding: { values: [0.5, 0.25] } }),
      })
    );

    const inserted = await upsertSourceEmbeddings({
      novelId: "n1",
      sourceType: "LORE",
      sourceId: "l1",
      sourceTitle: "[Character] Elena",
      rawContent: "Elena is a watchmaker from Oakhaven.",
    });
    expect(inserted).toEqual({ indexed: 1, skipped: 0, deleted: 0 });
    expect(mockPrisma.$executeRaw).toHaveBeenCalled();
  });

  it("searches pgvector embeddings and filters by minSimilarity", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ embedding: { values: [0.1, 0.2, 0.3] } }),
      })
    );
    mockPrisma.$queryRaw.mockResolvedValueOnce([
      {
        id: "e1",
        source_type: "CHAPTER",
        source_id: "c2",
        source_title: "Chapter 2",
        chunk_index: 0,
        content: "Elena hid the brass key inside the pendulum.",
        similarity: 0.86,
      },
      {
        id: "e2",
        source_type: "LORE",
        source_id: "l4",
        source_title: "[Story Bible] Weather",
        chunk_index: 0,
        content: "Winters are mild.",
        similarity: 0.2,
      },
    ]);

    const hits = await searchNovelEmbeddings("n1", "Where did Elena hide the key?");
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({
      sourceType: "CHAPTER",
      sourceTitle: "Chapter 2",
      similarity: 0.86,
    });
  });

  it("reindexes synopsis, chapters, and lore for an owned novel", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    mockPrisma.novel.findFirst.mockResolvedValueOnce({
      id: "n1",
      title: "Clockwork Dawn",
      synopsis: "A merchant trades in hours.",
      chapters: [{ id: "c1", title: "Chapter 1", content: "<p>Tick tock.</p>" }],
      loreEntries: [{ id: "l1", type: "CHARACTER", title: "Elena", content: "Watchmaker." }],
    });
    mockPrisma.$queryRaw.mockResolvedValue([]);

    const summary = await reindexNovelEmbeddings("u1", "n1");
    expect(summary).toMatchObject({
      novelId: "n1",
      sourcesProcessed: 3,
    });
  });

  it("syncs only stale or unindexed sources in syncStaleNovelEmbeddings", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    const older = new Date("2026-12-01T10:00:00.000Z");
    const same = new Date("2026-12-02T10:00:00.000Z");
    const newer = new Date("2026-12-03T10:00:00.000Z");

    mockPrisma.novel.findFirst.mockResolvedValueOnce({
      id: "n1",
      title: "Clockwork Dawn",
      synopsis: "A merchant trades in hours.",
      updatedAt: same,
      chapters: [{ id: "c1", title: "Chapter 1", content: "<p>Tick tock.</p>", updatedAt: newer }],
      loreEntries: [{ id: "l1", type: "CHARACTER", title: "Elena", content: "Watchmaker.", updatedAt: same }],
    });

    // First $queryRaw call: GROUP BY source_type, source_id
    mockPrisma.$queryRaw
      .mockResolvedValueOnce([
        { source_type: "SYNOPSIS", source_id: "n1", last_updated: same },
        { source_type: "CHAPTER", source_id: "c1", last_updated: older },
        { source_type: "LORE", source_id: "l1", last_updated: same },
      ])
      // Second $queryRaw call: existing chunk hashes for stale chapter c1
      .mockResolvedValueOnce([]);

    mockPrisma.$executeRaw.mockResolvedValue(1);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ embedding: { values: [0.4, 0.5] } }),
      })
    );

    const summary = await syncStaleNovelEmbeddings("u1", "n1");
    expect(summary).toEqual({
      novelId: "n1",
      sourcesProcessed: 1,
      indexed: 1,
      skipped: 0,
      deleted: 0,
    });
  });
});
