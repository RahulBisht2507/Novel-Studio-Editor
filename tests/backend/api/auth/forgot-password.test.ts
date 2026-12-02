import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockPrisma, mockVerification } = vi.hoisted(() => ({
  mockPrisma: { user: { findUnique: vi.fn() } },
  mockVerification: {
    normalizeEmail: (v: unknown) => (typeof v === "string" ? v.trim().toLowerCase() : ""),
    isValidEmail: (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e),
    issuePasswordResetOtp: vi.fn(),
  },
}));

vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/verification", () => mockVerification);

import { POST } from "@/app/api/auth/forgot-password/route";

describe("POST /api/auth/forgot-password", () => {
  beforeEach(() => vi.clearAllMocks());

  it("validates email, avoids enumeration, enforces cooldown, and issues reset OTP", async () => {
    const bad = await POST(
      new Request("http://localhost/api/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email: "invalid" }),
      })
    );
    expect(bad.status).toBe(400);

    mockPrisma.user.findUnique.mockResolvedValue(null);
    const missing = await POST(
      new Request("http://localhost/api/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email: "nobody@example.com" }),
      })
    );
    expect(missing.status).toBe(200);
    expect(mockVerification.issuePasswordResetOtp).not.toHaveBeenCalled();

    mockPrisma.user.findUnique.mockResolvedValue({ id: "u1", email: "a@b.com", name: "Al" });
    mockVerification.issuePasswordResetOtp.mockResolvedValue({ ok: false, retryAfterSeconds: 45 });
    const limited = await POST(
      new Request("http://localhost/api/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email: "a@b.com" }),
      })
    );
    expect(limited.status).toBe(429);

    mockVerification.issuePasswordResetOtp.mockResolvedValue({ ok: true });
    const ok = await POST(
      new Request("http://localhost/api/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email: "a@b.com" }),
      })
    );
    expect(ok.status).toBe(200);
  });
});
