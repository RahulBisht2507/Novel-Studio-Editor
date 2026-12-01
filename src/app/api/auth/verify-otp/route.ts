import { NextResponse } from "next/server";
import { authCookieOptions, signJwt } from "@/lib/auth";
import { jsonError } from "@/lib/api-helpers";
import { isValidEmail, normalizeEmail, verifyUserOtp } from "@/lib/verification";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = normalizeEmail(body.email);
    const code = typeof body.code === "string" ? body.code : "";

    if (!isValidEmail(email)) {
      return jsonError("Valid email is required", 400);
    }

    const result = await verifyUserOtp(email, code);
    if (!result.ok) {
      return jsonError(result.error, result.status);
    }

    const token = await signJwt({
      userId: result.user.id,
      email: result.user.email,
      name: result.user.name,
    });

    const response = NextResponse.json({ user: result.user });
    response.cookies.set({ ...authCookieOptions(), value: token });
    return response;
  } catch (err) {
    console.error("Verify OTP error:", err);
    return jsonError("Failed to verify code", 500);
  }
}
