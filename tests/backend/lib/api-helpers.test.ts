import { afterEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";

const { mockCookiesGet } = vi.hoisted(() => ({
  mockCookiesGet: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: mockCookiesGet,
  })),
}));

import { signJwt } from "@/lib/auth";
import { jsonError, jsonOk, requireUser } from "@/lib/api-helpers";

describe("api-helpers", () => {
  afterEach(() => {
    mockCookiesGet.mockReset();
  });

  it("creates jsonOk and jsonError responses", async () => {
    const okRes = jsonOk({ hello: "world" }, 201);
    expect(okRes.status).toBe(201);
    expect(await okRes.json()).toEqual({ hello: "world" });

    const errRes = jsonError("Bad request", 400);
    expect(errRes.status).toBe(400);
    expect(await errRes.json()).toEqual({ error: "Bad request" });
  });

  it("requireUser returns 401 when unauthenticated and payload when authenticated", async () => {
    mockCookiesGet.mockReturnValue(undefined);
    const unauth = await requireUser(new Request("http://localhost/api/test"));
    expect(unauth).toBeInstanceOf(NextResponse);
    expect((unauth as NextResponse).status).toBe(401);

    const token = await signJwt({ userId: "u2", email: "u2@b.com", name: "Two" });
    const auth = await requireUser(
      new Request("http://localhost/api/test", {
        headers: { Authorization: `Bearer ${token}` },
      })
    );
    expect(auth).toEqual({ userId: "u2", email: "u2@b.com", name: "Two" });
  });
});
