import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { jsonError, jsonOk, requireUser } from "@/lib/api-helpers";
import { deleteSourceEmbeddings } from "@/lib/embeddings";

type Ctx = { params: Promise<{ loreId: string }> };

async function getOwnedLore(loreId: string, userId: string) {
  return prisma.loreEntry.findFirst({
    where: { id: loreId, novel: { userId } },
  });
}

export async function GET(request: Request, context: Ctx) {
  const userOrRes = await requireUser(request);
  if (userOrRes instanceof NextResponse) return userOrRes;
  const { loreId } = await context.params;

  const entry = await getOwnedLore(loreId, userOrRes.userId);
  if (!entry) return jsonError("Lore entry not found", 404);

  return jsonOk({ entry });
}

export async function PATCH(request: Request, context: Ctx) {
  const userOrRes = await requireUser(request);
  if (userOrRes instanceof NextResponse) return userOrRes;
  const { loreId } = await context.params;

  const existing = await getOwnedLore(loreId, userOrRes.userId);
  if (!existing) return jsonError("Lore entry not found", 404);

  const body = await request.json();
  const entry = await prisma.loreEntry.update({
    where: { id: loreId },
    data: {
      title: typeof body.title === "string" && body.title.trim() ? body.title.trim() : existing.title,
      content: typeof body.content === "string" ? body.content : existing.content,
      metadata:
        typeof body.metadata === "string"
          ? body.metadata
          : body.metadata !== undefined
            ? JSON.stringify(body.metadata)
            : existing.metadata,
      orderIndex: typeof body.orderIndex === "number" ? body.orderIndex : existing.orderIndex,
    },
  });

  return jsonOk({ entry });
}

export async function DELETE(request: Request, context: Ctx) {
  const userOrRes = await requireUser(request);
  if (userOrRes instanceof NextResponse) return userOrRes;
  const { loreId } = await context.params;

  const existing = await getOwnedLore(loreId, userOrRes.userId);
  if (!existing) return jsonError("Lore entry not found", 404);

  await prisma.loreEntry.delete({ where: { id: loreId } });
  void deleteSourceEmbeddings(existing.novelId, "LORE", loreId).catch(() => {});
  return jsonOk({ deleted: true });
}
