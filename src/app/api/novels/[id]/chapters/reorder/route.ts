import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { jsonError, jsonOk, requireUser } from "@/lib/api-helpers";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Ctx) {
  const userOrRes = await requireUser(request);
  if (userOrRes instanceof NextResponse) return userOrRes;
  const { id } = await context.params;

  const novel = await prisma.novel.findFirst({
    where: { id, userId: userOrRes.userId },
    select: { id: true },
  });
  if (!novel) return jsonError("Novel not found", 404);

  const body = await request.json();
  const orderedIds = Array.isArray(body.orderedIds)
    ? body.orderedIds.filter((x: unknown): x is string => typeof x === "string")
    : [];

  if (orderedIds.length === 0) {
    return jsonError("orderedIds array is required", 400);
  }

  await prisma.$transaction(
    orderedIds.map((chapterId: string, index: number) =>
      prisma.chapter.updateMany({
        where: { id: chapterId, novelId: id },
        data: { orderIndex: index },
      })
    )
  );

  const chapters = await prisma.chapter.findMany({
    where: { novelId: id },
    orderBy: { orderIndex: "asc" },
  });

  return jsonOk({ chapters });
}
