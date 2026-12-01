import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { mockRequireUser } = vi.hoisted(() => ({
  mockRequireUser: vi.fn(),
}));

vi.mock("@/lib/api-helpers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api-helpers")>();
  return { ...actual, requireUser: mockRequireUser };
});

import { POST } from "@/app/api/upload/route";

describe("POST /api/upload", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireUser.mockResolvedValue({ userId: "u1", email: "a@b.com", name: "Author" });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("validates image file and falls back to inline data URL", async () => {
    vi.stubEnv("SUPABASE_URL", "");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");

    expect((await POST(new Request("http://localhost/api/upload", { method: "POST", body: new FormData() }))).status).toBe(400);

    const txtForm = new FormData();
    txtForm.append("file", new File(["hello"], "note.txt", { type: "text/plain" }));
    expect((await POST(new Request("http://localhost/api/upload", { method: "POST", body: txtForm }))).status).toBe(400);

    const imgForm = new FormData();
    imgForm.append("file", new File([new Uint8Array([1, 2, 3])], "cover.png", { type: "image/png" }));
    const res = await POST(new Request("http://localhost/api/upload", { method: "POST", body: imgForm }));
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.storage).toBe("inline");
    expect(data.url).toMatch(/^data:image\/png;base64,/);
  });
});
