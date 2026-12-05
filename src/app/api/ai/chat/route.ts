import { NextResponse } from "next/server";
import { jsonError, jsonOk, requireUser } from "@/lib/api-helpers";
import {
  checkAiRateLimit,
  generateGeminiReply,
  loadNovelChatContext,
  normalizeChatMessages,
  streamGeminiReply,
} from "@/lib/ai";
import { appendNovelChatMessages } from "@/lib/ai-chat";
import { withRequestLogging } from "@/lib/logger";

export const POST = withRequestLogging(async (request: Request) => {
  const auth = await requireUser(request);
    if (auth instanceof NextResponse) return auth;

    const body = await request.json();
    const messages = normalizeChatMessages(body.messages);
    if (!messages) {
      return jsonError("A non-empty chat message is required", 400);
    }

    const rate = checkAiRateLimit(auth.userId);
    if (!rate.allowed) {
      return jsonError(rate.reason, 429);
    }

    const novelId = typeof body.novelId === "string" ? body.novelId.trim() : undefined;
    const chapterId = typeof body.chapterId === "string" ? body.chapterId.trim() : undefined;
    const sessionId = typeof body.sessionId === "string" ? body.sessionId.trim() : undefined;
    const includeContext = body.includeContext !== false;
    const stream = body.stream === true;
    const shouldPersist = Boolean(novelId) && body.persist !== false;
    const isRegenerate = body.isRegenerate === true;
    const latestUserMessage = messages[messages.length - 1];

    const persistExchange = async (assistantReply: string) => {
      if (!shouldPersist || !novelId) return undefined;
      const entries = isRegenerate
        ? [{ role: "assistant" as const, content: assistantReply }]
        : [latestUserMessage, { role: "assistant" as const, content: assistantReply }];
      const session = await appendNovelChatMessages(auth.userId, novelId, entries, {
        sessionId,
        replaceLastAssistant: isRegenerate,
      });
      return session ? { session } : undefined;
    };

    const context = includeContext
      ? await loadNovelChatContext(auth.userId, novelId, chapterId, latestUserMessage.content)
      : null;

    if (stream) {
      const result = await streamGeminiReply(
        messages,
        context,
        request.signal,
        persistExchange,
        auth.userId
      );
      if (!result.ok) {
        return jsonError(result.error, result.status);
      }
      return new Response(result.stream, {
        status: 200,
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
        },
      });
    }

    const result = await generateGeminiReply(messages, context, auth.userId);
    if (!result.ok) {
      return jsonError(result.error, result.status);
    }

    const persisted = await persistExchange(result.reply);

  return jsonOk({ reply: result.reply, model: result.model, ...(persisted ?? {}) });
});
