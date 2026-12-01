import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockPrisma, mockAuth, mockVerification } = vi.hoisted(() => ({
  mockPrisma: { user: { findUnique: vi.fn() } },
  mockAuth: {
    verifyPassword: vi.fn(async (p: string, h: string) => h === `hashed:${p}`),
    signJwt: vi.fn(async () => "jwt-token"),
    authCookieOptions: vi.fn(() => ({ name: "novel_studio_token", httpOnly: true, path: "/", maxAge: 3600 })),
  },
  mockVerification: {
    normalizeEmail: (v: unknown) => (typeof v === "string" ? v.trim().toLowerCase() : ""),
    issueVerificationOtp: vi.fn(),
  },
}));

vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/auth", () => mockAuth);
vi.mock("@/lib/verification", () => mockVerification);

import { POST } from "@/app/api/auth/login/route";

describe("POST /api/auth/login", () => {
  beforeEach(() => vi.clearAllMocks());

  it("rejects missing fields or invalid credentials", async () => {
    expect((await POST(new Request("http://localhost/api/auth/login", { method: "POST", body: JSON.stringify({ email: "", password: "" }) }))).status).toBe(400);
    mockPrisma.user.findUnique.mockResolvedValue(null);
    expect((await POST(new Request("http://localhost/api/auth/login", { method: "POST", body: JSON.stringify({ email: "a@b.com", password: "pw" }) }))).status).toBe(401);
  });

  it("returns 403 EMAIL_NOT_VERIFIED when unverified", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: "u1", email: "a@b.com", name: "Al", passwordHash: "hashed:secret", emailVerified: null });
    mockVerification.issueVerificationOtp.mockResolvedValue({ ok: true });
    const res = await POST(new Request("http://localhost/api/auth/login", { method: "POST", body: JSON.stringify({ email: "a@b.com", password: "secret" }) }));
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ code: "EMAIL_NOT_VERIFIED", email: "a@b.com" });
  });

  it("sets cookie and returns user when verified", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: "u1", email: "a@b.com", name: "Al", passwordHash: "hashed:secret", emailVerified: new Date() });
    const res = await POST(new Request("http://localhost/api/auth/login", { method: "POST", body: JSON.stringify({ email: "a@b.com", password: "secret" }) }));
    expect(res.status).toBe(200);
    expect(res.cookies.get("novel_studio_token")?.value).toBe("jwt-token");
  });
});
