import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { jsonError, jsonOk, requireUser } from "@/lib/api-helpers";

type Ctx = { params: Promise<{ id: string }> };

function buildSnippet(content: string, query: string): string {
  const lower = content.toLowerCase();
  const idx = lower.indexOf(query.toLowerCase());
  if (idx === -1) return content.slice(0, 120);
  const start = Math.max(0, idx - 45);
  const end = Math.min(content.length, idx + query.length + 75);
  return `${start > 0 ? "..." : ""}${content.slice(start, end)}${end < content.length ? "..." : ""}`;
}

export async function GET(request: Request, context: Ctx) {
  const userOrRes = await requireUser(request);
  if (userOrRes instanceof NextResponse) return userOrRes;
  const { id } = await context.params;

  const novel = await prisma.novel.findFirst({
    where: { id, userId: userOrRes.userId },
    select: { id: true },
  });
  if (!novel) return jsonError("Novel not found", 404);

  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") || "").trim();
  if (!q) return jsonOk({ results: [] });

  const [chapters, lore] = await Promise.all([
    prisma.chapter.findMany({
      where: {
        novelId: id,
        OR: [
          { title: { contains: q, mode: "insensitive" } },
          { content: { contains: q, mode: "insensitive" } },
        ],
      },
      orderBy: { orderIndex: "asc" },
      select: { id: true, title: true, content: true },
    }),
    prisma.loreEntry.findMany({
      where: {
        novelId: id,
        OR: [
          { title: { contains: q, mode: "insensitive" } },
          { content: { contains: q, mode: "insensitive" } },
        ],
      },
      orderBy: { orderIndex: "asc" },
      select: { id: true, type: true, title: true, content: true },
    }),
  ]);

  const results = [
    ...chapters.map((c) => ({
      kind: "CHAPTER" as const,
      id: c.id,
      title: c.title,
      snippet: buildSnippet(c.content, q),
    })),
    ...lore.map((l) => ({
      kind: l.type,
      id: l.id,
      title: l.title,
      snippet: buildSnippet(l.content, q),
    })),
  ];

  return jsonOk({ results });
}
