// @vitest-environment jsdom
import { createRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

import MarkdownEditor, { type MarkdownEditorHandle } from "@/components/MarkdownEditor";

describe("MarkdownEditor", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders editor and exposes applyFormat imperative handle", () => {
    const ref = createRef<MarkdownEditorHandle>();
    const onChange = vi.fn();

    render(
      <MarkdownEditor
        ref={ref}
        value="Initial text"
        fontSize={16}
        typewriterMode={false}
        onChange={onChange}
        onToggleFind={vi.fn()}
        onSaveSnapshot={vi.fn()}
      />
    );

    expect(ref.current).not.toBeNull();
    ref.current?.applyFormat("bold");
    expect(onChange).toHaveBeenCalledWith(expect.stringContaining("**bold text**"));
  });
});
