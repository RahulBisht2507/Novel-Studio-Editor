import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockAuth, mockVerification } = vi.hoisted(() => ({
  mockAuth: {
    signJwt: vi.fn(async () => "jwt-token"),
    authCookieOptions: vi.fn(() => ({ name: "novel_studio_token", httpOnly: true, path: "/", maxAge: 3600 })),
  },
  mockVerification: {
    normalizeEmail: (v: unknown) => (typeof v === "string" ? v.trim().toLowerCase() : ""),
    isValidEmail: (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e),
    verifyUserOtp: vi.fn(),
  },
}));

vi.mock("@/lib/auth", () => mockAuth);
vi.mock("@/lib/verification", () => mockVerification);

import { POST } from "@/app/api/auth/verify-otp/route";

describe("POST /api/auth/verify-otp", () => {
  beforeEach(() => vi.clearAllMocks());

  it("verifies OTP and sets cookie, or forwards errors", async () => {
    mockVerification.verifyUserOtp.mockResolvedValue({ ok: true, user: { id: "u1", email: "a@b.com", name: "Al" } });
    const ok = await POST(new Request("http://localhost/api/auth/verify-otp", { method: "POST", body: JSON.stringify({ email: "a@b.com", code: "123456" }) }));
    expect(ok.status).toBe(200);
    expect(ok.cookies.get("novel_studio_token")?.value).toBe("jwt-token");

    mockVerification.verifyUserOtp.mockResolvedValue({ ok: false, error: "Invalid", status: 400 });
    const bad = await POST(new Request("http://localhost/api/auth/verify-otp", { method: "POST", body: JSON.stringify({ email: "a@b.com", code: "000000" }) }));
    expect(bad.status).toBe(400);
  });
});
