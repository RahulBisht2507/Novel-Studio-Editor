import { NextResponse } from "next/server";
import { getSessionUser, type AuthPayload } from "./auth";

export function jsonOk<T>(data: T, status = 200) {
  return NextResponse.json(data, { status });
}

export function jsonError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export async function requireUser(request: Request): Promise<AuthPayload | NextResponse> {
  const user = await getSessionUser(request);
  if (!user) {
    return jsonError("Unauthorized", 401);
  }
  return user;
}
