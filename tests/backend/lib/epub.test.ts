import { describe, expect, it } from "vitest";
import { generateEpubBuffer } from "@/lib/epub";

describe("epub", () => {
  it("generates a non-empty EPUB zip buffer", async () => {
    const buf = await generateEpubBuffer("The Merchant of Time", "Author", [
      { id: "c1", title: "Chapter 1", content: "Time is currency." },
    ]);
    expect(buf.byteLength).toBeGreaterThan(200);
    expect(buf[0]).toBe(0x50);
    expect(buf[1]).toBe(0x4b);
  });
});
