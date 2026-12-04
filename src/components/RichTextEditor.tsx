"use client";

import { useEffect } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import TextAlign from "@tiptap/extension-text-align";
import { TextStyle } from "@tiptap/extension-text-style";
import FontFamily from "@tiptap/extension-font-family";
import Placeholder from "@tiptap/extension-placeholder";
import { markdownToBodyHtml } from "@/lib/markdown";

interface RichTextEditorProps {
  value: string;
  fontSize: number;
  defaultFontFamily: string;
  typewriterMode: boolean;
  onChange: (html: string) => void;
  onToggleFind: () => void;
  onSaveSnapshot: () => void;
  onSelectionChange?: (selectedText: string) => void;
}

const FONT_OPTIONS = [
  { label: "Georgia (Serif)", value: "Georgia, serif" },
  { label: "Palatino (Book)", value: '"Palatino Linotype", "Book Antiqua", Palatino, serif' },
  { label: "Garamond (Classic)", value: "Garamond, Baskerville, serif" },
  { label: "Inter / Sans", value: "Inter, system-ui, sans-serif" },
  { label: "Monospace", value: "ui-monospace, SFMono-Regular, Menlo, monospace" },
];

export default function RichTextEditor({
  value,
  fontSize,
  defaultFontFamily,
  typewriterMode,
  onChange,
  onToggleFind,
  onSaveSnapshot,
  onSelectionChange,
}: RichTextEditorProps) {
  const initialHtml = markdownToBodyHtml(value);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit,
      Underline,
      TextStyle,
      FontFamily,
      TextAlign.configure({
        types: ["heading", "paragraph"],
      }),
      Placeholder.configure({
        placeholder: "Begin writing your chapter...",
      }),
    ],
    content: initialHtml,
    editorProps: {
      attributes: {
        class: "tiptap-prose",
      },
      handleKeyDown: (_view, event) => {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "f") {
          event.preventDefault();
          onToggleFind();
          return true;
        }
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
          event.preventDefault();
          onSaveSnapshot();
          return true;
        }
        return false;
      },
    },
    onUpdate: ({ editor: ed }) => {
      onChange(ed.getHTML());
      if (typewriterMode) {
        requestAnimationFrame(() => {
          const sel = window.getSelection();
          const node = sel?.anchorNode?.parentElement;
          node?.scrollIntoView({ block: "center", behavior: "smooth" });
        });
      }
    },
    onSelectionUpdate: ({ editor: ed }) => {
      if (!onSelectionChange) return;
      const { from, to } = ed.state.selection;
      const text = from === to ? "" : ed.state.doc.textBetween(from, to, "\n").trim();
      onSelectionChange(text);
    },
  });

  // Sync external value changes (switching chapters, restoring revision, replace-all)
  useEffect(() => {
    if (!editor) return;
    const targetHtml = markdownToBodyHtml(value);
    if (editor.getHTML() !== targetHtml) {
      editor.commands.setContent(targetHtml, { emitUpdate: false });
    }
  }, [editor, value]);

  if (!editor) {
    return null;
  }

  const currentBlock = editor.isActive("heading", { level: 1 })
    ? "h1"
    : editor.isActive("heading", { level: 2 })
      ? "h2"
      : editor.isActive("heading", { level: 3 })
        ? "h3"
        : editor.isActive("blockquote")
          ? "quote"
          : "p";

  const activeFont =
    (editor.getAttributes("textStyle").fontFamily as string | undefined) || "";

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      {/* Rich Text & Semantics Toolbar */}
      <div className="rich-toolbar">
        {/* Semantics / Block Type */}
        <select
          className="select-input"
          value={currentBlock}
          aria-label="Block Style"
          onChange={(e) => {
            const val = e.target.value;
            if (val === "p") editor.chain().focus().setParagraph().run();
            if (val === "h1") editor.chain().focus().toggleHeading({ level: 1 }).run();
            if (val === "h2") editor.chain().focus().toggleHeading({ level: 2 }).run();
            if (val === "h3") editor.chain().focus().toggleHeading({ level: 3 }).run();
            if (val === "quote") editor.chain().focus().toggleBlockquote().run();
          }}
        >
          <option value="p">Paragraph</option>
          <option value="h1">Chapter Title (H1)</option>
          <option value="h2">Scene Heading (H2)</option>
          <option value="h3">Subheading (H3)</option>
          <option value="quote">Blockquote</option>
        </select>

        {/* Font Family */}
        <select
          className="select-input"
          value={activeFont}
          aria-label="Font Family"
          onChange={(e) => {
            const font = e.target.value;
            if (!font) {
              editor.chain().focus().unsetFontFamily().run();
            } else {
              editor.chain().focus().setFontFamily(font).run();
            }
          }}
        >
          <option value="">Default Font</option>
          {FONT_OPTIONS.map((f) => (
            <option key={f.value} value={f.value}>
              {f.label}
            </option>
          ))}
        </select>

        {/* Inline Formatting */}
        <button
          type="button"
          className={`btn ${editor.isActive("bold") ? "active" : ""}`}
          onClick={() => editor.chain().focus().toggleBold().run()}
          title="Bold (Ctrl+B)"
        >
          <strong>B</strong>
        </button>
        <button
          type="button"
          className={`btn ${editor.isActive("italic") ? "active" : ""}`}
          onClick={() => editor.chain().focus().toggleItalic().run()}
          title="Italic (Ctrl+I)"
        >
          <em>I</em>
        </button>
        <button
          type="button"
          className={`btn ${editor.isActive("underline") ? "active" : ""}`}
          onClick={() => editor.chain().focus().toggleUnderline().run()}
          title="Underline (Ctrl+U)"
        >
          <u>U</u>
        </button>
        <button
          type="button"
          className={`btn ${editor.isActive("strike") ? "active" : ""}`}
          onClick={() => editor.chain().focus().toggleStrike().run()}
          title="Strikethrough"
        >
          <s>S</s>
        </button>

        {/* Lists & Scene Break */}
        <button
          type="button"
          className={`btn ${editor.isActive("bulletList") ? "active" : ""}`}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
          title="Bullet List"
        >
          • List
        </button>
        <button
          type="button"
          className={`btn ${editor.isActive("orderedList") ? "active" : ""}`}
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
          title="Numbered List"
        >
          1. List
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => editor.chain().focus().setHorizontalRule().run()}
          title="Insert Scene Break"
        >
          ― Break
        </button>

        {/* Alignment */}
        <button
          type="button"
          className={`btn ${editor.isActive({ textAlign: "left" }) ? "active" : ""}`}
          onClick={() => editor.chain().focus().setTextAlign("left").run()}
          title="Align Left"
        >
          ⬅
        </button>
        <button
          type="button"
          className={`btn ${editor.isActive({ textAlign: "center" }) ? "active" : ""}`}
          onClick={() => editor.chain().focus().setTextAlign("center").run()}
          title="Align Center"
        >
          ⬌
        </button>
        <button
          type="button"
          className={`btn ${editor.isActive({ textAlign: "right" }) ? "active" : ""}`}
          onClick={() => editor.chain().focus().setTextAlign("right").run()}
          title="Align Right"
        >
          ➡
        </button>
        <button
          type="button"
          className={`btn ${editor.isActive({ textAlign: "justify" }) ? "active" : ""}`}
          onClick={() => editor.chain().focus().setTextAlign("justify").run()}
          title="Justify"
        >
          ☰
        </button>

        {/* Undo / Redo */}
        <button
          type="button"
          className="btn"
          onClick={() => editor.chain().focus().undo().run()}
          disabled={!editor.can().undo()}
          title="Undo (Ctrl+Z)"
        >
          ↩
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => editor.chain().focus().redo().run()}
          disabled={!editor.can().redo()}
          title="Redo (Ctrl+Y)"
        >
          ↪
        </button>
      </div>

      {/* Editable Document Surface */}
      <div
        className="pane"
        style={{
          fontSize: `${fontSize}px`,
          fontFamily: defaultFontFamily,
          paddingBottom: typewriterMode ? "35vh" : "48px",
        }}
        onClick={() => editor.commands.focus()}
      >
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}
