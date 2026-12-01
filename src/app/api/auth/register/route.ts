import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth";
import { jsonError } from "@/lib/api-helpers";
import {
  isValidEmail,
  issueVerificationOtp,
  normalizeEmail,
} from "@/lib/verification";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = normalizeEmail(body.email);
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!isValidEmail(email)) {
      return jsonError("Valid email is required", 400);
    }
    if (!name || name.length < 2) {
      return jsonError("Name must be at least 2 characters", 400);
    }
    if (password.length < 6) {
      return jsonError("Password must be at least 6 characters", 400);
    }

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing?.emailVerified) {
      return jsonError("Email already registered", 409);
    }

    const passwordHash = await hashPassword(password);
    const user = existing
      ? await prisma.user.update({
          where: { id: existing.id },
          data: { name, passwordHash },
          select: { id: true, email: true, name: true },
        })
      : await prisma.user.create({
          data: { email, name, passwordHash },
          select: { id: true, email: true, name: true },
        });

    const otpResult = await issueVerificationOtp(user);
    if (!otpResult.ok) {
      return NextResponse.json(
        {
          requiresVerification: true,
          email: user.email,
          message: `Verification code already sent. Please wait ${otpResult.retryAfterSeconds}s to resend.`,
        },
        { status: 200 }
      );
    }

    return NextResponse.json(
      {
        requiresVerification: true,
        email: user.email,
        message: "Verification code sent to your email.",
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Register error:", err);
    return jsonError("Failed to register user", 500);
  }
}
