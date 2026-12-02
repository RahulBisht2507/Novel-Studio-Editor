import { afterEach, describe, expect, it, vi } from "vitest";

const { mockSendMail, mockCreateTransport } = vi.hoisted(() => {
  const mockSendMail = vi.fn().mockResolvedValue({ messageId: "msg-1" });
  const mockCreateTransport = vi.fn(() => ({ sendMail: mockSendMail }));
  return { mockSendMail, mockCreateTransport };
});

vi.mock("nodemailer", () => ({
  default: {
    createTransport: mockCreateTransport,
  },
}));

import { sendPasswordResetOtpEmail, sendVerificationOtpEmail } from "@/lib/email";

describe("email", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it("logs verification code in non-production when SMTP is not configured", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("SMTP_HOST", "");
    const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});

    await sendVerificationOtpEmail("author@example.com", "123456", "Author");

    expect(infoSpy).toHaveBeenCalledWith(
      expect.stringContaining("[DEV EMAIL] Verification code for author@example.com: 123456")
    );
    expect(mockCreateTransport).not.toHaveBeenCalled();
    infoSpy.mockRestore();
  });

  it("throws in production when SMTP is not configured", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SMTP_HOST", "");

    await expect(
      sendVerificationOtpEmail("author@example.com", "123456")
    ).rejects.toThrow("SMTP email service is not configured in production");
  });

  it("sends email via nodemailer when SMTP env vars are configured", async () => {
    vi.stubEnv("SMTP_HOST", "smtp.example.com");
    vi.stubEnv("SMTP_PORT", "587");
    vi.stubEnv("SMTP_USER", "user@example.com");
    vi.stubEnv("SMTP_PASS", "secret");
    vi.stubEnv("SMTP_FROM", "Novel Studio <noreply@example.com>");

    await sendVerificationOtpEmail("author@example.com", "654321", "Elena");

    expect(mockCreateTransport).toHaveBeenCalledWith({
      host: "smtp.example.com",
      port: 587,
      secure: false,
      auth: { user: "user@example.com", pass: "secret" },
    });
    expect(mockSendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        from: "Novel Studio <noreply@example.com>",
        to: "author@example.com",
        subject: "Your Novel Studio verification code",
        text: expect.stringContaining("654321"),
      })
    );
  });

  it("logs and sends password reset OTP email", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("SMTP_HOST", "");
    const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});

    await sendPasswordResetOtpEmail("author@example.com", "987654", "Elena");
    expect(infoSpy).toHaveBeenCalledWith(
      expect.stringContaining("[DEV EMAIL] Password reset code for author@example.com: 987654")
    );
    infoSpy.mockRestore();

    vi.stubEnv("SMTP_HOST", "smtp.example.com");
    vi.stubEnv("SMTP_PORT", "587");
    vi.stubEnv("SMTP_USER", "user@example.com");
    vi.stubEnv("SMTP_PASS", "secret");
    await sendPasswordResetOtpEmail("author@example.com", "987654", "Elena");

    expect(mockSendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "author@example.com",
        subject: "Your Novel Studio password reset code",
        text: expect.stringContaining("987654"),
      })
    );
  });
});
