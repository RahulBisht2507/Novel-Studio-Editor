import { NextResponse } from "next/server";
import { jsonError, jsonOk, requireUser } from "@/lib/api-helpers";
import { authCookieOptions, signJwt } from "@/lib/auth";
import { withRequestLogging } from "@/lib/logger";
import { updateUserProfile } from "@/lib/user-profile";

export const GET = withRequestLogging(async (request: Request) => {
  const userOrRes = await requireUser(request);
  if (userOrRes instanceof NextResponse) return userOrRes;
  return jsonOk({ user: userOrRes });
});

export const PATCH = withRequestLogging(async (request: Request) => {
  const userOrRes = await requireUser(request);
  if (userOrRes instanceof NextResponse) return userOrRes;

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return jsonError("Invalid JSON body", 400);
  }

  const result = await updateUserProfile(userOrRes.userId, {
    name: (body as { name?: unknown }).name,
    currentPassword: (body as { currentPassword?: unknown }).currentPassword,
    newPassword: (body as { newPassword?: unknown }).newPassword,
  });

  if (!result.ok) {
    return jsonError(result.error, result.status);
  }

  const token = await signJwt(result.user);
  const response = jsonOk({ user: result.user });
  response.cookies.set({ ...authCookieOptions(), value: token });
  return response;
});
