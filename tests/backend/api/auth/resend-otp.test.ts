import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockPrisma, mockVerification } = vi.hoisted(() => ({
  mockPrisma: { user: { findUnique: vi.fn() } },
  mockVerification: {
    normalizeEmail: (v: unknown) => (typeof v === "string" ? v.trim().toLowerCase() : ""),
    isValidEmail: (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e),
    issueVerificationOtp: vi.fn(),
  },
}));

vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/verification", () => mockVerification);

import { POST } from "@/app/api/auth/resend-otp/route";

describe("POST /api/auth/resend-otp", () => {
  beforeEach(() => vi.clearAllMocks());

  it("enforces cooldown and returns generic success", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: "u1", email: "a@b.com", name: "Al", emailVerified: null });
    mockVerification.issueVerificationOtp.mockResolvedValue({ ok: false, retryAfterSeconds: 45 });
    expect((await POST(new Request("http://localhost/api/auth/resend-otp", { method: "POST", body: JSON.stringify({ email: "a@b.com" }) }))).status).toBe(429);

    mockVerification.issueVerificationOtp.mockResolvedValue({ ok: true });
    expect((await POST(new Request("http://localhost/api/auth/resend-otp", { method: "POST", body: JSON.stringify({ email: "a@b.com" }) }))).status).toBe(200);
  });
});
