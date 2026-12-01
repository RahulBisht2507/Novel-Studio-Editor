// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import RootLayout, { metadata } from "@/app/layout";

describe("RootLayout", () => {
  it("exports metadata and renders html root with children", () => {
    expect(metadata.title).toContain("Novel Studio");
    const tree = RootLayout({ children: <div>Child Content</div> });
    expect(tree.props.lang).toBe("en");
  });
});
