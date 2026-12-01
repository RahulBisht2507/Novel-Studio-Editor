import { afterEach, describe, expect, it, vi } from "vitest";

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: { $queryRaw: vi.fn() },
}));

vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));

import { GET } from "@/app/api/health/route";

describe("GET /api/health", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it("reports connected or error database status", async () => {
    vi.stubEnv("DATABASE_URL", "postgresql://localhost:5432/db");
    mockPrisma.$queryRaw.mockResolvedValue([{ "?column?": 1 }]);
    expect((await (await GET()).json()).database).toBe("connected");

    mockPrisma.$queryRaw.mockRejectedValue(new Error("down"));
    expect((await (await GET()).json()).database).toBe("error");
  });
});
