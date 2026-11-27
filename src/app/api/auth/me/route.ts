import { NextResponse } from "next/server";
import { requireUser } from "@/lib/api-helpers";

export async function GET(request: Request) {
  const userOrRes = await requireUser(request);
  if (userOrRes instanceof NextResponse) return userOrRes;
  return NextResponse.json({ user: userOrRes });
}
