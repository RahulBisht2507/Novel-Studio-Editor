// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { screen } from "@testing-library/dom";
import "@testing-library/jest-dom/vitest";

vi.mock("@tiptap/react", () => ({
  useEditor: () => ({
    getHTML: () => "<p>Hello</p>",
    isActive: () => false,
    getAttributes: () => ({}),
    can: () => ({ undo: () => true, redo: () => true }),
    commands: { setContent: vi.fn() },
    chain: () => {
      const chainObj: Record<string, unknown> = {};
      const ret = () => chainObj;
      chainObj.focus = ret;
      chainObj.setParagraph = ret;
      chainObj.toggleHeading = ret;
      chainObj.toggleBold = ret;
      chainObj.toggleItalic = ret;
      chainObj.toggleUnderline = ret;
      chainObj.toggleStrike = ret;
      chainObj.toggleBlockquote = ret;
      chainObj.toggleBulletList = ret;
      chainObj.toggleOrderedList = ret;
      chainObj.setHorizontalRule = ret;
      chainObj.setTextAlign = ret;
      chainObj.setFontFamily = ret;
      chainObj.run = vi.fn();
      return chainObj;
    },
  }),
  EditorContent: () => <div data-testid="tiptap-content" />,
}));

import RichTextEditor from "@/components/RichTextEditor";

describe("RichTextEditor", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders toolbar and editor content", () => {
    render(
      <RichTextEditor
        value="# Chapter 1"
        fontSize={18}
        defaultFontFamily="Georgia, serif"
        typewriterMode={false}
        onChange={vi.fn()}
        onToggleFind={vi.fn()}
        onSaveSnapshot={vi.fn()}
      />
    );

    expect(screen.getByTestId("tiptap-content")).toBeInTheDocument();
  });
});
