import { afterEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";
import { withRequestLogging } from "@/lib/logger";

describe("withRequestLogging", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("logs successful responses and preserves status and body", async () => {
    const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
    const handler = withRequestLogging(async () => NextResponse.json({ ok: true }, { status: 201 }));

    const res = await handler(new Request("http://localhost/api/novels", { method: "POST" }));
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ ok: true });
    expect(infoSpy).toHaveBeenCalledTimes(1);
    const logged = JSON.parse(String(infoSpy.mock.calls[0][0]));
    expect(logged).toMatchObject({
      type: "api_request",
      method: "POST",
      path: "/api/novels",
      status: 201,
    });
  });

  it("catches unhandled errors, logs them, and returns 500 JSON", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const handler = withRequestLogging(async () => {
      throw new Error("boom");
    });

    const res = await handler(new Request("http://localhost/api/chapters/c1", { method: "PATCH" }));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "Internal server error" });
    expect(errorSpy).toHaveBeenCalledTimes(1);
    const logged = JSON.parse(String(errorSpy.mock.calls[0][0]));
    expect(logged).toMatchObject({
      type: "api_error",
      method: "PATCH",
      path: "/api/chapters/c1",
      status: 500,
      error: "boom",
    });
  });
});
