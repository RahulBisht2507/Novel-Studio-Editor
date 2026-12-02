import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockPrisma, mockSendOtp, mockSendResetOtp, mockHashPassword } = vi.hoisted(() => ({
  mockPrisma: {
    emailVerificationCode: {
      findFirst: vi.fn(),
      deleteMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    passwordResetCode: {
      findFirst: vi.fn(),
      deleteMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    user: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    $transaction: vi.fn(),
  },
  mockSendOtp: vi.fn().mockResolvedValue(undefined),
  mockSendResetOtp: vi.fn().mockResolvedValue(undefined),
  mockHashPassword: vi.fn().mockResolvedValue("hashed-new-pw"),
}));

vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/email", () => ({
  sendVerificationOtpEmail: mockSendOtp,
  sendPasswordResetOtpEmail: mockSendResetOtp,
}));
vi.mock("@/lib/auth", () => ({ hashPassword: mockHashPassword }));

import {
  generateOtpCode,
  hashOtpCode,
  issuePasswordResetOtp,
  issueVerificationOtp,
  isValidEmail,
  normalizeEmail,
  resetPasswordWithOtp,
  verifyOtpHash,
  verifyUserOtp,
} from "@/lib/verification";

describe("verification", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.$transaction.mockImplementation(async (arg: unknown) => {
      if (Array.isArray(arg)) return Promise.all(arg);
      if (typeof arg === "function") return arg(mockPrisma);
      return null;
    });
  });

  it("normalizes emails by trimming and lowercasing", () => {
    expect(normalizeEmail("  Author@Example.COM  ")).toBe("author@example.com");
    expect(normalizeEmail(null)).toBe("");
    expect(normalizeEmail(123)).toBe("");
  });

  it("validates email format", () => {
    expect(isValidEmail("author@example.com")).toBe(true);
    expect(isValidEmail("a+b@sub.domain.co")).toBe(true);
    expect(isValidEmail("")).toBe(false);
    expect(isValidEmail("not-an-email")).toBe(false);
    expect(isValidEmail("user@domain")).toBe(false);
    expect(isValidEmail("user @domain.com")).toBe(false);
  });

  it("generates a 6-digit numeric OTP", () => {
    for (let i = 0; i < 20; i++) {
      expect(generateOtpCode()).toMatch(/^\d{6}$/);
    }
  });

  it("hashes and verifies OTPs scoped to userId", () => {
    const hash = hashOtpCode("123456", "user-1");
    expect(verifyOtpHash("123456", "user-1", hash)).toBe(true);
    expect(verifyOtpHash("654321", "user-1", hash)).toBe(false);
    expect(verifyOtpHash("123456", "user-2", hash)).toBe(false);
  });

  it("enforces resend cooldown in issueVerificationOtp", async () => {
    mockPrisma.emailVerificationCode.findFirst.mockResolvedValue({
      createdAt: new Date(Date.now() - 10_000),
    });

    const res = await issueVerificationOtp({ id: "u1", email: "a@b.com", name: "A" });
    expect(res.ok).toBe(false);
    expect(mockSendOtp).not.toHaveBeenCalled();
  });

  it("creates and sends a new OTP when no cooldown applies", async () => {
    mockPrisma.emailVerificationCode.findFirst.mockResolvedValue(null);
    mockPrisma.emailVerificationCode.deleteMany.mockResolvedValue({ count: 0 });
    mockPrisma.emailVerificationCode.create.mockResolvedValue({ id: "c1" });

    const res = await issueVerificationOtp({ id: "u1", email: "a@b.com", name: "A" });
    expect(res).toEqual({ ok: true });
    expect(mockSendOtp).toHaveBeenCalledWith("a@b.com", expect.stringMatching(/^\d{6}$/), "A");
  });

  it("rejects malformed, expired, over-attempted, and mismatched OTPs", async () => {
    expect(await verifyUserOtp("a@b.com", "12")).toMatchObject({ ok: false, status: 400 });

    mockPrisma.user.findUnique.mockResolvedValue({ id: "u1", email: "a@b.com", name: "A", emailVerified: null });
    mockPrisma.emailVerificationCode.findFirst.mockResolvedValue({
      id: "c1",
      codeHash: hashOtpCode("111111", "u1"),
      expiresAt: new Date(Date.now() - 1000),
      attempts: 0,
    });
    expect(await verifyUserOtp("a@b.com", "111111")).toMatchObject({ ok: false, status: 400 });

    mockPrisma.emailVerificationCode.findFirst.mockResolvedValue({
      id: "c1",
      codeHash: hashOtpCode("111111", "u1"),
      expiresAt: new Date(Date.now() + 60_000),
      attempts: 5,
    });
    expect(await verifyUserOtp("a@b.com", "111111")).toMatchObject({ ok: false, status: 429 });

    mockPrisma.emailVerificationCode.findFirst.mockResolvedValue({
      id: "c1",
      codeHash: hashOtpCode("111111", "u1"),
      expiresAt: new Date(Date.now() + 60_000),
      attempts: 0,
    });
    expect(await verifyUserOtp("a@b.com", "999999")).toMatchObject({ ok: false, status: 400 });
    expect(mockPrisma.emailVerificationCode.update).toHaveBeenCalled();
  });

  it("verifies valid OTP and marks user emailVerified", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: "u1", email: "a@b.com", name: "A", emailVerified: null });
    mockPrisma.emailVerificationCode.findFirst.mockResolvedValue({
      id: "c1",
      codeHash: hashOtpCode("246810", "u1"),
      expiresAt: new Date(Date.now() + 60_000),
      attempts: 0,
    });
    mockPrisma.user.update.mockResolvedValue({ id: "u1", email: "a@b.com", name: "A" });
    mockPrisma.emailVerificationCode.deleteMany.mockResolvedValue({ count: 1 });

    const res = await verifyUserOtp("a@b.com", "246810");
    expect(res).toEqual({ ok: true, user: { id: "u1", email: "a@b.com", name: "A" } });
  });

  it("issues password reset OTP with cooldown and resets password on valid OTP", async () => {
    mockPrisma.passwordResetCode.findFirst.mockResolvedValue({
      createdAt: new Date(Date.now() - 10_000),
    });
    const cooldownRes = await issuePasswordResetOtp({ id: "u1", email: "a@b.com", name: "A" });
    expect(cooldownRes.ok).toBe(false);
    expect(mockSendResetOtp).not.toHaveBeenCalled();

    mockPrisma.passwordResetCode.findFirst.mockResolvedValue(null);
    mockPrisma.passwordResetCode.deleteMany.mockResolvedValue({ count: 0 });
    mockPrisma.passwordResetCode.create.mockResolvedValue({ id: "r1" });
    const issuedRes = await issuePasswordResetOtp({ id: "u1", email: "a@b.com", name: "A" });
    expect(issuedRes).toEqual({ ok: true });
    expect(mockSendResetOtp).toHaveBeenCalledWith("a@b.com", expect.stringMatching(/^\d{6}$/), "A");

    expect(await resetPasswordWithOtp("a@b.com", "12", "newpass")).toMatchObject({ ok: false, status: 400 });
    expect(await resetPasswordWithOtp("a@b.com", "123456", "123")).toMatchObject({ ok: false, status: 400 });

    mockPrisma.user.findUnique.mockResolvedValue({ id: "u1", email: "a@b.com", name: "A", emailVerified: null });
    mockPrisma.passwordResetCode.findFirst.mockResolvedValue({
      id: "r1",
      codeHash: hashOtpCode("654321", "u1"),
      expiresAt: new Date(Date.now() + 60_000),
      attempts: 0,
    });
    expect(await resetPasswordWithOtp("a@b.com", "000000", "newpass123")).toMatchObject({ ok: false, status: 400 });
    expect(mockPrisma.passwordResetCode.update).toHaveBeenCalled();

    mockPrisma.user.update.mockResolvedValue({ id: "u1" });
    mockPrisma.passwordResetCode.deleteMany.mockResolvedValue({ count: 1 });
    const resetOk = await resetPasswordWithOtp("a@b.com", "654321", "newpass123");
    expect(resetOk).toEqual({ ok: true });
    expect(mockHashPassword).toHaveBeenCalledWith("newpass123");
    expect(mockPrisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "u1" },
        data: expect.objectContaining({ passwordHash: "hashed-new-pw" }),
      })
    );
  });
});
