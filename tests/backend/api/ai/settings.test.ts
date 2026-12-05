import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";

const { mockRequireUser, mockSettingsService } = vi.hoisted(() => ({
  mockRequireUser: vi.fn(),
  mockSettingsService: {
    getUserAiSettingsView: vi.fn(),
    upsertUserAiSettings: vi.fn(),
    clearUserAiSettings: vi.fn(),
  },
}));

vi.mock("@/lib/api-helpers", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api-helpers")>("@/lib/api-helpers");
  return { ...actual, requireUser: mockRequireUser };
});
vi.mock("@/lib/user-ai-settings", () => mockSettingsService);

import { DELETE, GET, PUT } from "@/app/api/ai/settings/route";

describe("/api/ai/settings", () => {
  beforeEach(() => vi.clearAllMocks());

  it("handles GET, PUT, and DELETE with auth", async () => {
    mockRequireUser.mockResolvedValueOnce(NextResponse.json({ error: "Unauthorized" }, { status: 401 }));
    const unauth = await GET(new Request("http://localhost/api/ai/settings"));
    expect(unauth.status).toBe(401);

    mockRequireUser.mockResolvedValue({ userId: "u1", email: "a@b.com", name: "Al" });
    mockSettingsService.getUserAiSettingsView.mockResolvedValueOnce({
      hasCustomKey: false,
      maskedKey: null,
      model: null,
      defaultModel: "gemini-3.5-flash-lite",
      hasServerDefaultKey: true,
    });

    const getRes = await GET(new Request("http://localhost/api/ai/settings"));
    expect(getRes.status).toBe(200);
    expect((await getRes.json()).settings.defaultModel).toBe("gemini-3.5-flash-lite");

    mockSettingsService.upsertUserAiSettings.mockResolvedValueOnce({
      ok: true,
      settings: {
        hasCustomKey: true,
        maskedKey: "AIza••••9876",
        model: "gemini-2.5-pro",
        defaultModel: "gemini-3.5-flash-lite",
        hasServerDefaultKey: true,
      },
    });
    const putRes = await PUT(
      new Request("http://localhost/api/ai/settings", {
        method: "PUT",
        body: JSON.stringify({ apiKey: "AIzaSyPersonalKey9876", model: "gemini-2.5-pro" }),
      })
    );
    expect(putRes.status).toBe(200);
    expect((await putRes.json()).settings.maskedKey).toBe("AIza••••9876");

    mockSettingsService.clearUserAiSettings.mockResolvedValueOnce({
      hasCustomKey: false,
      maskedKey: null,
      model: null,
      defaultModel: "gemini-3.5-flash-lite",
      hasServerDefaultKey: true,
    });
    const delRes = await DELETE(
      new Request("http://localhost/api/ai/settings", { method: "DELETE" })
    );
    expect(delRes.status).toBe(200);
    expect((await delRes.json()).settings.hasCustomKey).toBe(false);
  });
});
