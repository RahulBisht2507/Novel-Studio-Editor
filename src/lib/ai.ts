import { prisma } from "./prisma";
import { stripHtmlToPlainText } from "./markdown";
import { searchNovelEmbeddings, syncStaleNovelEmbeddings } from "./embeddings";
import { resolveUserGeminiConfig } from "./user-ai-settings";

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface RetrievedContextExcerpt {
  sourceType: string;
  sourceTitle: string;
  content: string;
  similarity: number;
}

export interface NovelChatContext {
  novelTitle: string;
  novelSynopsis: string;
  chapterTitle?: string;
  chapterExcerpt?: string;
  loreSummary?: string;
  retrievedExcerpts?: RetrievedContextExcerpt[];
}

export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
export const MAX_HISTORY_MESSAGES = 12;
export const MAX_MESSAGE_CHARS = 4000;
export const RATE_LIMIT_PER_MINUTE = 10;
export const RATE_LIMIT_PER_DAY = 50;

const userRequestTimestamps = new Map<string, number[]>();

export function checkAiRateLimit(
  userId: string,
  now = Date.now()
): { allowed: true } | { allowed: false; retryAfterSeconds: number; reason: string } {
  const oneDayAgo = now - 24 * 60 * 60 * 1000;
  const oneMinuteAgo = now - 60 * 1000;

  const history = (userRequestTimestamps.get(userId) ?? []).filter((ts) => ts > oneDayAgo);
  userRequestTimestamps.set(userId, history);

  const recentMinute = history.filter((ts) => ts > oneMinuteAgo);
  if (recentMinute.length >= RATE_LIMIT_PER_MINUTE) {
    const oldestInMinute = recentMinute[0];
    const retryAfterSeconds = Math.max(1, Math.ceil((oldestInMinute + 60_000 - now) / 1000));
    return {
      allowed: false,
      retryAfterSeconds,
      reason: `Too many AI requests. Please wait ${retryAfterSeconds}s (free-tier protection).`,
    };
  }

  if (history.length >= RATE_LIMIT_PER_DAY) {
    return {
      allowed: false,
      retryAfterSeconds: 3600,
      reason: `Daily limit of ${RATE_LIMIT_PER_DAY} AI messages reached. Try again tomorrow.`,
    };
  }

  history.push(now);
  userRequestTimestamps.set(userId, history);
  return { allowed: true };
}

export function resetAiRateLimits(): void {
  userRequestTimestamps.clear();
}

function truncateText(text: string, maxChars: number): string {
  const clean = text.trim();
  if (clean.length <= maxChars) return clean;
  return `${clean.slice(0, maxChars)}…`;
}

export async function loadNovelChatContext(
  userId: string,
  novelId?: string,
  chapterId?: string,
  userQuery?: string
): Promise<NovelChatContext | null> {
  if (!novelId) return null;

  const novel = await prisma.novel.findFirst({
    where: { id: novelId, userId },
    select: {
      title: true,
      synopsis: true,
      loreEntries: {
        orderBy: [{ type: "asc" }, { orderIndex: "asc" }],
        take: 12,
        select: { type: true, title: true, content: true },
      },
      chapters: chapterId
        ? {
            where: { id: chapterId },
            take: 1,
            select: { title: true, content: true },
          }
        : undefined,
    },
  });

  if (!novel) return null;

  const activeChapter = novel.chapters?.[0];
  const chapterText = activeChapter ? stripHtmlToPlainText(activeChapter.content) : "";

  const loreLines = novel.loreEntries
    .filter((entry) => entry.content.trim().length > 0)
    .map((entry) => {
      const label = entry.type === "CHARACTER" ? "Character" : "Story Bible";
      return `[${label}] ${entry.title}: ${truncateText(entry.content, 350)}`;
    });

  let retrievedExcerpts: Awaited<ReturnType<typeof searchNovelEmbeddings>> = [];
  if (userQuery?.trim()) {
    await syncStaleNovelEmbeddings(userId, novelId).catch(() => {});
    retrievedExcerpts = await searchNovelEmbeddings(novelId, userQuery, {
      limit: 6,
      userId,
    }).catch(() => []);
  }

  return {
    novelTitle: novel.title,
    novelSynopsis: truncateText(novel.synopsis, 800),
    chapterTitle: activeChapter?.title,
    chapterExcerpt: chapterText ? truncateText(chapterText, 5000) : undefined,
    loreSummary: loreLines.length > 0 ? truncateText(loreLines.join("\n"), 3500) : undefined,
    retrievedExcerpts:
      retrievedExcerpts.length > 0
        ? retrievedExcerpts.map((item) => ({
            sourceType: item.sourceType,
            sourceTitle: item.sourceTitle,
            content: truncateText(item.content, 900),
            similarity: item.similarity,
          }))
        : undefined,
  };
}

