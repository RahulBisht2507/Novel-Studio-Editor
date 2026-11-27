import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { buildStandaloneHtmlDocument } from "@/lib/markdown";
import { jsonError, requireUser } from "@/lib/api-helpers";

type Ctx = { params: Promise<{ chapterId: string }> };

function sanitizeFilename(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9-_]+/g, "-").replace(/^-|-$/g, "") || "chapter";
}

export async function GET(request: Request, context: Ctx) {
  const userOrRes = await requireUser(request);
  if (userOrRes instanceof NextResponse) return userOrRes;
  const { chapterId } = await context.params;

  const chapter = await prisma.chapter.findFirst({
    where: { id: chapterId, novel: { userId: userOrRes.userId } },
  });
  if (!chapter) return jsonError("Chapter not found", 404);

  const { searchParams } = new URL(request.url);
  const format = (searchParams.get("format") || "md").toLowerCase();
  const baseName = sanitizeFilename(chapter.title);

  if (format === "md") {
    return new NextResponse(chapter.content, {
      status: 200,
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="${baseName}.md"`,
      },
    });
  }

  if (format === "html") {
    const html = buildStandaloneHtmlDocument(chapter.title, [chapter]);
    return new NextResponse(html, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Disposition": `attachment; filename="${baseName}.html"`,
      },
    });
  }

  return jsonError("Unsupported chapter format. Use md or html.", 400);
}
