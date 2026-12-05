import { createHash, randomUUID } from "crypto";
import { prisma } from "./prisma";
import { stripHtmlToPlainText } from "./markdown";
import { resolveUserGeminiConfig } from "./user-ai-settings";

export type EmbeddingSourceType = "CHAPTER" | "LORE" | "SYNOPSIS";

export const DEFAULT_EMBEDDING_MODEL = "gemini-embedding-001";
export const EMBEDDING_DIMENSIONS = 768;
export const MAX_CHUNK_CHARS = 1200;
export const CHUNK_OVERLAP_CHARS = 200;
export const DEFAULT_SEARCH_LIMIT = 6;
export const DEFAULT_MIN_SIMILARITY = 0.5;

export interface RetrievedEmbeddingChunk {
  id: string;
  sourceType: EmbeddingSourceType;
  sourceId: string;
  sourceTitle: string;
  chunkIndex: number;
  content: string;
  similarity: number;
}

export interface UpsertEmbeddingsInput {
  novelId: string;
  sourceType: EmbeddingSourceType;
  sourceId: string;
  sourceTitle: string;
  rawContent: string;
  isHtml?: boolean;
  userId?: string;
}

export interface UpsertEmbeddingsResult {
  indexed: number;
  skipped: number;
  deleted: number;
}

export function hashChunkContent(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

export function formatVectorLiteral(values: number[]): string {
  return `[${values.map((v) => (Number.isFinite(v) ? v : 0)).join(",")}]`;
}

export function chunkText(
  rawText: string,
  maxChars = MAX_CHUNK_CHARS,
  overlapChars = CHUNK_OVERLAP_CHARS
): string[] {
  const normalized = rawText.replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (!normalized) return [];
  if (normalized.length <= maxChars) return [normalized];

  const paragraphs = normalized.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const chunks: string[] = [];
  let current = "";

  const pushWithOverlap = (piece: string) => {
    const trimmed = piece.trim();
    if (!trimmed) return;
    chunks.push(trimmed);
  };

  for (const para of paragraphs) {
    if (para.length > maxChars) {
      if (current) {
        pushWithOverlap(current);
        current = "";
      }
      let start = 0;
      const step = Math.max(1, maxChars - overlapChars);
      while (start < para.length) {
        const slice = para.slice(start, start + maxChars).trim();
        if (slice) pushWithOverlap(slice);
        if (start + maxChars >= para.length) break;
        start += step;
      }
      continue;
    }

    const candidate = current ? `${current}\n\n${para}` : para;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      pushWithOverlap(current);
      const overlap = overlapChars > 0 ? current.slice(-overlapChars).trim() : "";
      current = overlap && overlap.length + para.length + 2 <= maxChars ? `${overlap}\n\n${para}` : para;
    }
  }

  if (current) {
    pushWithOverlap(current);
  }

  return chunks;
}

async function getEmbeddingConfig(
  userId?: string
): Promise<{ apiKey: string; model: string } | null> {
  const resolved = await resolveUserGeminiConfig(userId);
  if (!resolved) return null;
  const model = process.env.GEMINI_EMBEDDING_MODEL?.trim() || DEFAULT_EMBEDDING_MODEL;
  return { apiKey: resolved.apiKey, model };
}

