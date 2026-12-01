import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockPrisma, mockAuth, mockVerification } = vi.hoisted(() => ({
  mockPrisma: { user: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn() } },
  mockAuth: { hashPassword: vi.fn(async (p: string) => `hashed:${p}`) },
  mockVerification: {
    normalizeEmail: (v: unknown) => (typeof v === "string" ? v.trim().toLowerCase() : ""),
    isValidEmail: (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e),
    issueVerificationOtp: vi.fn(),
  },
}));

vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/auth", () => mockAuth);
vi.mock("@/lib/verification", () => mockVerification);

import { POST } from "@/app/api/auth/register/route";

describe("POST /api/auth/register", () => {
  beforeEach(() => vi.clearAllMocks());

  it("validates email, name, and password", async () => {
    expect((await POST(new Request("http://localhost/api/auth/register", { method: "POST", body: JSON.stringify({ email: "bad", name: "Al", password: "password" }) }))).status).toBe(400);
    expect((await POST(new Request("http://localhost/api/auth/register", { method: "POST", body: JSON.stringify({ email: "a@b.com", name: "A", password: "password" }) }))).status).toBe(400);
    expect((await POST(new Request("http://localhost/api/auth/register", { method: "POST", body: JSON.stringify({ email: "a@b.com", name: "Al", password: "123" }) }))).status).toBe(400);
  });

  it("rejects already-verified email with 409", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: "u1", emailVerified: new Date() });
    expect((await POST(new Request("http://localhost/api/auth/register", { method: "POST", body: JSON.stringify({ email: "a@b.com", name: "Al", password: "password" }) }))).status).toBe(409);
  });

  it("creates unverified user and sends OTP", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);
    mockPrisma.user.create.mockResolvedValue({ id: "u1", email: "a@b.com", name: "Al" });
    mockVerification.issueVerificationOtp.mockResolvedValue({ ok: true });

    const res = await POST(new Request("http://localhost/api/auth/register", { method: "POST", body: JSON.stringify({ email: "a@b.com", name: "Al", password: "password" }) }));
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({ requiresVerification: true, email: "a@b.com" });
  });
});
