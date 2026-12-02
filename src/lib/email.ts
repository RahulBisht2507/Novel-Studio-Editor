import nodemailer from "nodemailer";

interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
}

function getSmtpConfig(): SmtpConfig | null {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  if (!host || !user || !pass) {
    return null;
  }

  const port = Number(process.env.SMTP_PORT || "587");
  const secure = process.env.SMTP_SECURE === "true" || port === 465;
  const from = process.env.SMTP_FROM?.trim() || user;

  return { host, port, secure, user, pass, from };
}

interface OtpEmailOptions {
  to: string;
  code: string;
  name?: string;
  subject: string;
  heading: string;
  intro: string;
  devLabel: string;
}

async function sendOtpEmail({
  to,
  code,
  name,
  subject,
  heading,
  intro,
  devLabel,
}: OtpEmailOptions): Promise<void> {
  const config = getSmtpConfig();

  if (!config) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("SMTP email service is not configured in production");
    }
    console.info(`[DEV EMAIL] ${devLabel} for ${to}: ${code}`);
    return;
  }

  const transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: {
      user: config.user,
      pass: config.pass,
    },
  });

  const greeting = name ? `Hi ${name},` : "Hi,";
  await transporter.sendMail({
    from: config.from,
    to,
    subject,
    text: `${greeting}\n\nYour 6-digit code is: ${code}\n\nThis code expires in 15 minutes.`,
    html: `
      <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto; padding: 24px;">
        <h2 style="margin-bottom: 12px;">${heading}</h2>
        <p>${greeting}</p>
        <p>${intro}</p>
        <div style="font-size: 28px; font-weight: 700; letter-spacing: 6px; padding: 16px; background: #f4f4f5; border-radius: 8px; text-align: center; margin: 16px 0;">
          ${code}
        </div>
        <p style="color: #666; font-size: 13px;">This code expires in 15 minutes. If you didn't request this, you can safely ignore this email.</p>
      </div>
    `,
  });
}

export async function sendVerificationOtpEmail(
  to: string,
  code: string,
  name?: string
): Promise<void> {
  return sendOtpEmail({
    to,
    code,
    name,
    subject: "Your Novel Studio verification code",
    heading: "Verify your email",
    intro: "Use the 6-digit code below to verify your Novel Studio account:",
    devLabel: "Verification code",
  });
}

export async function sendPasswordResetOtpEmail(
  to: string,
  code: string,
  name?: string
): Promise<void> {
  return sendOtpEmail({
    to,
    code,
    name,
    subject: "Your Novel Studio password reset code",
    heading: "Reset your password",
    intro: "Use the 6-digit code below to reset your Novel Studio password:",
    devLabel: "Password reset code",
  });
}
