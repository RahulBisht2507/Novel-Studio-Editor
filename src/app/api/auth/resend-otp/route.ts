import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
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

    if (!isValidEmail(email)) {
      return jsonError("Valid email is required", 400);
    }

    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true, name: true, emailVerified: true },
    });

    if (!user || user.emailVerified) {
      return NextResponse.json({
        ok: true,
        message: "If an unverified account exists, a new code has been sent.",
      });
    }

    const result = await issueVerificationOtp({
      id: user.id,
      email: user.email,
      name: user.name,
    });

    if (!result.ok) {
      return jsonError(
        `Please wait ${result.retryAfterSeconds}s before requesting another code.`,
        429
      );
    }

    return NextResponse.json({
      ok: true,
      message: "A new verification code has been sent.",
    });
  } catch (err) {
    console.error("Resend OTP error:", err);
    return jsonError("Failed to resend verification code", 500);
  }
}
