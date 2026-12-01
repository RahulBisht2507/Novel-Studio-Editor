import { describe, expect, it } from "vitest";
import { countWords, extractOutline, htmlToMarkdown, markdownToBodyHtml } from "@/lib/markdown";

describe("markdown helpers", () => {
  it("counts words ignoring markdown symbols", () => {
    expect(countWords("# Chapter 1\n\nHello **brave** *new* world.")).toBe(6);
    expect(countWords("   ")).toBe(0);
  });

  it("extracts heading outline", () => {
    const outline = extractOutline("# Chapter 1\nSome text\n## Scene A\n### Beat");
    expect(outline).toEqual([
      { level: 1, text: "Chapter 1", line: 1 },
      { level: 2, text: "Scene A", line: 3 },
      { level: 3, text: "Beat", line: 4 },
    ]);
  });

  it("renders markdown paragraphs and formatting to HTML", () => {
    const html = markdownToBodyHtml("## Scene 1\n\nA **bold** move.\n\n---");
    expect(html).toContain("<h2>Scene 1</h2>");
    expect(html).toContain("<p>A <strong>bold</strong> move.</p>");
    expect(html).toContain("<hr />");
  });

  it("handles rich-text HTML word counts, outline, and markdown conversion", () => {
    const html = "<h1>Chapter One</h1><p>Hello <strong>rich</strong> <em>world</em>.</p>";
    expect(countWords(html)).toBe(5);
    expect(extractOutline(html)).toEqual([{ level: 1, text: "Chapter One", line: 1 }]);
    expect(htmlToMarkdown(html)).toContain("# Chapter One");
    expect(htmlToMarkdown(html)).toContain("Hello **rich** *world*.");
  });
});
