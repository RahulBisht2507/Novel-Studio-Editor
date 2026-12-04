"use client";

import type { Novel, OutlineHeading } from "./types";

interface ChapterSidebarProps {
  activeNovel: Novel | null;
  activeChapterId: string | null;
  totalNovelWords: number;
  outline: OutlineHeading[];
  sessionDelta: number;
  dailyGoal: number;
  goalPct: number;
  onSelectChapter: (chapterId: string) => void;
  onCreateChapter: () => void;
  onMoveChapter: (index: number, direction: -1 | 1) => void;
  onDeleteChapter: (chapterId: string) => void;
  onOpenImport: () => void;
  onUploadCover: (file: File | null) => void;
}

export default function ChapterSidebar({
  activeNovel,
  activeChapterId,
  totalNovelWords,
  outline,
  sessionDelta,
  dailyGoal,
  goalPct,
  onSelectChapter,
  onCreateChapter,
  onMoveChapter,
  onDeleteChapter,
  onOpenImport,
  onUploadCover,
}: ChapterSidebarProps) {
  return (
    <aside className="sidebar">
      {activeNovel && (
        <div className="sidebar-section" style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {activeNovel.coverImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={activeNovel.coverImage} alt="Cover" className="thumb-preview" />
          ) : (
            <div className="thumb-preview" style={{ display: "grid", placeItems: "center", fontSize: 18 }}>
              📕
            </div>
          )}
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {activeNovel.title}
            </div>
            <label className="item-meta" style={{ cursor: "pointer", textDecoration: "underline" }}>
              Upload Cover
              <input
                type="file"
                accept="image/*"
                style={{ display: "none" }}
                onChange={(e) => onUploadCover(e.target.files?.[0] ?? null)}
              />
            </label>
          </div>
        </div>
      )}

      <div className="sidebar-section">
        <div className="section-header">
          <h2 className="section-title">Chapters</h2>
          <div className="topbar-group">
            <button className="btn" onClick={onOpenImport} title="Import .md files">
              Import
            </button>
            <button className="btn" onClick={onCreateChapter}>
              + New
            </button>
          </div>
        </div>
        <ul className="item-list">
          {activeNovel?.chapters.map((ch, idx) => (
            <li
              key={ch.id}
              className={`item-row ${ch.id === activeChapterId ? "active" : ""}`}
              onClick={() => onSelectChapter(ch.id)}
            >
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {ch.title}
                </div>
                <div className="item-meta">{ch.wordCount.toLocaleString()} words</div>
              </div>
              <div className="topbar-group" style={{ gap: 2 }}>
                <button
                  className="btn"
                  style={{ padding: "2px 5px", fontSize: 10 }}
                  disabled={idx === 0}
                  onClick={(e) => {
                    e.stopPropagation();
                    onMoveChapter(idx, -1);
                  }}
                  title="Move Up"
                >
                  ▲
                </button>
                <button
                  className="btn"
                  style={{ padding: "2px 5px", fontSize: 10 }}
                  disabled={idx === activeNovel.chapters.length - 1}
                  onClick={(e) => {
                    e.stopPropagation();
                    onMoveChapter(idx, 1);
                  }}
                  title="Move Down"
                >
                  ▼
                </button>
                {activeNovel.chapters.length > 1 && (
                  <button
                    className="btn btn-danger"
                    style={{ padding: "2px 5px", fontSize: 10 }}
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteChapter(ch.id);
                    }}
                  >
                    ✕
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
        <div className="item-meta" style={{ marginTop: 8 }}>
          Novel Total: {totalNovelWords.toLocaleString()} words
        </div>
      </div>

      <div className="sidebar-section">
        <div className="section-header">
          <h2 className="section-title">Outline</h2>
        </div>
        {outline.length === 0 ? (
          <div className="item-meta">Use # or ## headings to build an outline.</div>
        ) : (
          <ul className="item-list">
            {outline.map((h, i) => (
              <li
                key={`${h.line}-${i}`}
                className="item-meta"
                style={{ paddingLeft: (h.level - 1) * 10 }}
              >
                {h.text}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="sidebar-section">
        <div className="section-header">
          <h2 className="section-title">Session Goal</h2>
          <span className="item-meta">{goalPct}%</span>
        </div>
        <div className="item-meta" style={{ marginBottom: 6 }}>
          +{sessionDelta.toLocaleString()} / {dailyGoal.toLocaleString()} words
        </div>
        <div style={{ height: 6, background: "var(--bg-elevated)", borderRadius: 4, overflow: "hidden" }}>
          <div style={{ width: `${goalPct}%`, height: "100%", background: "var(--accent)" }} />
        </div>
      </div>
    </aside>
  );
}
