"use client";

import { useEffect, useRef, useState } from "react";
import {
  BookOpen,
  Columns2,
  Download,
  Eye,
  Hourglass,
  Maximize2,
  Minimize2,
  PanelLeftClose,
  PanelLeftOpen,
  PenLine,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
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
  const [toolsOpen, setToolsOpen] = useState(false);
  const toolsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!toolsOpen) return;
    function handleOutside(e: MouseEvent) {
      if (toolsRef.current && !toolsRef.current.contains(e.target as Node)) {
        setToolsOpen(false);
      }
    }
    function handleEscape(e: KeyboardEvent) {
      if (e.key === "Escape") setToolsOpen(false);
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [toolsOpen]);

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
            {showLeft ? <PanelLeftClose size={15} /> : <PanelLeftOpen size={15} />}
          </button>
        )}
        <span className="brand">
          <Hourglass size={16} style={{ color: "var(--accent)" }} />
          <span>Novel Studio</span>
        </span>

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
          <Plus size={14} />
          <span>Novel</span>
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

      <div className="segmented-group" role="group" aria-label="Editor view mode">
        <button
          type="button"
          className={`segmented-btn ${viewMode === "write" ? "active" : ""}`}
          onClick={() => onChangeViewMode("write")}
        >
          <PenLine size={13} />
          <span>Write</span>
        </button>
        <button
          type="button"
          className={`segmented-btn ${viewMode === "split" ? "active" : ""}`}
          onClick={() => onChangeViewMode("split")}
        >
          <Columns2 size={13} />
          <span>Split</span>
        </button>
        <button
          type="button"
          className={`segmented-btn ${viewMode === "preview" ? "active" : ""}`}
          onClick={() => onChangeViewMode("preview")}
        >
          <Eye size={13} />
          <span>Preview</span>
        </button>
      </div>

      <div className="topbar-group">
        <button
          className="btn"
          onClick={onOpenGlobalSearch}
          title="Search Whole Novel (Ctrl+Shift+F)"
        >
          <Search size={14} />
          <span>Search</span>
        </button>

        <div ref={toolsRef} style={{ position: "relative" }}>
          <button
            type="button"
            className={`btn ${toolsOpen ? "active" : ""}`}
            onClick={() => setToolsOpen((prev) => !prev)}
            title="Editor & Export Tools"
            aria-expanded={toolsOpen}
          >
            <SlidersHorizontal size={14} />
            <span>Tools</span>
          </button>

          {toolsOpen && (
            <div className="dropdown-menu" style={{ minWidth: 230, padding: 10, gap: 10 }}>
              <button
                type="button"
                className={`btn ${typewriterMode ? "active" : ""}`}
                style={{ width: "100%", justifyContent: "space-between" }}
                onClick={onToggleTypewriter}
              >
                <span>Typewriter Mode</span>
                <span style={{ fontSize: 11 }}>{typewriterMode ? "On" : "Off"}</span>
              </button>

              <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12 }}>
                <span style={{ color: "var(--text-muted)" }}>Theme</span>
                <select
                  className="select-input"
                  value={theme}
                  onChange={(e) => onChangeTheme(e.target.value as "dark" | "sepia" | "light")}
                  aria-label="Theme"
                >
                  <option value="dark">Obsidian (Dark)</option>
                  <option value="sepia">Parchment (Sepia)</option>
                  <option value="light">Paper (Light)</option>
                </select>
              </label>

              {activeNovel && (
                <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12 }}>
                  <span style={{ color: "var(--text-muted)", display: "flex", alignItems: "center", gap: 5 }}>
                    <Download size={12} /> Export Novel
                  </span>
                  <select
                    className="select-input"
                    defaultValue=""
                    onChange={(e) => {
                      const fmt = e.target.value;
                      if (!fmt) return;
                      window.location.href = API_ENDPOINTS.novels.export(activeNovel.id, fmt);
                      e.target.value = "";
                      setToolsOpen(false);
                    }}
                    aria-label="Export Novel"
                  >
                    <option value="" disabled>
                      Choose format...
                    </option>
                    <option value="md">Markdown (.md)</option>
                    <option value="html">Web Book (.html)</option>
                    <option value="epub">eBook (.epub)</option>
                  </select>
                </label>
              )}
            </div>
          )}
        </div>

        <button
          className={`btn ${focusMode ? "active" : ""}`}
          onClick={onToggleFocus}
          title={focusMode ? "Exit Focus Mode" : "Focus Mode"}
        >
          {focusMode ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          <span>{focusMode ? "Exit Focus" : "Focus"}</span>
        </button>

        {!focusMode && (
          <>
            <button
              className={`btn ${showRight && rightPanelMode === "LORE" ? "active" : ""}`}
              onClick={onToggleRightLore}
              title="Toggle Lore"
            >
              <BookOpen size={14} />
              <span>Lore</span>
            </button>
            <button
              className={`btn ${showRight && rightPanelMode === "AI" ? "active" : ""}`}
              onClick={onToggleRightAi}
              title="Toggle AI Writing Assistant"
            >
              <Sparkles size={14} />
              <span>AI Chat</span>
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
