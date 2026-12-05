import { NextResponse } from "next/server";
import { jsonError, jsonOk, requireUser } from "@/lib/api-helpers";
import { withRequestLogging } from "@/lib/logger";
import { createNovelLore, listNovelLore } from "@/lib/lore";

type Ctx = { params: Promise<{ id: string }> };

export const GET = withRequestLogging(async (request: Request, context: Ctx) => {
  const userOrRes = await requireUser(request);
  if (userOrRes instanceof NextResponse) return userOrRes;
  const { id } = await context.params;

  const { searchParams } = new URL(request.url);
  const loreEntries = await listNovelLore(userOrRes.userId, id, searchParams.get("type"));
  if (!loreEntries) return jsonError("Novel not found", 404);

  return jsonOk({ loreEntries });
});

export const POST = withRequestLogging(async (request: Request, context: Ctx) => {
  const userOrRes = await requireUser(request);
  if (userOrRes instanceof NextResponse) return userOrRes;
  const { id } = await context.params;

  const body = await request.json();
  const result = await createNovelLore(userOrRes.userId, id, body);
  if (!result.ok) {
    return jsonError(result.error, result.status);
  }

  return jsonOk({ entry: result.entry }, 201);
});
