import { NextResponse } from "next/server";
import { jsonError, jsonOk, requireUser } from "@/lib/api-helpers";
import { clearNovelChatMessages, getNovelChatMessages } from "@/lib/ai-chat";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireUser(request);
    if (auth instanceof NextResponse) return auth;

    const { id } = await params;
    const messages = await getNovelChatMessages(auth.userId, id);
    if (messages === null) {
      return jsonError("Novel not found", 404);
    }

    return jsonOk({ messages });
  } catch (err) {
    console.error("Get AI chat history error:", err);
    return jsonError("Failed to load chat history", 500);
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
    const cleared = await clearNovelChatMessages(auth.userId, id);
    if (!cleared) {
      return jsonError("Novel not found", 404);
    }

    return jsonOk({ ok: true });
  } catch (err) {
    console.error("Clear AI chat history error:", err);
    return jsonError("Failed to clear chat history", 500);
  }
}
