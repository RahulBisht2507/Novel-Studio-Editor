import { describe, expect, it } from "vitest";
import { diffLines } from "@/lib/diff";

describe("diffLines", () => {
  it("computes added, removed, and unchanged lines", () => {
    const diff = diffLines("Line 1\nOld line\nLine 3", "Line 1\nNew line\nLine 3");
    expect(diff).toEqual([
      { type: "same", text: "Line 1" },
      { type: "del", text: "Old line" },
      { type: "add", text: "New line" },
      { type: "same", text: "Line 3" },
    ]);
  });
});
