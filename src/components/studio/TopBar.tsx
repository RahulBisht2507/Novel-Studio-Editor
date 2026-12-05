"use client";

import type { AuthPayload } from "@/lib/auth";
import { API_ENDPOINTS } from "@/lib/endpoints";
import type { Novel } from "./types";
import UserMenu from "./UserMenu";

interface TopBarProps {
  user: AuthPayload;
  novels: Novel[];
  activeNovel: Novel | null;
  saveState: "saved" | "saving" | "unsaved" | "offline";
  viewMode: "write" | "split" | "preview";
  theme: "dark" | "sepia" | "light";
  typewriterMode: boolean;
  focusMode: boolean;
  showLeft: boolean;
  showRight: boolean;
  rightPanelMode: "LORE" | "AI";
  onToggleLeft: () => void;
  onSelectNovel: (novelId: string) => void;
  onCreateNovel: () => void;
  onChangeViewMode: (mode: "write" | "split" | "preview") => void;
  onOpenGlobalSearch: () => void;
  onToggleTypewriter: () => void;
  onToggleFocus: () => void;
  onChangeTheme: (theme: "dark" | "sepia" | "light") => void;
  onToggleRightLore: () => void;
  onToggleRightAi: () => void;
  onUserUpdated?: (user: AuthPayload) => void;
  onLogout: () => void;
}

export default function TopBar({
  user,
  novels,
  activeNovel,
  saveState,
  viewMode,
  theme,
  typewriterMode,
  focusMode,
  showLeft,
  showRight,
  rightPanelMode,
  onToggleLeft,
  onSelectNovel,
  onCreateNovel,
  onChangeViewMode,
  onOpenGlobalSearch,
  onToggleTypewriter,
  onToggleFocus,
  onChangeTheme,
  onToggleRightLore,
  onToggleRightAi,
  onUserUpdated,
  onLogout,
}: TopBarProps) {
  return (
    <header className="topbar">
      <div className="topbar-group">
        {!focusMode && (
          <button
            className="btn"
            onClick={onToggleLeft}
            title="Toggle Chapters"
            aria-label="Toggle Chapters"
          >
            {showLeft ? "◧" : "☰"}
          </button>
        )}
        <span style={{ fontWeight: 700, letterSpacing: "-0.02em" }}>⏳ Novel Studio</span>

        <select
          className="select-input"
          value={activeNovel?.id ?? ""}
          onChange={(e) => onSelectNovel(e.target.value)}
          aria-label="Select Novel"
        >
          {novels.map((n) => (
            <option key={n.id} value={n.id}>
              {n.title}
            </option>
          ))}
        </select>
        <button className="btn" onClick={onCreateNovel}>
          + Novel
        </button>

        <span
          className={
            saveState === "saved"
              ? "badge-saved"
              : saveState === "offline"
                ? "badge-offline"
                : "badge-saving"
          }
        >
          {saveState === "saved"
            ? "Saved"
            : saveState === "saving"
              ? "Saving..."
              : saveState === "offline"
                ? "Offline (cached)"
                : "Unsaved"}
        </span>
      </div>

      <div className="topbar-group">
        <button
          className={`btn ${viewMode === "write" ? "active" : ""}`}
          onClick={() => onChangeViewMode("write")}
        >
          Write
        </button>
        <button
          className={`btn ${viewMode === "split" ? "active" : ""}`}
          onClick={() => onChangeViewMode("split")}
        >
          Split
        </button>
        <button
          className={`btn ${viewMode === "preview" ? "active" : ""}`}
          onClick={() => onChangeViewMode("preview")}
        >
          Preview
        </button>
      </div>

      <div className="topbar-group">
        <button
          className="btn"
          onClick={onOpenGlobalSearch}
          title="Search Whole Novel (Ctrl+Shift+F)"
        >
          🔍 Search All
        </button>
        <button
          className={`btn ${typewriterMode ? "active" : ""}`}
          onClick={onToggleTypewriter}
          title="Keep active line centered"
        >
          Typewriter
        </button>
        <button
          className={`btn ${focusMode ? "active" : ""}`}
          onClick={onToggleFocus}
        >
          {focusMode ? "Exit Focus" : "Focus"}
        </button>

        <select
          className="select-input"
          value={theme}
          onChange={(e) => onChangeTheme(e.target.value as "dark" | "sepia" | "light")}
          aria-label="Theme"
        >
          <option value="dark">Obsidian</option>
          <option value="sepia">Parchment</option>
          <option value="light">Paper</option>
        </select>

        {activeNovel && (
          <select
            className="select-input"
            defaultValue=""
            onChange={(e) => {
              const fmt = e.target.value;
              if (!fmt) return;
              window.location.href = API_ENDPOINTS.novels.export(activeNovel.id, fmt);
              e.target.value = "";
            }}
            aria-label="Export Novel"
          >
            <option value="" disabled>
              Export Novel...
            </option>
            <option value="md">Markdown (.md)</option>
            <option value="html">Web Book (.html)</option>
            <option value="epub">eBook (.epub)</option>
          </select>
        )}

        {!focusMode && (
          <>
            <button
              className={`btn ${showRight && rightPanelMode === "LORE" ? "active" : ""}`}
              onClick={onToggleRightLore}
              title="Toggle Lore"
            >
              📖 Lore
            </button>
            <button
              className={`btn ${showRight && rightPanelMode === "AI" ? "active" : ""}`}
              onClick={onToggleRightAi}
              title="Toggle AI Writing Assistant"
            >
              ✨ AI Chat
            </button>
          </>
        )}

        <UserMenu
          user={user}
          onUserUpdated={onUserUpdated ?? (() => {})}
          onLogout={onLogout}
        />
      </div>
    </header>
  );
}
