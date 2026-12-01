import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth", () => ({
  authCookieOptions: vi.fn((maxAge = 3600) => ({ name: "novel_studio_token", httpOnly: true, path: "/", maxAge })),
}));

import { POST } from "@/app/api/auth/logout/route";

describe("POST /api/auth/logout", () => {
  it("clears the auth cookie", async () => {
    const res = await POST();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(res.cookies.get("novel_studio_token")?.value).toBe("");
  });
});
