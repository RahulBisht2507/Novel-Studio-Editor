import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";
import { prisma } from "./prisma";

export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
const ALGORITHM = "aes-256-gcm";
const MODEL_NAME_RE = /^[a-zA-Z0-9._-]{1,100}$/;

export interface UserAiSettingsView {
  hasCustomKey: boolean;
  maskedKey: string | null;
  model: string | null;
  defaultModel: string;
  hasServerDefaultKey: boolean;
}

export interface ResolvedGeminiConfig {
  apiKey: string;
  model: string;
  isCustomKey: boolean;
}

function getEncryptionKey(): Buffer {
  const secret =
    process.env.AI_KEY_ENCRYPTION_SECRET?.trim() || process.env.JWT_SECRET?.trim();
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "AI_KEY_ENCRYPTION_SECRET or JWT_SECRET must be set in production"
      );
    }
    return createHash("sha256")
      .update("dev-only-insecure-ai-key-secret-change-in-prod")
      .digest();
  }
  return createHash("sha256").update(secret).digest();
}

export function encryptApiKey(plainKey: string): string {
  const key = getEncryptionKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plainKey, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function decryptApiKey(payload: string): string | null {
  try {
    const parts = payload.split(".");
    if (parts.length !== 3) return null;
    const [ivB64, tagB64, dataB64] = parts;
    const key = getEncryptionKey();
    const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(ivB64, "base64url"));
    decipher.setAuthTag(Buffer.from(tagB64, "base64url"));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataB64, "base64url")),
      decipher.final(),
    ]);
    const text = decrypted.toString("utf8").trim();
    return text || null;
  } catch {
    return null;
  }
}

export function maskApiKey(plainKey: string): string {
  const clean = plainKey.trim();
  if (clean.length <= 8) return "••••••••";
  return `${clean.slice(0, 4)}••••${clean.slice(-4)}`;
}

export function getDefaultGeminiModel(): string {
  return process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
}

export async function getUserAiSettingsView(userId: string): Promise<UserAiSettingsView> {
  const row = await prisma.userAiSettings
    ?.findUnique({
      where: { userId },
      select: { geminiApiKeyEncrypted: true, geminiModel: true },
    })
    .catch(() => null);

  const decrypted = row?.geminiApiKeyEncrypted
    ? decryptApiKey(row.geminiApiKeyEncrypted)
    : null;

  return {
    hasCustomKey: Boolean(decrypted),
    maskedKey: decrypted ? maskApiKey(decrypted) : null,
    model: row?.geminiModel ?? null,
    defaultModel: getDefaultGeminiModel(),
    hasServerDefaultKey: Boolean(process.env.GEMINI_API_KEY?.trim()),
  };
}

export async function upsertUserAiSettings(
  userId: string,
  input: { apiKey?: unknown; model?: unknown; clearKey?: unknown }
): Promise<
  | { ok: true; settings: UserAiSettingsView }
  | { ok: false; error: string; status: number }
> {
  const existing = await prisma.userAiSettings
    ?.findUnique({
      where: { userId },
      select: { geminiApiKeyEncrypted: true, geminiModel: true },
    })
    .catch(() => null);

  let nextEncrypted = existing?.geminiApiKeyEncrypted ?? null;
  if (input.clearKey === true) {
    nextEncrypted = null;
  } else if (typeof input.apiKey === "string") {
    const trimmed = input.apiKey.trim();
    if (!trimmed) {
      nextEncrypted = null;
    } else if (trimmed.length < 10 || trimmed.length > 256 || /\s/.test(trimmed)) {
      return { ok: false, error: "Invalid Gemini API key format", status: 400 };
    } else {
      nextEncrypted = encryptApiKey(trimmed);
    }
  }

  let nextModel = existing?.geminiModel ?? null;
  if (input.model === null || input.model === "") {
    nextModel = null;
  } else if (typeof input.model === "string") {
    const trimmedModel = input.model.trim();
    if (!trimmedModel) {
      nextModel = null;
    } else if (!MODEL_NAME_RE.test(trimmedModel)) {
      return { ok: false, error: "Invalid Gemini model name", status: 400 };
    } else {
      nextModel = trimmedModel;
    }
  }

  await prisma.userAiSettings.upsert({
    where: { userId },
    create: {
      userId,
      geminiApiKeyEncrypted: nextEncrypted,
      geminiModel: nextModel,
    },
    update: {
      geminiApiKeyEncrypted: nextEncrypted,
      geminiModel: nextModel,
    },
  });

  return { ok: true, settings: await getUserAiSettingsView(userId) };
}

export async function clearUserAiSettings(userId: string): Promise<UserAiSettingsView> {
  await prisma.userAiSettings
    ?.deleteMany({
      where: { userId },
    })
    .catch(() => null);
  return getUserAiSettingsView(userId);
}

export async function resolveUserGeminiConfig(
  userId?: string
): Promise<ResolvedGeminiConfig | null> {
  let customKey: string | null = null;
  let customModel: string | null = null;

  if (userId) {
    const row = await prisma.userAiSettings
      ?.findUnique({
        where: { userId },
        select: { geminiApiKeyEncrypted: true, geminiModel: true },
      })
      .catch(() => null);

    if (row?.geminiApiKeyEncrypted) {
      customKey = decryptApiKey(row.geminiApiKeyEncrypted);
    }
    if (row?.geminiModel?.trim()) {
      customModel = row.geminiModel.trim();
    }
  }

  const serverKey = process.env.GEMINI_API_KEY?.trim() || null;
  const apiKey = customKey || serverKey;
  if (!apiKey) return null;

  return {
    apiKey,
    model: customModel || getDefaultGeminiModel(),
    isCustomKey: Boolean(customKey),
  };
}
