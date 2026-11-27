import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authCookieOptions, hashPassword, signJwt } from "@/lib/auth";
import { jsonError } from "@/lib/api-helpers";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!email || !email.includes("@")) {
      return jsonError("Valid email is required", 400);
    }
    if (!name || name.length < 2) {
      return jsonError("Name must be at least 2 characters", 400);
    }
    if (password.length < 6) {
      return jsonError("Password must be at least 6 characters", 400);
    }

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return jsonError("Email already registered", 409);
    }

    const passwordHash = await hashPassword(password);
    const user = await prisma.user.create({
      data: { email, name, passwordHash },
      select: { id: true, email: true, name: true, createdAt: true },
    });

    const token = await signJwt({
      userId: user.id,
      email: user.email,
      name: user.name,
    });

    const response = NextResponse.json({ user }, { status: 201 });
    response.cookies.set({ ...authCookieOptions(), value: token });
    return response;
  } catch (err) {
    console.error("Register error:", err);
    return jsonError("Failed to register user", 500);
  }
}
