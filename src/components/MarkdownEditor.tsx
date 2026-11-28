"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import { EditorState, Compartment } from "@codemirror/state";
import { EditorView, keymap, placeholder } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { markdown } from "@codemirror/lang-markdown";
import { defaultHighlightStyle, syntaxHighlighting } from "@codemirror/language";

export interface MarkdownEditorHandle {
  applyFormat: (fmt: "bold" | "italic" | "h1" | "h2" | "hr") => void;
  focus: () => void;
}

interface MarkdownEditorProps {
  value: string;
  fontSize: number;
  typewriterMode: boolean;
  onChange: (nextValue: string) => void;
  onToggleFind: () => void;
  onSaveSnapshot: () => void;
}

const themeCompartment = new Compartment();

const MarkdownEditor = forwardRef<MarkdownEditorHandle, MarkdownEditorProps>(
  function MarkdownEditor(
    { value, fontSize, typewriterMode, onChange, onToggleFind, onSaveSnapshot },
    ref
  ) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const viewRef = useRef<EditorView | null>(null);

    const onChangeRef = useRef(onChange);
    const onToggleFindRef = useRef(onToggleFind);
    const onSaveSnapshotRef = useRef(onSaveSnapshot);
    const typewriterRef = useRef(typewriterMode);

    onChangeRef.current = onChange;
    onToggleFindRef.current = onToggleFind;
    onSaveSnapshotRef.current = onSaveSnapshot;
    typewriterRef.current = typewriterMode;

    const applyFormatToView = (
      view: EditorView,
      fmt: "bold" | "italic" | "h1" | "h2" | "hr"
    ) => {
      const { from, to } = view.state.selection.main;
      const selected = view.state.sliceDoc(from, to);
      let replacement = selected;
      if (fmt === "bold") replacement = `**${selected || "bold text"}**`;
      if (fmt === "italic") replacement = `*${selected || "italic text"}*`;
      if (fmt === "h1") replacement = `# ${selected || "Chapter Heading"}`;
      if (fmt === "h2") replacement = `## ${selected || "Scene Heading"}`;
      if (fmt === "hr") replacement = `\n---\n`;

      view.dispatch({
        changes: { from, to, insert: replacement },
        selection: { anchor: from, head: from + replacement.length },
      });
      view.focus();
    };

    useImperativeHandle(ref, () => ({
      applyFormat: (fmt) => {
        if (viewRef.current) applyFormatToView(viewRef.current, fmt);
      },
      focus: () => {
        viewRef.current?.focus();
      },
    }));

    useEffect(() => {
      if (!containerRef.current) return;

      const customKeymap = keymap.of([
        {
          key: "Mod-b",
          run: (view) => {
            applyFormatToView(view, "bold");
            return true;
          },
        },
        {
          key: "Mod-i",
          run: (view) => {
            applyFormatToView(view, "italic");
            return true;
          },
        },
        {
          key: "Mod-f",
          run: () => {
            onToggleFindRef.current();
            return true;
          },
        },
        {
          key: "Mod-s",
          run: () => {
            onSaveSnapshotRef.current();
            return true;
          },
        },
      ]);

      const state = EditorState.create({
        doc: value,
        extensions: [
          history(),
          markdown(),
          syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
          EditorView.lineWrapping,
          placeholder("Begin writing your chapter in Markdown..."),
          customKeymap,
          keymap.of([...defaultKeymap, ...historyKeymap]),
          themeCompartment.of(
            EditorView.theme({
              "&": {
                fontSize: `${fontSize}px`,
                backgroundColor: "transparent",
                color: "var(--text-main)",
                height: "100%",
              },
              ".cm-scroller": {
                fontFamily: '"Georgia", "Times New Roman", serif',
                lineHeight: "1.8",
                overflow: "auto",
              },
              ".cm-content": {
                maxWidth: "740px",
                margin: "0 auto",
                padding: typewriterMode ? "35vh 0" : "12px 0",
                caretColor: "var(--accent)",
              },
              ".cm-cursor": {
                borderLeftColor: "var(--accent)",
              },
              "&.cm-focused": {
                outline: "none",
              },
              ".cm-activeLine": {
                backgroundColor: "rgba(255, 255, 255, 0.03)",
              },
            })
          ),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) {
              onChangeRef.current(update.state.doc.toString());
            }
            if (typewriterRef.current && (update.docChanged || update.selectionSet)) {
              const head = update.state.selection.main.head;
              requestAnimationFrame(() => {
                update.view.dispatch({
                  effects: EditorView.scrollIntoView(head, { y: "center" }),
                });
              });
            }
          }),
        ],
      });

      const view = new EditorView({
        state,
        parent: containerRef.current,
      });
      viewRef.current = view;

      return () => {
        view.destroy();
        viewRef.current = null;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Sync external value changes (chapter switch, restore, replace-all)
    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;
      const current = view.state.doc.toString();
      if (current !== value) {
        view.dispatch({
          changes: { from: 0, to: current.length, insert: value },
        });
      }
    }, [value]);

    // Update font size & typewriter padding dynamically
    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;
      view.dispatch({
        effects: themeCompartment.reconfigure(
          EditorView.theme({
            "&": {
              fontSize: `${fontSize}px`,
              backgroundColor: "transparent",
              color: "var(--text-main)",
              height: "100%",
            },
            ".cm-scroller": {
              fontFamily: '"Georgia", "Times New Roman", serif',
              lineHeight: "1.8",
              overflow: "auto",
            },
            ".cm-content": {
              maxWidth: "740px",
              margin: "0 auto",
              padding: typewriterMode ? "35vh 0" : "12px 0",
              caretColor: "var(--accent)",
            },
            ".cm-cursor": {
              borderLeftColor: "var(--accent)",
            },
            "&.cm-focused": {
              outline: "none",
            },
            ".cm-activeLine": {
              backgroundColor: "rgba(255, 255, 255, 0.03)",
            },
          })
        ),
      });
    }, [fontSize, typewriterMode]);

    return <div ref={containerRef} style={{ height: "100%", width: "100%" }} />;
  }
);

export default MarkdownEditor;
