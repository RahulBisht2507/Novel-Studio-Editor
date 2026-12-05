import { prisma } from "./prisma";
import { hashPassword, verifyPassword, type AuthPayload } from "./auth";

export interface UpdateUserProfileInput {
  name?: unknown;
  currentPassword?: unknown;
  newPassword?: unknown;
}

export type UpdateUserProfileResult =
  | { ok: true; user: AuthPayload }
  | { ok: false; error: string; status: number };

export async function updateUserProfile(
  userId: string,
  input: UpdateUserProfileInput
): Promise<UpdateUserProfileResult> {
  const existing = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, name: true, passwordHash: true },
  });
  if (!existing) {
    return { ok: false, error: "User not found", status: 404 };
  }

  let nextName = existing.name;
  if (input.name !== undefined) {
    if (typeof input.name !== "string") {
      return { ok: false, error: "Invalid display name", status: 400 };
    }
    const trimmed = input.name.trim();
    if (!trimmed || trimmed.length > 80) {
      return { ok: false, error: "Display name must be between 1 and 80 characters", status: 400 };
    }
    nextName = trimmed;
  }

  let nextPasswordHash = existing.passwordHash;
  const hasNewPassword = typeof input.newPassword === "string" && input.newPassword.length > 0;
  if (hasNewPassword) {
    const currentPassword =
      typeof input.currentPassword === "string" ? input.currentPassword : "";
    const newPassword = input.newPassword as string;
    if (!currentPassword) {
      return { ok: false, error: "Current password is required to set a new password", status: 400 };
    }
    if (newPassword.length < 8 || newPassword.length > 128) {
      return { ok: false, error: "New password must be between 8 and 128 characters", status: 400 };
    }
    const validCurrent = await verifyPassword(currentPassword, existing.passwordHash);
    if (!validCurrent) {
      return { ok: false, error: "Current password is incorrect", status: 403 };
    }
    nextPasswordHash = await hashPassword(newPassword);
  }

  const updated = await prisma.user.update({
    where: { id: userId },
    data: {
      name: nextName,
      passwordHash: nextPasswordHash,
    },
    select: { id: true, email: true, name: true },
  });

  return {
    ok: true,
    user: {
      userId: updated.id,
      email: updated.email,
      name: updated.name,
    },
  };
}
