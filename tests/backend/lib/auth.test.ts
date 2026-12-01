import { afterEach, describe, expect, it, vi } from "vitest";

const { mockCookiesGet } = vi.hoisted(() => ({
  mockCookiesGet: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: mockCookiesGet,
  })),
}));

import {
  AUTH_COOKIE_NAME,
  authCookieOptions,
  getSessionUser,
  hashPassword,
  signJwt,
  verifyJwt,
  verifyPassword,
} from "@/lib/auth";

describe("auth", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    mockCookiesGet.mockReset();
  });

  it("hashes and verifies passwords with bcrypt", async () => {
    const hash = await hashPassword("secret123");
    expect(hash).not.toBe("secret123");
    expect(await verifyPassword("secret123", hash)).toBe(true);
    expect(await verifyPassword("wrong", hash)).toBe(false);
  });

  it("signs and verifies JWT payloads and rejects invalid tokens", async () => {
    const token = await signJwt({
      userId: "user_123",
      email: "author@example.com",
      name: "Author",
    });
    expect(await verifyJwt(token)).toEqual({
      userId: "user_123",
      email: "author@example.com",
      name: "Author",
    });
    expect(await verifyJwt("not-a-valid-token")).toBeNull();
  });

  it("throws in production if JWT_SECRET is missing", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("JWT_SECRET", "");
    await expect(
      signJwt({ userId: "u1", email: "a@b.com", name: "A" })
    ).rejects.toThrow("JWT_SECRET");
  });

  it("extracts session user from Authorization header or cookie", async () => {
    const token = await signJwt({ userId: "u1", email: "a@b.com", name: "Author" });
    const req = new Request("http://localhost/api/test", {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(await getSessionUser(req)).toEqual({
      userId: "u1",
      email: "a@b.com",
      name: "Author",
    });

    mockCookiesGet.mockReturnValue({ value: token });
    expect(await getSessionUser()).toEqual({
      userId: "u1",
      email: "a@b.com",
      name: "Author",
    });

    mockCookiesGet.mockReturnValue(undefined);
    expect(await getSessionUser()).toBeNull();
  });

  it("builds authCookieOptions with expected defaults", () => {
    const opts = authCookieOptions();
    expect(opts.name).toBe(AUTH_COOKIE_NAME);
    expect(opts.httpOnly).toBe(true);
    expect(opts.path).toBe("/");
    expect(authCookieOptions(0).maxAge).toBe(0);
  });
});
