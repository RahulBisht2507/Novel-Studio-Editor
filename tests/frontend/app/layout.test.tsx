// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";

vi.mock("next/font/google", () => ({
  Inter: () => ({ variable: "font-sans-mock" }),
  Lora: () => ({ variable: "font-serif-mock" }),
}));

import RootLayout, { metadata } from "@/app/layout";

describe("RootLayout", () => {
  it("exports metadata and renders html root with children", () => {
    expect(metadata.title).toContain("Novel Studio");
    const tree = RootLayout({ children: <div>Child Content</div> });
    expect(tree.props.lang).toBe("en");
  });
});
