import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { jsonError, jsonOk, requireUser } from "@/lib/api-helpers";

export async function GET(request: Request) {
  const userOrRes = await requireUser(request);
  if (userOrRes instanceof NextResponse) return userOrRes;

  const novels = await prisma.novel.findMany({
    where: { userId: userOrRes.userId },
    orderBy: { updatedAt: "desc" },
    include: {
      chapters: {
        orderBy: { orderIndex: "asc" },
        select: { id: true, title: true, orderIndex: true, wordCount: true, updatedAt: true },
      },
      _count: { select: { chapters: true, loreEntries: true } },
    },
  });

  return jsonOk({ novels });
}

export async function POST(request: Request) {
  const userOrRes = await requireUser(request);
  if (userOrRes instanceof NextResponse) return userOrRes;

  try {
    const body = await request.json();
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const subtitle = typeof body.subtitle === "string" ? body.subtitle.trim() : "";
    const synopsis = typeof body.synopsis === "string" ? body.synopsis.trim() : "";
    const dailyGoal = typeof body.dailyGoal === "number" && body.dailyGoal > 0 ? Math.floor(body.dailyGoal) : 1000;

    if (!title) {
      return jsonError("Novel title is required", 400);
    }

    const novel = await prisma.novel.create({
      data: {
        userId: userOrRes.userId,
        title,
        subtitle,
        synopsis,
        dailyGoal,
        chapters: {
          create: {
            title: "Chapter 1",
            content: "# Chapter 1\n\nBegin your story here...\n",
            orderIndex: 0,
            wordCount: 6,
          },
        },
        loreEntries: {
          create: {
            type: "STORY_BIBLE",
            title: "World & Premise",
            content: "# World & Premise\n\nOutline your core rules, timeline, and themes.\n",
            orderIndex: 0,
          },
        },
      },
      include: {
        chapters: { orderBy: { orderIndex: "asc" } },
      },
    });

    return jsonOk({ novel }, 201);
  } catch (err) {
    console.error("Create novel error:", err);
    return jsonError("Failed to create novel", 500);
  }
}
