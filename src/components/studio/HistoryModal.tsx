"use client";

import type { Revision } from "./types";

interface DiffLine {
  type: "add" | "del" | "same";
  text: string;
}

interface HistoryModalProps {
  chapterTitle: string;
  revisions: Revision[];
  snapshotNote: string;
  compareRevId: string | null;
  comparedRevision: Revision | null;
  revisionDiff: DiffLine[];
  onChangeSnapshotNote: (note: string) => void;
  onCreateSnapshot: () => void;
  onToggleCompare: (revId: string) => void;
  onRestoreRevision: (revId: string) => void;
  onClose: () => void;
}

export default function HistoryModal({
  chapterTitle,
  revisions,
  snapshotNote,
  compareRevId,
  comparedRevision,
  revisionDiff,
  onChangeSnapshotNote,
  onCreateSnapshot,
  onToggleCompare,
  onRestoreRevision,
  onClose,
}: HistoryModalProps) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: 680 }} onClick={(e) => e.stopPropagation()}>
        <div className="section-header">
          <h3 style={{ margin: 0 }}>Version History — {chapterTitle}</h3>
          <button className="btn" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="topbar-group" style={{ marginBottom: 14 }}>
          <input
            className="text-input"
            style={{ flex: 1 }}
            placeholder="Snapshot note (e.g. Before rewrite)"
            value={snapshotNote}
            onChange={(e) => onChangeSnapshotNote(e.target.value)}
          />
          <button className="btn btn-primary" onClick={onCreateSnapshot}>
            Save Snapshot
          </button>
        </div>

        {revisions.length === 0 ? (
          <div className="item-meta">No snapshots yet. Save one above!</div>
        ) : (
          <ul className="item-list">
            {revisions.map((rev) => (
              <li key={rev.id} className="item-row" style={{ cursor: "default" }}>
                <div>
                  <div style={{ fontWeight: 600 }}>{rev.note || "Snapshot"}</div>
                  <div className="item-meta">
                    {new Date(rev.createdAt).toLocaleString()} • {rev.wordCount.toLocaleString()} words
                  </div>
                </div>
                <div className="topbar-group">
                  <button className="btn" onClick={() => onToggleCompare(rev.id)}>
                    {compareRevId === rev.id ? "Hide Diff" : "Compare"}
                  </button>
                  <button className="btn" onClick={() => onRestoreRevision(rev.id)}>
                    Restore
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        {comparedRevision && (
          <div style={{ marginTop: 14 }}>
            <div className="item-meta" style={{ marginBottom: 6 }}>
              Comparing snapshot ({comparedRevision.note}) → Current Draft:
            </div>
            <div className="diff-box">
              {revisionDiff.map((line, i) => (
                <div
                  key={i}
                  className={
                    line.type === "add"
                      ? "diff-add"
                      : line.type === "del"
                        ? "diff-del"
                        : "diff-same"
                  }
                >
                  {line.type === "add" ? "+ " : line.type === "del" ? "- " : "  "}
                  {line.text || " "}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
