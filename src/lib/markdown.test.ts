import { describe, expect, it } from "vitest";
import { countWords, extractOutline, htmlToMarkdown, markdownToBodyHtml } from "./markdown";
import { generateEpubBuffer } from "./epub";
import { signJwt, verifyJwt } from "./auth";
import { diffLines } from "./diff";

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

describe("epub export", () => {
  it("generates a non-empty EPUB zip buffer", async () => {
    const buf = await generateEpubBuffer("The Merchant of Time", "Author", [
      { id: "c1", title: "Chapter 1", content: "Time is currency." },
    ]);
    expect(buf.byteLength).toBeGreaterThan(200);
    expect(buf[0]).toBe(0x50);
    expect(buf[1]).toBe(0x4b);
  });
});

describe("jwt auth", () => {
  it("signs and verifies JWT payloads", async () => {
    const token = await signJwt({
      userId: "user_123",
      email: "author@example.com",
      name: "Author",
    });
    const decoded = await verifyJwt(token);
    expect(decoded).toEqual({
      userId: "user_123",
      email: "author@example.com",
      name: "Author",
    });
  });
});

describe("version diff helper", () => {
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
