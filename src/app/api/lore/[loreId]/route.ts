import { NextResponse } from "next/server";
import { jsonError, jsonOk, requireUser } from "@/lib/api-helpers";
import { withRequestLogging } from "@/lib/logger";
import { deleteOwnedLore, getOwnedLore, updateOwnedLore } from "@/lib/lore";

type Ctx = { params: Promise<{ loreId: string }> };

export const GET = withRequestLogging(async (request: Request, context: Ctx) => {
  const userOrRes = await requireUser(request);
  if (userOrRes instanceof NextResponse) return userOrRes;
  const { loreId } = await context.params;

  const entry = await getOwnedLore(userOrRes.userId, loreId);
  if (!entry) return jsonError("Lore entry not found", 404);

  return jsonOk({ entry });
});

export const PATCH = withRequestLogging(async (request: Request, context: Ctx) => {
  const userOrRes = await requireUser(request);
  if (userOrRes instanceof NextResponse) return userOrRes;
  const { loreId } = await context.params;

  const body = await request.json();
  const entry = await updateOwnedLore(userOrRes.userId, loreId, body);
  if (!entry) return jsonError("Lore entry not found", 404);

  return jsonOk({ entry });
});

export const DELETE = withRequestLogging(async (request: Request, context: Ctx) => {
  const userOrRes = await requireUser(request);
  if (userOrRes instanceof NextResponse) return userOrRes;
  const { loreId } = await context.params;

  const deleted = await deleteOwnedLore(userOrRes.userId, loreId);
  if (!deleted) return jsonError("Lore entry not found", 404);

  return jsonOk({ deleted: true });
});
