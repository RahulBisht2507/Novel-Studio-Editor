import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { buildStandaloneHtmlDocument, htmlToMarkdown } from "@/lib/markdown";
import { generateEpubBuffer } from "@/lib/epub";
import { jsonError, requireUser } from "@/lib/api-helpers";

type Ctx = { params: Promise<{ id: string }> };

function sanitizeFilename(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9-_]+/g, "-").replace(/^-|-$/g, "") || "novel";
}

export async function GET(request: Request, context: Ctx) {
  const userOrRes = await requireUser(request);
  if (userOrRes instanceof NextResponse) return userOrRes;
  const { id } = await context.params;

  const novel = await prisma.novel.findFirst({
    where: { id, userId: userOrRes.userId },
    include: {
      chapters: { orderBy: { orderIndex: "asc" } },
    },
  });

  if (!novel) return jsonError("Novel not found", 404);

  const { searchParams } = new URL(request.url);
  const format = (searchParams.get("format") || "md").toLowerCase();
  const baseName = sanitizeFilename(novel.title);

  if (format === "md") {
    const md = [
      `# ${novel.title}`,
      novel.subtitle ? `\n*${novel.subtitle}*\n` : "",
      ...novel.chapters.map((ch) => `\n\n---\n\n${htmlToMarkdown(ch.content)}`),
    ].join("\n");

    return new NextResponse(md, {
      status: 200,
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="${baseName}.md"`,
      },
    });
  }

  if (format === "html") {
    const html = buildStandaloneHtmlDocument(novel.title, novel.chapters);
    return new NextResponse(html, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Disposition": `attachment; filename="${baseName}.html"`,
      },
    });
  }

  if (format === "epub") {
    const epubBuffer = await generateEpubBuffer(novel.title, userOrRes.name, novel.chapters);
    return new NextResponse(new Uint8Array(epubBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/epub+zip",
        "Content-Disposition": `attachment; filename="${baseName}.epub"`,
      },
    });
  }

  return jsonError("Unsupported format. Use md, html, or epub.", 400);
}
