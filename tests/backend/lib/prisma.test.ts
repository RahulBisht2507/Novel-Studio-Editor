import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";

describe("prisma", () => {
  it("exports a prisma singleton client", () => {
    expect(prisma).toBeDefined();
    expect(typeof prisma.$queryRaw).toBe("function");
  });
});
