import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockVerification } = vi.hoisted(() => ({
  mockVerification: {
    normalizeEmail: (v: unknown) => (typeof v === "string" ? v.trim().toLowerCase() : ""),
    isValidEmail: (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e),
    resetPasswordWithOtp: vi.fn(),
  },
}));

vi.mock("@/lib/verification", () => mockVerification);

import { POST } from "@/app/api/auth/reset-password/route";

describe("POST /api/auth/reset-password", () => {
  beforeEach(() => vi.clearAllMocks());

  it("validates input, forwards reset errors, and resets password on valid OTP", async () => {
    const badEmail = await POST(
      new Request("http://localhost/api/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ email: "bad", code: "123456", newPassword: "secret123" }),
      })
    );
    expect(badEmail.status).toBe(400);

    mockVerification.resetPasswordWithOtp.mockResolvedValue({
      ok: false,
      error: "Invalid reset code",
      status: 400,
    });
    const badOtp = await POST(
      new Request("http://localhost/api/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ email: "a@b.com", code: "000000", newPassword: "secret123" }),
      })
    );
    expect(badOtp.status).toBe(400);

    mockVerification.resetPasswordWithOtp.mockResolvedValue({ ok: true });
    const ok = await POST(
      new Request("http://localhost/api/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ email: "a@b.com", code: "123456", newPassword: "secret123" }),
      })
    );
    expect(ok.status).toBe(200);
  });
});
