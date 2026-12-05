"use client";

import { BookOpen, ImagePlus, Plus, Sparkles, Trash2, Users } from "lucide-react";
import WritingAssistant from "../WritingAssistant";
import type { Chapter, LoreEntry, Novel } from "./types";

function parseLoreAvatar(metadata: string): string {
  try {
    const parsed = JSON.parse(metadata) as { avatarUrl?: string };
    return typeof parsed.avatarUrl === "string" ? parsed.avatarUrl : "";
  } catch {
    return "";
  }
}

interface LorePanelProps {
  activeNovel: Novel;
  activeChapter: Chapter | null;
  rightPanelMode: "LORE" | "AI";
  rightPanelWidth: number;
  resizingRight: boolean;
  activeLoreTab: "STORY_BIBLE" | "CHARACTER";
  filteredLore: LoreEntry[];
  activeLore: LoreEntry | null;
  selectedText: string;
  onStartResize: (e: React.PointerEvent<HTMLDivElement>) => void;
  onSelectLoreTab: (tab: "STORY_BIBLE" | "CHARACTER") => void;
  onSelectAiMode: () => void;
  onSelectLoreId: (id: string) => void;
  onCreateLore: () => void;
  onDeleteLore: (id: string) => void;
  onChangeLoreContent: (content: string) => void;
  onUploadLoreAvatar: (file: File | null) => void;
}

export default function LorePanel({
  activeNovel,
  activeChapter,
  rightPanelMode,
  rightPanelWidth,
  resizingRight,
  activeLoreTab,
  filteredLore,
  activeLore,
  selectedText,
  onStartResize,
  onSelectLoreTab,
  onSelectAiMode,
  onSelectLoreId,
  onCreateLore,
  onDeleteLore,
  onChangeLoreContent,
  onUploadLoreAvatar,
}: LorePanelProps) {
  return (
    <>
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize right panel"
        className={`resize-handle-x ${resizingRight ? "active" : ""}`}
        onPointerDown={onStartResize}
        title="Drag to resize panel"
      />
      <aside className="sidebar sidebar-right" style={{ width: rightPanelWidth }}>
        <div className="sidebar-section" style={{ paddingBottom: rightPanelMode === "AI" ? 10 : undefined }}>
          <div
            className="segmented-group"
            style={{ width: "100%", marginBottom: rightPanelMode === "AI" ? 0 : 12 }}
          >
            <button
              type="button"
              className={`segmented-btn ${rightPanelMode === "LORE" && activeLoreTab === "STORY_BIBLE" ? "active" : ""}`}
              style={{ flex: 1, justifyContent: "center" }}
              onClick={() => onSelectLoreTab("STORY_BIBLE")}
            >
              <BookOpen size={13} />
              <span>Story Bible</span>
            </button>
            <button
              type="button"
              className={`segmented-btn ${rightPanelMode === "LORE" && activeLoreTab === "CHARACTER" ? "active" : ""}`}
              style={{ flex: 1, justifyContent: "center" }}
              onClick={() => onSelectLoreTab("CHARACTER")}
            >
              <Users size={13} />
              <span>Characters</span>
            </button>
            <button
              type="button"
              className={`segmented-btn ${rightPanelMode === "AI" ? "active" : ""}`}
              style={{ flex: 1, justifyContent: "center" }}
              onClick={onSelectAiMode}
            >
              <Sparkles size={13} />
              <span>AI</span>
            </button>
          </div>

          {rightPanelMode === "LORE" && (
            <>
              <div className="section-header">
                <h2 className="section-title">
                  {activeLoreTab === "STORY_BIBLE" ? "World & Lore" : "Character Sheets"}
                </h2>
                <button
                  className="btn"
                  style={{ padding: "3px 8px", fontSize: 12 }}
                  onClick={onCreateLore}
                >
                  <Plus size={12} />
                  <span>Add</span>
                </button>
              </div>

              <ul className="item-list">
                {filteredLore.map((entry) => (
                  <li
                    key={entry.id}
                    className={`item-row ${activeLore?.id === entry.id ? "active" : ""}`}
                    onClick={() => onSelectLoreId(entry.id)}
                  >
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {entry.title}
                    </span>
                    <button
                      className="btn btn-icon btn-danger"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteLore(entry.id);
                      }}
                      title="Delete entry"
                      aria-label="Delete lore entry"
                    >
                      <Trash2 size={12} />
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>

        {rightPanelMode === "AI" ? (
          <WritingAssistant
            novelId={activeNovel.id}
            novelTitle={activeNovel.title}
            chapterId={activeChapter?.id}
            chapterTitle={activeChapter?.title}
            selectedText={selectedText}
          />
        ) : (
          activeLore && (
            <div className="sidebar-section" style={{ flex: 1, display: "flex", flexDirection: "column", gap: 8 }}>
              <div className="section-header" style={{ marginBottom: 0 }}>
                <span style={{ fontWeight: 600 }}>{activeLore.title}</span>
                {activeLore.type === "CHARACTER" && (
                  <label className="btn" style={{ padding: "3px 8px", fontSize: 11 }}>
                    <ImagePlus size={12} />
                    <span>Portrait</span>
                    <input
                      type="file"
                      accept="image/*"
                      style={{ display: "none" }}
                      onChange={(e) => onUploadLoreAvatar(e.target.files?.[0] ?? null)}
                    />
                  </label>
                )}
              </div>

              {activeLore.type === "CHARACTER" && parseLoreAvatar(activeLore.metadata) && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={parseLoreAvatar(activeLore.metadata)}
                  alt={activeLore.title}
                  style={{
                    width: "100%",
                    maxHeight: 160,
                    objectFit: "cover",
                    borderRadius: 6,
                    border: "1px solid var(--border)",
                  }}
                />
              )}

              <textarea
                className="text-input"
                style={{ flex: 1, minHeight: 220, resize: "none", lineHeight: 1.6 }}
                value={activeLore.content}
                onChange={(e) => onChangeLoreContent(e.target.value)}
                placeholder="Write notes, lore, or character details..."
              />
            </div>
          )
        )}
      </aside>
    </>
  );
}
