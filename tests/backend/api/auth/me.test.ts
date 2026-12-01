import { describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";

const { mockRequireUser } = vi.hoisted(() => ({
  mockRequireUser: vi.fn(),
}));

vi.mock("@/lib/api-helpers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api-helpers")>();
  return { ...actual, requireUser: mockRequireUser };
});

import { GET } from "@/app/api/auth/me/route";

describe("GET /api/auth/me", () => {
  it("returns 401 when unauthenticated and user when authenticated", async () => {
    mockRequireUser.mockResolvedValue(NextResponse.json({ error: "Unauthorized" }, { status: 401 }));
    expect((await GET(new Request("http://localhost/api/auth/me"))).status).toBe(401);

    mockRequireUser.mockResolvedValue({ userId: "u1", email: "a@b.com", name: "Al" });
    const res = await GET(new Request("http://localhost/api/auth/me"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ user: { userId: "u1", email: "a@b.com", name: "Al" } });
  });
});
