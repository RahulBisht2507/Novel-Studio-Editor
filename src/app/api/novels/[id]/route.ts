import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { jsonError, jsonOk, requireUser } from "@/lib/api-helpers";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Ctx) {
  const userOrRes = await requireUser(request);
  if (userOrRes instanceof NextResponse) return userOrRes;
  const { id } = await context.params;

  const novel = await prisma.novel.findFirst({
    where: { id, userId: userOrRes.userId },
    include: {
      chapters: { orderBy: { orderIndex: "asc" } },
      loreEntries: { orderBy: [{ type: "asc" }, { orderIndex: "asc" }] },
    },
  });

  if (!novel) return jsonError("Novel not found", 404);
  return jsonOk({ novel });
}

export async function PATCH(request: Request, context: Ctx) {
  const userOrRes = await requireUser(request);
  if (userOrRes instanceof NextResponse) return userOrRes;
  const { id } = await context.params;

  const existing = await prisma.novel.findFirst({
    where: { id, userId: userOrRes.userId },
  });
  if (!existing) return jsonError("Novel not found", 404);

  const body = await request.json();
  const novel = await prisma.novel.update({
    where: { id },
    data: {
      title: typeof body.title === "string" && body.title.trim() ? body.title.trim() : existing.title,
      subtitle: typeof body.subtitle === "string" ? body.subtitle : existing.subtitle,
      synopsis: typeof body.synopsis === "string" ? body.synopsis : existing.synopsis,
      coverImage: typeof body.coverImage === "string" ? body.coverImage : existing.coverImage,
      dailyGoal: typeof body.dailyGoal === "number" && body.dailyGoal > 0 ? Math.floor(body.dailyGoal) : existing.dailyGoal,
    },
  });

  return jsonOk({ novel });
}

export async function DELETE(request: Request, context: Ctx) {
  const userOrRes = await requireUser(request);
  if (userOrRes instanceof NextResponse) return userOrRes;
  const { id } = await context.params;

  const existing = await prisma.novel.findFirst({
    where: { id, userId: userOrRes.userId },
  });
  if (!existing) return jsonError("Novel not found", 404);

  await prisma.novel.delete({ where: { id } });
  return jsonOk({ deleted: true });
}
