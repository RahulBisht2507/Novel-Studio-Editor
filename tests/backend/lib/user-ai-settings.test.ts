import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: {
    userAiSettings: {
      findUnique: vi.fn(),
      upsert: vi.fn(),
      deleteMany: vi.fn(),
    },
  },
}));

vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));

import {
  clearUserAiSettings,
  decryptApiKey,
  encryptApiKey,
  getUserAiSettingsView,
  maskApiKey,
  resolveUserGeminiConfig,
  upsertUserAiSettings,
} from "@/lib/user-ai-settings";

describe("user-ai-settings service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("encrypts, decrypts, and masks API keys", () => {
    vi.stubEnv("JWT_SECRET", "test-secret-for-encryption-unit-tests");
    const encrypted = encryptApiKey("AIzaSyDummyKey123456");
    expect(encrypted).not.toContain("AIzaSyDummyKey123456");
    expect(decryptApiKey(encrypted)).toBe("AIzaSyDummyKey123456");
    expect(decryptApiKey("invalid-payload")).toBeNull();
    expect(maskApiKey("AIzaSyDummyKey123456")).toBe("AIza••••3456");
    expect(maskApiKey("short")).toBe("••••••••");
  });

  it("validates, stores, and masks user AI settings", async () => {
    vi.stubEnv("JWT_SECRET", "test-secret-for-encryption-unit-tests");
    mockPrisma.userAiSettings.findUnique.mockResolvedValueOnce(null);

    const invalidKey = await upsertUserAiSettings("u1", { apiKey: "bad" });
    expect(invalidKey).toMatchObject({ ok: false, status: 400 });

    mockPrisma.userAiSettings.findUnique.mockResolvedValueOnce(null);
    const invalidModel = await upsertUserAiSettings("u1", { model: "invalid model!" });
    expect(invalidModel).toMatchObject({ ok: false, status: 400 });

    const encrypted = encryptApiKey("AIzaSyPersonalKey9876");
    mockPrisma.userAiSettings.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ geminiApiKeyEncrypted: encrypted, geminiModel: "gemini-2.5-pro" });
    mockPrisma.userAiSettings.upsert.mockResolvedValueOnce({});

    const saved = await upsertUserAiSettings("u1", {
      apiKey: "AIzaSyPersonalKey9876",
      model: "gemini-2.5-pro",
    });
    expect(saved).toMatchObject({
      ok: true,
      settings: {
        hasCustomKey: true,
        maskedKey: "AIza••••9876",
        model: "gemini-2.5-pro",
      },
    });
  });

  it("resolves personal key first and falls back to server env key", async () => {
    vi.stubEnv("JWT_SECRET", "test-secret-for-encryption-unit-tests");
    vi.stubEnv("GEMINI_API_KEY", "server-default-key");
    vi.stubEnv("GEMINI_MODEL", "gemini-3.5-flash-lite");

    const encrypted = encryptApiKey("AIzaSyPersonalKey9876");
    mockPrisma.userAiSettings.findUnique.mockResolvedValueOnce({
      geminiApiKeyEncrypted: encrypted,
      geminiModel: "gemini-2.5-pro",
    });

    const personal = await resolveUserGeminiConfig("u1");
    expect(personal).toEqual({
      apiKey: "AIzaSyPersonalKey9876",
      model: "gemini-2.5-pro",
      isCustomKey: true,
    });

    mockPrisma.userAiSettings.findUnique.mockResolvedValueOnce(null);
    const fallback = await resolveUserGeminiConfig("u2");
    expect(fallback).toEqual({
      apiKey: "server-default-key",
      model: "gemini-3.5-flash-lite",
      isCustomKey: false,
    });

    mockPrisma.userAiSettings.deleteMany.mockResolvedValueOnce({ count: 1 });
    mockPrisma.userAiSettings.findUnique.mockResolvedValueOnce(null);
    const cleared = await clearUserAiSettings("u1");
    expect(cleared.hasCustomKey).toBe(false);

    mockPrisma.userAiSettings.findUnique.mockResolvedValueOnce(null);
    const view = await getUserAiSettingsView("u1");
    expect(view.hasServerDefaultKey).toBe(true);
  });
});
