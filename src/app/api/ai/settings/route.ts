import { NextResponse } from "next/server";
import { jsonError, jsonOk, requireUser } from "@/lib/api-helpers";
import { withRequestLogging } from "@/lib/logger";
import {
  clearUserAiSettings,
  getUserAiSettingsView,
  upsertUserAiSettings,
} from "@/lib/user-ai-settings";

export const GET = withRequestLogging(async (request: Request) => {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;

  const settings = await getUserAiSettingsView(auth.userId);
  return jsonOk({ settings });
});

export const PUT = withRequestLogging(async (request: Request) => {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return jsonError("Invalid JSON body", 400);
  }

  const result = await upsertUserAiSettings(auth.userId, {
    apiKey: (body as { apiKey?: unknown }).apiKey,
    model: (body as { model?: unknown }).model,
    clearKey: (body as { clearKey?: unknown }).clearKey,
  });

  if (!result.ok) {
    return jsonError(result.error, result.status);
  }

  return jsonOk({ settings: result.settings });
});

export const DELETE = withRequestLogging(async (request: Request) => {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;

  const settings = await clearUserAiSettings(auth.userId);
  return jsonOk({ settings });
});
