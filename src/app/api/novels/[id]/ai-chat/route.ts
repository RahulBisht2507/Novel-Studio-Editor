import { NextResponse } from "next/server";
import { jsonError, jsonOk, requireUser } from "@/lib/api-helpers";
import {
  clearNovelChatMessages,
  createNovelChatSession,
  deleteNovelChatSession,
  getNovelChatState,
  renameNovelChatSession,
} from "@/lib/ai-chat";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireUser(request);
    if (auth instanceof NextResponse) return auth;

    const { id } = await params;
    const url = new URL(request.url);
    const sessionId = url.searchParams.get("sessionId")?.trim() || undefined;

    const state = await getNovelChatState(auth.userId, id, sessionId);
    if (!state) {
      return jsonError("Novel not found", 404);
    }

    return jsonOk(state);
  } catch (err) {
    console.error("Get AI chat state error:", err);
    return jsonError("Failed to load chat history", 500);
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireUser(request);
    if (auth instanceof NextResponse) return auth;

    const { id } = await params;
    const body = (await request.json().catch(() => ({}))) as { title?: unknown };
    const title = typeof body.title === "string" ? body.title : undefined;

    const session = await createNovelChatSession(auth.userId, id, title);
    if (!session) {
      return jsonError("Novel not found", 404);
    }

    return jsonOk({ session }, 201);
  } catch (err) {
    console.error("Create AI chat session error:", err);
    return jsonError("Failed to create chat thread", 500);
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireUser(request);
    if (auth instanceof NextResponse) return auth;

    const { id } = await params;
    const body = (await request.json().catch(() => ({}))) as {
      sessionId?: unknown;
      title?: unknown;
    };
    const sessionId = typeof body.sessionId === "string" ? body.sessionId.trim() : "";
    const title = typeof body.title === "string" ? body.title.trim() : "";

    if (!sessionId || !title) {
      return jsonError("sessionId and title are required", 400);
    }

    const session = await renameNovelChatSession(auth.userId, id, sessionId, title);
    if (!session) {
      return jsonError("Chat thread not found", 404);
    }

    return jsonOk({ session });
  } catch (err) {
    console.error("Rename AI chat session error:", err);
    return jsonError("Failed to rename chat thread", 500);
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireUser(request);
    if (auth instanceof NextResponse) return auth;

    const { id } = await params;
    const url = new URL(request.url);
    const sessionId = url.searchParams.get("sessionId")?.trim() || undefined;

    if (sessionId) {
      const deleted = await deleteNovelChatSession(auth.userId, id, sessionId);
      if (!deleted) {
        return jsonError("Chat thread not found", 404);
      }
      return jsonOk({ ok: true });
    }

    const cleared = await clearNovelChatMessages(auth.userId, id);
    if (!cleared) {
      return jsonError("Novel not found", 404);
    }

    return jsonOk({ ok: true });
  } catch (err) {
    console.error("Delete AI chat history error:", err);
    return jsonError("Failed to delete chat history", 500);
  }
}
