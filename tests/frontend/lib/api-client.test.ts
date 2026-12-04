import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, apiFetch } from "@/lib/api-client";

describe("apiFetch", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("serializes json body, sets Content-Type, and returns parsed response", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ ok: true, id: "n1" }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const data = await apiFetch<{ ok: boolean; id: string }>("/api/novels", {
      method: "POST",
      json: { title: "Clockwork" },
    });

    expect(data).toEqual({ ok: true, id: "n1" });
    const [, init] = fetchMock.mock.calls[0];
    expect((init.headers as Headers).get("Content-Type")).toBe("application/json");
    expect(init.body).toBe(JSON.stringify({ title: "Clockwork" }));
  });

  it("throws ApiError with status/code and triggers onUnauthorized on 401", async () => {
    const onUnauthorized = vi.fn();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce({
        ok: false,
        status: 401,
        json: async () => ({ error: "Unauthorized", code: "SESSION_EXPIRED" }),
      })
    );

    await expect(
      apiFetch("/api/novels", { onUnauthorized })
    ).rejects.toMatchObject({
      name: "ApiError",
      status: 401,
      code: "SESSION_EXPIRED",
      message: "Unauthorized",
    });
    expect(onUnauthorized).toHaveBeenCalledTimes(1);

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce({
        ok: false,
        status: 500,
        json: async () => {
          throw new Error("not json");
        },
      })
    );
    await expect(apiFetch("/api/novels")).rejects.toBeInstanceOf(ApiError);
  });
});