export async function generateEmbedding(
  text: string,
  taskType: "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY",
  title?: string,
  userId?: string
): Promise<number[] | null> {
  const cfg = await getEmbeddingConfig(userId);
  if (!cfg) return null;

  const cleanText = text.trim();
  if (!cleanText) return null;

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    cfg.model
  )}:embedContent?key=${encodeURIComponent(cfg.apiKey)}`;

  const body: Record<string, unknown> = {
    content: { parts: [{ text: cleanText }] },
    taskType,
    outputDimensionality: EMBEDDING_DIMENSIONS,
  };
  if (taskType === "RETRIEVAL_DOCUMENT" && title?.trim()) {
    body.title = title.trim().slice(0, 200);
  }

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (!response.ok) return null;

    const payload = (await response.json().catch(() => null)) as {
      embedding?: { values?: unknown };
    } | null;

    const values = payload?.embedding?.values;
    if (!Array.isArray(values) || values.length === 0) return null;

    const parsed = values.filter((v): v is number => typeof v === "number" && Number.isFinite(v));
    if (parsed.length !== values.length) return null;

    return parsed;
  } catch {
    return null;
  }
}

export async function deleteSourceEmbeddings(
  novelId: string,
  sourceType: EmbeddingSourceType,
  sourceId: string
): Promise<number> {
  try {
    const result = await prisma.$executeRaw`
      DELETE FROM novel_embeddings
      WHERE novel_id = ${novelId}
        AND source_type = ${sourceType}::"EmbeddingSourceType"
        AND source_id = ${sourceId}
    `;
    return typeof result === "number" ? result : 0;
  } catch {
    return 0;
  }
}

export async function upsertSourceEmbeddings(
  input: UpsertEmbeddingsInput
): Promise<UpsertEmbeddingsResult> {
  const plainText = input.isHtml ? stripHtmlToPlainText(input.rawContent) : input.rawContent;
  const chunks = chunkText(plainText);

  if (chunks.length === 0) {
    const deleted = await deleteSourceEmbeddings(input.novelId, input.sourceType, input.sourceId);
    return { indexed: 0, skipped: 0, deleted };
  }

  const existingRows = await prisma.$queryRaw<Array<{ chunk_index: number; content_hash: string }>>`
    SELECT chunk_index, content_hash
    FROM novel_embeddings
    WHERE novel_id = ${input.novelId}
      AND source_type = ${input.sourceType}::"EmbeddingSourceType"
      AND source_id = ${input.sourceId}
  `.catch(() => []);

  const existingHashByIndex = new Map<number, string>(
    existingRows.map((row) => [row.chunk_index, row.content_hash])
  );

  let deleted = 0;
  if (existingRows.some((row) => row.chunk_index >= chunks.length)) {
    const res = await prisma.$executeRaw`
      DELETE FROM novel_embeddings
      WHERE novel_id = ${input.novelId}
        AND source_type = ${input.sourceType}::"EmbeddingSourceType"
        AND source_id = ${input.sourceId}
        AND chunk_index >= ${chunks.length}
    `.catch(() => 0);
    deleted = typeof res === "number" ? res : 0;
  }

  let indexed = 0;
  let skipped = 0;

  for (let i = 0; i < chunks.length; i++) {
    const content = chunks[i];
    const contentHash = hashChunkContent(content);
    if (existingHashByIndex.get(i) === contentHash) {
      skipped += 1;
      continue;
    }

    const vector = await generateEmbedding(
      content,
      "RETRIEVAL_DOCUMENT",
      input.sourceTitle,
      input.userId
    );
    if (!vector) continue;

    const vectorLiteral = formatVectorLiteral(vector);
    const id = randomUUID();

    await prisma.$executeRaw`
      INSERT INTO novel_embeddings (
        id, novel_id, source_type, source_id, source_title, chunk_index, content_hash, content, embedding, created_at, updated_at
      )
      VALUES (
        ${id},
        ${input.novelId},
        ${input.sourceType}::"EmbeddingSourceType",
        ${input.sourceId},
        ${input.sourceTitle},
        ${i},
        ${contentHash},
        ${content},
        ${vectorLiteral}::vector,
        NOW(),
        NOW()
      )
      ON CONFLICT (novel_id, source_type, source_id, chunk_index)
      DO UPDATE SET
        source_title = EXCLUDED.source_title,
        content_hash = EXCLUDED.content_hash,
        content = EXCLUDED.content,
        embedding = EXCLUDED.embedding,
        updated_at = NOW()
    `;
    indexed += 1;
  }

  return { indexed, skipped, deleted };
}

export async function searchNovelEmbeddings(
  novelId: string,
  query: string,
  options?: { limit?: number; minSimilarity?: number; userId?: string }
): Promise<RetrievedEmbeddingChunk[]> {
  const limit = Math.min(Math.max(options?.limit ?? DEFAULT_SEARCH_LIMIT, 1), 20);
  const minSimilarity = options?.minSimilarity ?? DEFAULT_MIN_SIMILARITY;

  const queryVector = await generateEmbedding(query, "RETRIEVAL_QUERY", undefined, options?.userId);
  if (!queryVector) return [];

  const vectorLiteral = formatVectorLiteral(queryVector);

  try {
    const rows = await prisma.$queryRaw<
      Array<{
        id: string;
        source_type: EmbeddingSourceType;
        source_id: string;
        source_title: string;
        chunk_index: number;
        content: string;
        similarity: number;
      }>
    >`
      SELECT
        id,
        source_type,
        source_id,
        source_title,
        chunk_index,
        content,
        1 - (embedding <=> ${vectorLiteral}::vector) AS similarity
      FROM novel_embeddings
      WHERE novel_id = ${novelId}
        AND embedding IS NOT NULL
      ORDER BY embedding <=> ${vectorLiteral}::vector
      LIMIT ${limit}
    `;

    return rows
      .filter((row) => Number(row.similarity) >= minSimilarity)
      .map((row) => ({
        id: row.id,
        sourceType: row.source_type,
        sourceId: row.source_id,
        sourceTitle: row.source_title,
        chunkIndex: row.chunk_index,
        content: row.content,
        similarity: Number(row.similarity),
      }));
  } catch {
    return [];
  }
}

async function syncNovelSources(
  userId: string,
  novelId: string,
  onlyStale: boolean
): Promise<{
  novelId: string;
  sourcesProcessed: number;
  indexed: number;
  skipped: number;
  deleted: number;
} | null> {
  if (onlyStale && !(await getEmbeddingConfig(userId))) {
    return { novelId, sourcesProcessed: 0, indexed: 0, skipped: 0, deleted: 0 };
  }

  const novel = await prisma.novel.findFirst({
    where: { id: novelId, userId },
    select: {
      id: true,
      title: true,
      synopsis: true,
      updatedAt: true,
      chapters: {
        orderBy: { orderIndex: "asc" },
        select: { id: true, title: true, content: true, updatedAt: true },
      },
      loreEntries: {
        orderBy: [{ type: "asc" }, { orderIndex: "asc" }],
        select: { id: true, type: true, title: true, content: true, updatedAt: true },
      },
    },
  });

  if (!novel) return null;

  const lastUpdatedBySource = new Map<string, Date>();
  if (onlyStale) {
    const rows = await prisma.$queryRaw<
      Array<{ source_type: EmbeddingSourceType; source_id: string; last_updated: Date }>
    >`
      SELECT source_type, source_id, MAX(updated_at) AS last_updated
      FROM novel_embeddings
      WHERE novel_id = ${novel.id}
      GROUP BY source_type, source_id
    `.catch(() => []);

    for (const row of rows) {
      const parsedDate = row.last_updated instanceof Date ? row.last_updated : new Date(row.last_updated);
      if (!Number.isNaN(parsedDate.getTime())) {
        lastUpdatedBySource.set(`${row.source_type}:${row.source_id}`, parsedDate);
      }
    }
  }

  let sourcesProcessed = 0;
  let indexed = 0;
  let skipped = 0;
  let deleted = 0;

  const tally = (res: UpsertEmbeddingsResult) => {
    sourcesProcessed += 1;
    indexed += res.indexed;
    skipped += res.skipped;
    deleted += res.deleted;
  };

  const sources: Array<UpsertEmbeddingsInput & { sourceUpdatedAt?: Date }> = [
    {
      novelId: novel.id,
      sourceType: "SYNOPSIS",
      sourceId: novel.id,
      sourceTitle: `${novel.title} (Synopsis)`,
      rawContent: novel.synopsis,
      sourceUpdatedAt: novel.updatedAt,
    },
    ...novel.chapters.map((chapter) => ({
      novelId: novel.id,
      sourceType: "CHAPTER" as const,
      sourceId: chapter.id,
      sourceTitle: chapter.title,
      rawContent: chapter.content,
      isHtml: true,
      sourceUpdatedAt: chapter.updatedAt,
    })),
    ...novel.loreEntries.map((entry) => {
      const label = entry.type === "CHARACTER" ? "Character" : "Story Bible";
      return {
        novelId: novel.id,
        sourceType: "LORE" as const,
        sourceId: entry.id,
        sourceTitle: `[${label}] ${entry.title}`,
        rawContent: entry.content,
        sourceUpdatedAt: entry.updatedAt,
      };
    }),
  ];

  for (const source of sources) {
    if (onlyStale) {
      const lastEmbeddedAt = lastUpdatedBySource.get(`${source.sourceType}:${source.sourceId}`);
      if (!lastEmbeddedAt && !source.rawContent.trim()) {
        continue;
      }
      if (
        lastEmbeddedAt &&
        source.sourceUpdatedAt instanceof Date &&
        source.sourceUpdatedAt.getTime() <= lastEmbeddedAt.getTime()
      ) {
        continue;
      }
    }

    tally(await upsertSourceEmbeddings({ ...source, userId }));
  }

  return { novelId: novel.id, sourcesProcessed, indexed, skipped, deleted };
}

export async function syncStaleNovelEmbeddings(userId: string, novelId: string) {
  return syncNovelSources(userId, novelId, true);
}

export async function reindexNovelEmbeddings(userId: string, novelId: string) {
  return syncNovelSources(userId, novelId, false);
}
