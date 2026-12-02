import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { jsonError } from "@/lib/api-helpers";
import {
  isValidEmail,
  issuePasswordResetOtp,
  normalizeEmail,
} from "@/lib/verification";

const GENERIC_SUCCESS_MESSAGE =
  "If an account exists for this email, a password reset code has been sent.";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = normalizeEmail(body.email);

    if (!isValidEmail(email)) {
      return jsonError("Valid email is required", 400);
    }

    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true, name: true },
    });

    if (!user) {
      return NextResponse.json({
        ok: true,
        message: GENERIC_SUCCESS_MESSAGE,
      });
    }

    const result = await issuePasswordResetOtp({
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
      message: GENERIC_SUCCESS_MESSAGE,
    });
  } catch (err) {
    console.error("Forgot password error:", err);
    return jsonError("Failed to process password reset request", 500);
  }
}