export function buildNovelSystemPrompt(context: NovelChatContext | null): string {
  const base = [
    "You are Novel Studio's AI Writing Assistant.",
    "Help the author with plotting, scene ideas, character voice, dialogue, pacing, worldbuilding, and prose editing.",
    "Be concise, constructive, and faithful to the author's tone and established lore.",
  ];

  if (!context) {
    return base.join(" ");
  }

  const sections = [base.join(" "), `\nNovel Title: ${context.novelTitle}`];
  if (context.novelSynopsis) {
    sections.push(`Synopsis:\n${context.novelSynopsis}`);
  }
  if (context.loreSummary) {
    sections.push(`Story Bible & Characters:\n${context.loreSummary}`);
  }
  if (context.retrievedExcerpts && context.retrievedExcerpts.length > 0) {
    const formatted = context.retrievedExcerpts
      .map((item) => `[${item.sourceType}: ${item.sourceTitle}]\n${item.content}`)
      .join("\n\n---\n\n");
    sections.push(`Relevant Excerpts from Novel & Lore (Semantic Search):\n${formatted}`);
  }
  if (context.chapterTitle) {
    sections.push(
      `Active Chapter (${context.chapterTitle}):\n${context.chapterExcerpt || "(Chapter is currently empty)"}`
    );
  }

  return sections.join("\n\n");
}

export function normalizeChatMessages(raw: unknown): ChatMessage[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;

  const cleaned: ChatMessage[] = [];
  for (const item of raw.slice(-MAX_HISTORY_MESSAGES)) {
    if (!item || typeof item !== "object") continue;
    const role = (item as { role?: unknown }).role;
    const content = (item as { content?: unknown }).content;
    if ((role !== "user" && role !== "assistant") || typeof content !== "string") {
      continue;
    }
    const trimmed = content.trim();
    if (!trimmed) continue;
    cleaned.push({
      role,
      content: trimmed.slice(0, MAX_MESSAGE_CHARS),
    });
  }

  if (cleaned.length === 0 || cleaned[cleaned.length - 1].role !== "user") {
    return null;
  }

  return cleaned;
}

export type GeminiReplyResult =
  | { ok: true; reply: string; model: string }
  | { ok: false; error: string; status: number };

export type GeminiStreamResult =
  | { ok: true; stream: ReadableStream<Uint8Array>; model: string }
  | { ok: false; error: string; status: number };

async function getGeminiConfig(userId?: string): Promise<
  | { ok: true; apiKey: string; model: string }
  | { ok: false; error: string; status: number }
> {
  const resolved = await resolveUserGeminiConfig(userId);
  if (!resolved) {
    return {
      ok: false,
      error:
        process.env.NODE_ENV === "production"
          ? "AI assistant is not configured. Add your personal Gemini API key in AI Key Settings."
          : "GEMINI_API_KEY is not set in .env. Add a key in .env or in AI Key Settings from Google AI Studio (aistudio.google.com).",
      status: 503,
    };
  }
  return { ok: true, apiKey: resolved.apiKey, model: resolved.model };
}

