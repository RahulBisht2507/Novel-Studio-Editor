import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { countWords } from "@/lib/markdown";
import { jsonError, jsonOk, requireUser } from "@/lib/api-helpers";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Ctx) {
  const userOrRes = await requireUser(request);
  if (userOrRes instanceof NextResponse) return userOrRes;
  const { id } = await context.params;

  const novel = await prisma.novel.findFirst({
    where: { id, userId: userOrRes.userId },
    select: { id: true },
  });
  if (!novel) return jsonError("Novel not found", 404);

  const chapters = await prisma.chapter.findMany({
    where: { novelId: id },
    orderBy: { orderIndex: "asc" },
  });

  return jsonOk({ chapters });
}

export async function POST(request: Request, context: Ctx) {
  const userOrRes = await requireUser(request);
  if (userOrRes instanceof NextResponse) return userOrRes;
  const { id } = await context.params;

  const novel = await prisma.novel.findFirst({
    where: { id, userId: userOrRes.userId },
    select: { id: true },
  });
  if (!novel) return jsonError("Novel not found", 404);

  const body = await request.json();
  const lastChapter = await prisma.chapter.findFirst({
    where: { novelId: id },
    orderBy: { orderIndex: "desc" },
    select: { orderIndex: true },
  });

  const nextOrder = (lastChapter?.orderIndex ?? -1) + 1;
  const title =
    typeof body.title === "string" && body.title.trim()
      ? body.title.trim()
      : `Chapter ${nextOrder + 1}`;
  const content =
    typeof body.content === "string" ? body.content : `# ${title}\n\n`;

  const chapter = await prisma.chapter.create({
    data: {
      novelId: id,
      title,
      content,
      orderIndex: typeof body.orderIndex === "number" ? body.orderIndex : nextOrder,
      wordCount: countWords(content),
    },
  });

  return jsonOk({ chapter }, 201);
}
