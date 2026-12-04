"use client";

import type { ImportItem } from "./types";

interface ImportModalProps {
  novelTitle?: string;
  importFiles: ImportItem[];
  importing: boolean;
  onSelectFiles: (files: FileList | null) => void;
  onChangeItemKind: (index: number, kind: ImportItem["kind"]) => void;
  onConfirmImport: () => void;
  onClose: () => void;
}

export default function ImportModal({
  novelTitle,
  importFiles,
  importing,
  onSelectFiles,
  onChangeItemKind,
  onConfirmImport,
  onClose,
}: ImportModalProps) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="section-header">
          <h3 style={{ margin: 0 }}>Import Markdown Files</h3>
          <button className="btn" onClick={onClose}>
            ✕
          </button>
        </div>
        <p className="item-meta">
          Select your `.md` files (chapters, `story-bible.md`, or character sheets) to import into {novelTitle}.
        </p>
        <input
          type="file"
          multiple
          accept=".md,.txt"
          onChange={(e) => onSelectFiles(e.target.files)}
          style={{ marginBottom: 12 }}
        />
        {importFiles.length > 0 && (
          <>
            <ul className="item-list" style={{ marginBottom: 12 }}>
              {importFiles.map((f, idx) => (
                <li key={`${f.title}-${idx}`} className="item-row" style={{ cursor: "default" }}>
                  <span style={{ flex: 1 }}>{f.title}</span>
                  <select
                    className="select-input"
                    value={f.kind}
                    onChange={(e) => onChangeItemKind(idx, e.target.value as ImportItem["kind"])}
                  >
                    <option value="chapter">Chapter</option>
                    <option value="story_bible">Story Bible</option>
                    <option value="character">Character</option>
                  </select>
                </li>
              ))}
            </ul>
            <button
              className="btn btn-primary"
              disabled={importing}
              onClick={onConfirmImport}
            >
              {importing ? "Importing..." : `Import ${importFiles.length} file(s)`}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