function buildGeminiRequestBody(messages: ChatMessage[], context: NovelChatContext | null): string {
  return JSON.stringify({
    systemInstruction: {
      parts: [{ text: buildNovelSystemPrompt(context) }],
    },
    contents: messages.map((msg) => ({
      role: msg.role === "assistant" ? "model" : "user",
      parts: [{ text: msg.content }],
    })),
    generationConfig: {
      temperature: 0.8,
      maxOutputTokens: 1024,
    },
  });
}

function extractGeminiText(payload: unknown): string {
  const candidates = (payload as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> } | null)
    ?.candidates;
  const parts = candidates?.[0]?.content?.parts ?? [];
  return parts.map((part) => (typeof part.text === "string" ? part.text : "")).join("");
}

export async function generateGeminiReply(
  messages: ChatMessage[],
  context: NovelChatContext | null,
  userId?: string
): Promise<GeminiReplyResult> {
  const cfg = await getGeminiConfig(userId);
  if (!cfg.ok) return cfg;

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    cfg.model
  )}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;

  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: buildGeminiRequestBody(messages, context),
  });

  if (response.status === 429) {
    return {
      ok: false,
      error: "Gemini free-tier rate limit reached. Please wait a moment and try again.",
      status: 429,
    };
  }

  const payload = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;

  if (!response.ok) {
    const detail = payload?.error?.message || `Gemini API error (${response.status})`;
    return {
      ok: false,
      error: detail,
      status: response.status >= 500 ? 502 : response.status,
    };
  }

  const reply = extractGeminiText(payload).trim();
  if (!reply) {
    return {
      ok: false,
      error: "The AI assistant returned an empty response. Please try rephrasing.",
      status: 502,
    };
  }

  return { ok: true, reply, model: cfg.model };
}

export async function streamGeminiReply(
  messages: ChatMessage[],
  context: NovelChatContext | null,
  signal?: AbortSignal,
  onComplete?: (fullReply: string) => Record<string, unknown> | void | Promise<Record<string, unknown> | void>,
  userId?: string
): Promise<GeminiStreamResult> {
  const cfg = await getGeminiConfig(userId);
  if (!cfg.ok) return cfg;

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    cfg.model
  )}:streamGenerateContent?alt=sse&key=${encodeURIComponent(cfg.apiKey)}`;

  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: buildGeminiRequestBody(messages, context),
    signal,
  });

  if (response.status === 429) {
    return {
      ok: false,
      error: "Gemini free-tier rate limit reached. Please wait a moment and try again.",
      status: 429,
    };
  }

  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
    const detail = payload?.error?.message || `Gemini API error (${response.status})`;
    return {
      ok: false,
      error: detail,
      status: response.status >= 500 ? 502 : response.status,
    };
  }

  if (!response.body) {
    return {
      ok: false,
      error: "Streaming is unavailable from Gemini API.",
      status: 502,
    };
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  const model = cfg.model;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let buffer = "";
      let fullReply = "";
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";

          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line.startsWith("data:")) continue;
            const jsonText = line.slice(5).trim();
            if (!jsonText || jsonText === "[DONE]") continue;
            try {
              const parsed = JSON.parse(jsonText);
              const delta = extractGeminiText(parsed);
              if (delta) {
                fullReply += delta;
                controller.enqueue(encoder.encode(`data: ${JSON.stringify({ delta })}\n\n`));
              }
            } catch {
              // Ignore partial or non-JSON SSE lines
            }
          }
        }
        let extraMeta: Record<string, unknown> = {};
        if (onComplete && fullReply.trim()) {
          const result = await onComplete(fullReply.trim());
          if (result && typeof result === "object") {
            extraMeta = result;
          }
        }
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify({ done: true, model, ...extraMeta })}\n\n`)
        );
        controller.close();
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") {
          controller.close();
          return;
        }
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify({ error: "Stream interrupted." })}\n\n`)
        );
        controller.close();
      }
    },
    cancel() {
      void reader.cancel();
    },
  });

  return { ok: true, stream, model };
}
