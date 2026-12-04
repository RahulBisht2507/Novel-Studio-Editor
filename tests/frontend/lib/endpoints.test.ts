import { describe, expect, it } from "vitest";
import { API_ENDPOINTS } from "@/lib/endpoints";

describe("API_ENDPOINTS", () => {
  it("builds static and parameterized endpoints safely", () => {
    expect(API_ENDPOINTS.auth.login).toBe("/api/auth/login");
    expect(API_ENDPOINTS.ai.chat).toBe("/api/ai/chat");
    expect(API_ENDPOINTS.novels.byId("n1")).toBe("/api/novels/n1");
    expect(API_ENDPOINTS.novels.search("n1", "clock tower")).toBe(
      "/api/novels/n1/search?q=clock%20tower"
    );
    expect(API_ENDPOINTS.novels.aiChat("n1")).toBe("/api/novels/n1/ai-chat");
    expect(API_ENDPOINTS.novels.aiChat("n1", "s2")).toBe("/api/novels/n1/ai-chat?sessionId=s2");
    expect(API_ENDPOINTS.chapters.restoreRevision("c1", "r1")).toBe(
      "/api/chapters/c1/revisions/r1/restore"
    );
    expect(API_ENDPOINTS.lore.byId("l1")).toBe("/api/lore/l1");
  });
});
