import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api-helpers";
import {
  isValidEmail,
  normalizeEmail,
  resetPasswordWithOtp,
} from "@/lib/verification";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = normalizeEmail(body.email);
    const code = typeof body.code === "string" ? body.code : "";
    const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";

    if (!isValidEmail(email)) {
      return jsonError("Valid email is required", 400);
    }

    const result = await resetPasswordWithOtp(email, code, newPassword);
    if (!result.ok) {
      return jsonError(result.error, result.status);
    }

    return NextResponse.json({
      ok: true,
      message: "Password reset successfully. You can now sign in.",
    });
  } catch (err) {
    console.error("Reset password error:", err);
    return jsonError("Failed to reset password", 500);
  }
}
