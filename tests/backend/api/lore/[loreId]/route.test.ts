import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockRequireUser, mockPrisma } = vi.hoisted(() => ({
  mockRequireUser: vi.fn(),
  mockPrisma: { loreEntry: { findFirst: vi.fn(), update: vi.fn(), delete: vi.fn() } },
}));

vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/api-helpers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api-helpers")>();
  return { ...actual, requireUser: mockRequireUser };
});

import { DELETE, GET, PATCH } from "@/app/api/lore/[loreId]/route";

const ctx = (loreId = "l1") => ({ params: Promise.resolve({ loreId }) });

describe("/api/lore/[loreId]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireUser.mockResolvedValue({ userId: "u1", email: "a@b.com", name: "Author" });
  });

  it("handles GET, PATCH, and DELETE", async () => {
    const entry = { id: "l1", title: "Magic", content: "Rules", metadata: "{}", orderIndex: 0 };
    mockPrisma.loreEntry.findFirst.mockResolvedValue(entry);
    expect((await GET(new Request("http://localhost/api/lore/l1"), ctx())).status).toBe(200);

    mockPrisma.loreEntry.update.mockResolvedValue({ ...entry, title: "Updated" });
    expect((await PATCH(new Request("http://localhost/api/lore/l1", { method: "PATCH", body: JSON.stringify({ title: "Updated" }) }), ctx())).status).toBe(200);

    expect(await (await DELETE(new Request("http://localhost/api/lore/l1", { method: "DELETE" }), ctx())).json()).toEqual({ deleted: true });
  });
});
