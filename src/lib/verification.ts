import crypto from "node:crypto";
import { prisma } from "./prisma";
import { hashPassword } from "./auth";
import { sendPasswordResetOtpEmail, sendVerificationOtpEmail } from "./email";

export const OTP_TTL_MINUTES = 15;
export const OTP_MAX_ATTEMPTS = 5;
export const RESEND_COOLDOWN_SECONDS = 60;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(value: unknown): string {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

export function isValidEmail(email: string): boolean {
  return email.length > 0 && email.length <= 254 && EMAIL_REGEX.test(email);
}

export function generateOtpCode(): string {
  return crypto.randomInt(0, 1_000_000).toString().padStart(6, "0");
}

export function hashOtpCode(code: string, userId: string): string {
  return crypto.createHash("sha256").update(`${userId}:${code}`).digest("hex");
}

export function verifyOtpHash(code: string, userId: string, expectedHash: string): boolean {
  const actual = Buffer.from(hashOtpCode(code, userId), "hex");
  const expected = Buffer.from(expectedHash, "hex");
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

export type IssueOtpResult =
  | { ok: true }
  | { ok: false; retryAfterSeconds: number };

export async function issueVerificationOtp(user: {
  id: string;
  email: string;
  name: string;
}): Promise<IssueOtpResult> {
  const latest = await prisma.emailVerificationCode.findFirst({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
  });

  if (latest) {
    const elapsedSeconds = Math.floor((Date.now() - latest.createdAt.getTime()) / 1000);
    if (elapsedSeconds < RESEND_COOLDOWN_SECONDS) {
      return {
        ok: false,
        retryAfterSeconds: RESEND_COOLDOWN_SECONDS - elapsedSeconds,
      };
    }
  }

  const code = generateOtpCode();
  const codeHash = hashOtpCode(code, user.id);
  const expiresAt = new Date(Date.now() + OTP_TTL_MINUTES * 60 * 1000);

  await prisma.$transaction([
    prisma.emailVerificationCode.deleteMany({ where: { userId: user.id } }),
    prisma.emailVerificationCode.create({
      data: { userId: user.id, codeHash, expiresAt },
    }),
  ]);

  await sendVerificationOtpEmail(user.email, code, user.name);
  return { ok: true };
}

export type VerifyOtpResult =
  | { ok: true; user: { id: string; email: string; name: string } }
  | { ok: false; error: string; status: number };

export async function verifyUserOtp(email: string, rawCode: string): Promise<VerifyOtpResult> {
  const code = rawCode.trim();
  if (!/^\d{6}$/.test(code)) {
    return { ok: false, error: "Please enter a valid 6-digit code", status: 400 };
  }

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    return { ok: false, error: "Invalid verification code", status: 400 };
  }

  if (user.emailVerified) {
    return { ok: true, user: { id: user.id, email: user.email, name: user.name } };
  }

  const record = await prisma.emailVerificationCode.findFirst({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
  });

  if (!record) {
    return { ok: false, error: "No active verification code. Please request a new one.", status: 400 };
  }

  if (record.expiresAt.getTime() < Date.now()) {
    return { ok: false, error: "Verification code expired. Please request a new one.", status: 400 };
  }

  if (record.attempts >= OTP_MAX_ATTEMPTS) {
    return {
      ok: false,
      error: "Too many failed attempts. Please request a new verification code.",
      status: 429,
    };
  }

  if (!verifyOtpHash(code, user.id, record.codeHash)) {
    await prisma.emailVerificationCode.update({
      where: { id: record.id },
      data: { attempts: { increment: 1 } },
    });
    return { ok: false, error: "Invalid verification code", status: 400 };
  }

  const updatedUser = await prisma.$transaction(async (tx) => {
    const u = await tx.user.update({
      where: { id: user.id },
      data: { emailVerified: new Date() },
      select: { id: true, email: true, name: true },
    });
    await tx.emailVerificationCode.deleteMany({ where: { userId: user.id } });
    return u;
  });

  return { ok: true, user: updatedUser };
}

export async function issuePasswordResetOtp(user: {
  id: string;
  email: string;
  name: string;
}): Promise<IssueOtpResult> {
  const latest = await prisma.passwordResetCode.findFirst({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
  });

  if (latest) {
    const elapsedSeconds = Math.floor((Date.now() - latest.createdAt.getTime()) / 1000);
    if (elapsedSeconds < RESEND_COOLDOWN_SECONDS) {
      return {
        ok: false,
        retryAfterSeconds: RESEND_COOLDOWN_SECONDS - elapsedSeconds,
      };
    }
  }

  const code = generateOtpCode();
  const codeHash = hashOtpCode(code, user.id);
  const expiresAt = new Date(Date.now() + OTP_TTL_MINUTES * 60 * 1000);

  await prisma.$transaction([
    prisma.passwordResetCode.deleteMany({ where: { userId: user.id } }),
    prisma.passwordResetCode.create({
      data: { userId: user.id, codeHash, expiresAt },
    }),
  ]);

  await sendPasswordResetOtpEmail(user.email, code, user.name);
  return { ok: true };
}

export type ResetPasswordResult =
  | { ok: true }
  | { ok: false; error: string; status: number };

export async function resetPasswordWithOtp(
  email: string,
  rawCode: string,
  newPassword: string
): Promise<ResetPasswordResult> {
  const code = rawCode.trim();
  if (!/^\d{6}$/.test(code)) {
    return { ok: false, error: "Please enter a valid 6-digit code", status: 400 };
  }

  if (typeof newPassword !== "string" || newPassword.length < 6) {
    return { ok: false, error: "Password must be at least 6 characters", status: 400 };
  }

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    return { ok: false, error: "Invalid reset code", status: 400 };
  }

  const record = await prisma.passwordResetCode.findFirst({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
  });

  if (!record) {
    return { ok: false, error: "No active reset code. Please request a new one.", status: 400 };
  }

  if (record.expiresAt.getTime() < Date.now()) {
    return { ok: false, error: "Reset code expired. Please request a new one.", status: 400 };
  }

  if (record.attempts >= OTP_MAX_ATTEMPTS) {
    return {
      ok: false,
      error: "Too many failed attempts. Please request a new reset code.",
      status: 429,
    };
  }

  if (!verifyOtpHash(code, user.id, record.codeHash)) {
    await prisma.passwordResetCode.update({
      where: { id: record.id },
      data: { attempts: { increment: 1 } },
    });
    return { ok: false, error: "Invalid reset code", status: 400 };
  }

  const passwordHash = await hashPassword(newPassword);

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        emailVerified: user.emailVerified ?? new Date(),
      },
    });
    await tx.passwordResetCode.deleteMany({ where: { userId: user.id } });
  });

  return { ok: true };
}
