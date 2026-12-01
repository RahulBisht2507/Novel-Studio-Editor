import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authCookieOptions, signJwt, verifyPassword } from "@/lib/auth";
import { jsonError } from "@/lib/api-helpers";
import { issueVerificationOtp, normalizeEmail } from "@/lib/verification";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = normalizeEmail(body.email);
    const password = typeof body.password === "string" ? body.password : "";

    if (!email || !password) {
      return jsonError("Email and password are required", 400);
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      return jsonError("Invalid email or password", 401);
    }

    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      return jsonError("Invalid email or password", 401);
    }

    if (!user.emailVerified) {
      await issueVerificationOtp({
        id: user.id,
        email: user.email,
        name: user.name,
      });
      return NextResponse.json(
        {
          error: "Please verify your email address before signing in.",
          code: "EMAIL_NOT_VERIFIED",
          email: user.email,
        },
        { status: 403 }
      );
    }

    const token = await signJwt({
      userId: user.id,
      email: user.email,
      name: user.name,
    });

    const response = NextResponse.json({
      user: { id: user.id, email: user.email, name: user.name },
    });
    response.cookies.set({ ...authCookieOptions(), value: token });
    return response;
  } catch (err) {
    console.error("Login error:", err);
    return jsonError("Failed to sign in", 500);
  }
}
