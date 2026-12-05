import { describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";

const { mockRequireUser, mockUpdateUserProfile, mockAuth } = vi.hoisted(() => ({
  mockRequireUser: vi.fn(),
  mockUpdateUserProfile: vi.fn(),
  mockAuth: {
    signJwt: vi.fn().mockResolvedValue("new-token"),
    authCookieOptions: vi.fn().mockReturnValue({
      name: "novel_studio_token",
      httpOnly: true,
      sameSite: "lax",
      secure: false,
      path: "/",
      maxAge: 604800,
    }),
  },
}));

vi.mock("@/lib/api-helpers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api-helpers")>();
  return { ...actual, requireUser: mockRequireUser };
});
vi.mock("@/lib/user-profile", () => ({
  updateUserProfile: mockUpdateUserProfile,
}));
vi.mock("@/lib/auth", () => mockAuth);

import { GET, PATCH } from "@/app/api/auth/me/route";

describe("/api/auth/me", () => {
  it("returns 401 when unauthenticated and user when authenticated", async () => {
    mockRequireUser.mockResolvedValue(NextResponse.json({ error: "Unauthorized" }, { status: 401 }));
    expect((await GET(new Request("http://localhost/api/auth/me"))).status).toBe(401);

    mockRequireUser.mockResolvedValue({ userId: "u1", email: "a@b.com", name: "Al" });
    const res = await GET(new Request("http://localhost/api/auth/me"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ user: { userId: "u1", email: "a@b.com", name: "Al" } });
  });

  it("updates user profile and refreshes auth cookie on PATCH", async () => {
    mockRequireUser.mockResolvedValue({ userId: "u1", email: "a@b.com", name: "Al" });
    mockUpdateUserProfile.mockResolvedValueOnce({
      ok: true,
      user: { userId: "u1", email: "a@b.com", name: "Alice" },
    });

    const res = await PATCH(
      new Request("http://localhost/api/auth/me", {
        method: "PATCH",
        body: JSON.stringify({ name: "Alice" }),
      })
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ user: { userId: "u1", email: "a@b.com", name: "Alice" } });
    expect(mockAuth.signJwt).toHaveBeenCalledWith({
      userId: "u1",
      email: "a@b.com",
      name: "Alice",
    });
  });
});
