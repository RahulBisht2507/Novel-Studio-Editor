import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockPrisma, mockAuth } = vi.hoisted(() => ({
  mockPrisma: {
    user: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
  },
  mockAuth: {
    verifyPassword: vi.fn(),
    hashPassword: vi.fn(),
  },
}));

vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/auth", () => mockAuth);

import { updateUserProfile } from "@/lib/user-profile";

describe("updateUserProfile", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("validates name and updates profile", async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: "u1",
      email: "a@b.com",
      name: "Old Name",
      passwordHash: "hashed",
    });
    const bad = await updateUserProfile("u1", { name: "   " });
    expect(bad).toMatchObject({ ok: false, status: 400 });

    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: "u1",
      email: "a@b.com",
      name: "Old Name",
      passwordHash: "hashed",
    });
    mockPrisma.user.update.mockResolvedValueOnce({
      id: "u1",
      email: "a@b.com",
      name: "New Name",
    });

    const ok = await updateUserProfile("u1", { name: "  New Name  " });
    expect(ok).toEqual({
      ok: true,
      user: { userId: "u1", email: "a@b.com", name: "New Name" },
    });
  });

  it("verifies current password before updating password", async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: "u1",
      email: "a@b.com",
      name: "Al",
      passwordHash: "hashed",
    });
    mockAuth.verifyPassword.mockResolvedValueOnce(false);

    const wrong = await updateUserProfile("u1", {
      currentPassword: "wrong",
      newPassword: "new-secure-password",
    });
    expect(wrong).toMatchObject({ ok: false, status: 403 });

    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: "u1",
      email: "a@b.com",
      name: "Al",
      passwordHash: "hashed",
    });
    mockAuth.verifyPassword.mockResolvedValueOnce(true);
    mockAuth.hashPassword.mockResolvedValueOnce("new-hashed");
    mockPrisma.user.update.mockResolvedValueOnce({
      id: "u1",
      email: "a@b.com",
      name: "Al",
    });

    const ok = await updateUserProfile("u1", {
      currentPassword: "old-password",
      newPassword: "new-secure-password",
    });
    expect(ok.ok).toBe(true);
    expect(mockPrisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { name: "Al", passwordHash: "new-hashed" },
      })
    );
  });
});
