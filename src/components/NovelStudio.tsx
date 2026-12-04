"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { AuthPayload } from "@/lib/auth";
import { countWords, extractOutline, isHtmlContent, markdownToBodyHtml, stripHtmlToPlainText } from "@/lib/markdown";
import { diffLines } from "@/lib/diff";
import {
  getOfflineDraft,
  getUnsyncedDrafts,
  saveOfflineDraft,
} from "@/lib/offline-cache";
import RichTextEditor from "./RichTextEditor";
import WritingAssistant from "./WritingAssistant";
import AppDialog, { useAppDialog } from "./AppDialog";

interface Chapter {
  id: string;
  novelId: string;
  title: string;
  content: string;
  orderIndex: number;
  wordCount: number;
  updatedAt: string;
}

interface LoreEntry {
  id: string;
  novelId: string;
  type: "STORY_BIBLE" | "CHARACTER";
  title: string;
  content: string;
  metadata: string;
  orderIndex: number;
}

interface Novel {
  id: string;
  title: string;
  subtitle: string;
  synopsis: string;
  coverImage?: string;
  dailyGoal: number;
  chapters: Chapter[];
  loreEntries?: LoreEntry[];
}

interface Revision {
  id: string;
  title: string;
  content: string;
  wordCount: number;
  note: string;
  createdAt: string;
}

interface SearchResult {
  kind: "CHAPTER" | "STORY_BIBLE" | "CHARACTER";
  id: string;
  title: string;
  snippet: string;
}

function parseLoreAvatar(metadata: string): string {
  try {
    const parsed = JSON.parse(metadata) as { avatarUrl?: string };
    return typeof parsed.avatarUrl === "string" ? parsed.avatarUrl : "";
  } catch {
    return "";
  }
}

export default function NovelStudio({ user }: { user: AuthPayload }) {
  const router = useRouter();
  const { dialog, promptDialog, confirmDialog } = useAppDialog();

  const [novels, setNovels] = useState<Novel[]>([]);
  const [activeNovel, setActiveNovel] = useState<Novel | null>(null);
  const [activeChapterId, setActiveChapterId] = useState<string | null>(null);
  const [loreEntries, setLoreEntries] = useState<LoreEntry[]>([]);
  const [activeLoreTab, setActiveLoreTab] = useState<"STORY_BIBLE" | "CHARACTER">("STORY_BIBLE");
  const [activeLoreId, setActiveLoreId] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<"write" | "split" | "preview">("write");
  const [theme, setTheme] = useState<"dark" | "sepia" | "light">("dark");
  const [fontSize, setFontSize] = useState<number>(18);
  const [defaultFontFamily, setDefaultFontFamily] = useState<string>("Georgia, serif");
  const [typewriterMode, setTypewriterMode] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [showLeft, setShowLeft] = useState(true);
  const [showRight, setShowRight] = useState(true);
  const [rightPanelMode, setRightPanelMode] = useState<"LORE" | "AI">("LORE");
  const [rightPanelWidth, setRightPanelWidth] = useState<number>(360);
  const [resizingRight, setResizingRight] = useState(false);
  const [selectedText, setSelectedText] = useState("");

  const [saveState, setSaveState] = useState<"saved" | "saving" | "unsaved" | "offline">("saved");
  const [loading, setLoading] = useState(true);
  const [sessionWordsStart, setSessionWordsStart] = useState<number | null>(null);

  // Find & replace (active chapter)
  const [showFind, setShowFind] = useState(false);
  const [findQuery, setFindQuery] = useState("");
  const [replaceQuery, setReplaceQuery] = useState("");

  // Global search across whole novel
  const [showGlobalSearch, setShowGlobalSearch] = useState(false);
  const [globalQuery, setGlobalQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);

  // Version history + Diff
  const [showHistory, setShowHistory] = useState(false);
  const [revisions, setRevisions] = useState<Revision[]>([]);
  const [snapshotNote, setSnapshotNote] = useState("");
  const [compareRevId, setCompareRevId] = useState<string | null>(null);

  // Import .md modal
  const [showImport, setShowImport] = useState(false);
  const [importFiles, setImportFiles] = useState<
    Array<{ kind: "chapter" | "story_bible" | "character"; title: string; content: string }>
  >([]);
  const [importing, setImporting] = useState(false);

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loreTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  // Ctrl+Shift+F shortcut for Global Search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "f") {
        e.preventDefault();
        setShowGlobalSearch((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const loadNovelDetails = useCallback(async (novelId: string) => {
    const res = await fetch(`/api/novels/${novelId}`);
    if (!res.ok) return;
    const data = await res.json();
    const novel: Novel = data.novel;

    // Check IndexedDB for any newer unsynced offline drafts
    const restoredChapters = await Promise.all(
      novel.chapters.map(async (ch) => {
        const draft = await getOfflineDraft(ch.id);
        if (draft && !draft.synced && draft.updatedAt > new Date(ch.updatedAt).getTime()) {
          return {
            ...ch,
            title: draft.title,
            content: draft.content,
            wordCount: countWords(draft.content),
          };
        }
        return ch;
      })
    );

    setActiveNovel({ ...novel, chapters: restoredChapters });
    setLoreEntries(novel.loreEntries ?? []);
    if (restoredChapters.length > 0) {
      setActiveChapterId((prev) =>
        restoredChapters.some((c) => c.id === prev) ? prev : restoredChapters[0].id
      );
    } else {
      setActiveChapterId(null);
    }
    const total = restoredChapters.reduce((sum, c) => sum + c.wordCount, 0);
    setSessionWordsStart((prev) => (prev === null ? total : prev));
  }, []);

  const loadNovels = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/novels");
      if (res.status === 401) {
        router.refresh();
        return;
      }
      const data = await res.json();
      const list: Novel[] = data.novels ?? [];
      setNovels(list);
      if (list.length > 0) {
        await loadNovelDetails(list[0].id);
      }
    } finally {
      setLoading(false);
    }
  }, [loadNovelDetails, router]);

  useEffect(() => {
    loadNovels();
  }, [loadNovels]);

  const persistChapter = useCallback(async (chapterId: string, title: string, content: string) => {
    setSaveState("saving");
    try {
      const res = await fetch(`/api/chapters/${chapterId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, content }),
      });
      if (res.ok) {
        await saveOfflineDraft({
          chapterId,
          title,
          content,
          updatedAt: Date.now(),
          synced: true,
        });
        setSaveState("saved");
      } else {
        setSaveState("offline");
      }
    } catch {
      setSaveState("offline");
    }
  }, []);

  // Auto-sync offline drafts when browser comes back online
  useEffect(() => {
    const syncPending = async () => {
      const pending = await getUnsyncedDrafts();
      for (const draft of pending) {
        await persistChapter(draft.chapterId, draft.title, draft.content);
      }
    };
    window.addEventListener("online", syncPending);
    return () => window.removeEventListener("online", syncPending);
  }, [persistChapter]);

  function handleStartRightResize(e: React.PointerEvent<HTMLDivElement>) {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = rightPanelWidth;
    setResizingRight(true);
    const prevUserSelect = document.body.style.userSelect;
    document.body.style.userSelect = "none";

    function onPointerMove(moveEvent: PointerEvent) {
      const nextWidth = Math.min(720, Math.max(280, startWidth + (startX - moveEvent.clientX)));
      setRightPanelWidth(nextWidth);
    }

    function onPointerUp() {
      setResizingRight(false);
      document.body.style.userSelect = prevUserSelect;
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
    }

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
  }

  const activeChapter = useMemo(
    () => activeNovel?.chapters.find((c) => c.id === activeChapterId) ?? null,
    [activeNovel, activeChapterId]
  );

  const filteredLore = useMemo(
    () => loreEntries.filter((e) => e.type === activeLoreTab),
    [loreEntries, activeLoreTab]
  );

  const activeLore = useMemo(
    () => filteredLore.find((e) => e.id === activeLoreId) ?? filteredLore[0] ?? null,
    [filteredLore, activeLoreId]
  );

  const outline = useMemo(
    () => (activeChapter ? extractOutline(activeChapter.content) : []),
    [activeChapter]
  );

  const totalNovelWords = useMemo(
    () => (activeNovel ? activeNovel.chapters.reduce((s, c) => s + c.wordCount, 0) : 0),
    [activeNovel]
  );

  const sessionDelta = Math.max(0, totalNovelWords - (sessionWordsStart ?? totalNovelWords));
  const dailyGoal = activeNovel?.dailyGoal ?? 1000;
  const goalPct = Math.min(100, Math.round((sessionDelta / dailyGoal) * 100));

  const previewHtml = useMemo(
    () => (activeChapter ? markdownToBodyHtml(activeChapter.content) : ""),
    [activeChapter]
  );

  const comparedRevision = useMemo(
    () => revisions.find((r) => r.id === compareRevId) ?? null,
    [revisions, compareRevId]
  );

  const revisionDiff = useMemo(() => {
    if (!comparedRevision || !activeChapter) return [];
    const oldPlain = isHtmlContent(comparedRevision.content)
      ? stripHtmlToPlainText(comparedRevision.content)
      : comparedRevision.content;
    const newPlain = isHtmlContent(activeChapter.content)
      ? stripHtmlToPlainText(activeChapter.content)
      : activeChapter.content;
    return diffLines(oldPlain, newPlain);
  }, [comparedRevision, activeChapter]);

  function handleChapterContentChange(newContent: string) {
    if (!activeNovel || !activeChapter) return;
    const words = countWords(newContent);
    const updatedChapters = activeNovel.chapters.map((c) =>
      c.id === activeChapter.id ? { ...c, content: newContent, wordCount: words } : c
    );
    setActiveNovel({ ...activeNovel, chapters: updatedChapters });
    setSaveState("unsaved");

    const chapId = activeChapter.id;
    const chapTitle = activeChapter.title;
    void saveOfflineDraft({
      chapterId: chapId,
      title: chapTitle,
      content: newContent,
      updatedAt: Date.now(),
      synced: false,
    });

    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      void persistChapter(chapId, chapTitle, newContent);
    }, 900);
  }

  function handleChapterTitleChange(newTitle: string) {
    if (!activeNovel || !activeChapter) return;
    const updatedChapters = activeNovel.chapters.map((c) =>
      c.id === activeChapter.id ? { ...c, title: newTitle } : c
    );
    setActiveNovel({ ...activeNovel, chapters: updatedChapters });
    setSaveState("unsaved");

    const chapId = activeChapter.id;
    const chapContent = activeChapter.content;
    void saveOfflineDraft({
      chapterId: chapId,
      title: newTitle,
      content: chapContent,
      updatedAt: Date.now(),
      synced: false,
    });

    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      void persistChapter(chapId, newTitle, chapContent);
    }, 700);
  }

  async function handleCreateNovel() {
    const title = await promptDialog({
      title: "New Novel",
      placeholder: "Enter novel title",
      confirmLabel: "Create Novel",
    });
    if (!title?.trim()) return;
    const res = await fetch("/api/novels", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: title.trim() }),
    });
    if (res.ok) {
      const data = await res.json();
      setNovels((prev) => [data.novel, ...prev]);
      await loadNovelDetails(data.novel.id);
    }
  }

  async function handleCreateChapter() {
    if (!activeNovel) return;
    const title = await promptDialog({
      title: "New Chapter",
      defaultValue: `Chapter ${activeNovel.chapters.length + 1}`,
      placeholder: "Enter chapter title",
      confirmLabel: "Create Chapter",
    });
    if (!title?.trim()) return;
    const res = await fetch(`/api/novels/${activeNovel.id}/chapters`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: title.trim() }),
    });
    if (res.ok) {
      const data = await res.json();
      setActiveNovel({
        ...activeNovel,
        chapters: [...activeNovel.chapters, data.chapter],
      });
      setActiveChapterId(data.chapter.id);
    }
  }

  async function handleMoveChapter(index: number, direction: -1 | 1) {
    if (!activeNovel) return;
    const target = index + direction;
    if (target < 0 || target >= activeNovel.chapters.length) return;

    const reordered = [...activeNovel.chapters];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(target, 0, moved);
    setActiveNovel({ ...activeNovel, chapters: reordered });

    await fetch(`/api/novels/${activeNovel.id}/chapters/reorder`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderedIds: reordered.map((c) => c.id) }),
    });
  }

  async function handleDeleteChapter(chapterId: string) {
    if (!activeNovel || activeNovel.chapters.length <= 1) return;
    const confirmed = await confirmDialog({
      title: "Delete Chapter",
      message: "Are you sure you want to delete this chapter? This cannot be undone.",
      confirmLabel: "Delete",
      danger: true,
    });
    if (!confirmed) return;
    const res = await fetch(`/api/chapters/${chapterId}`, { method: "DELETE" });
    if (res.ok) {
      const remaining = activeNovel.chapters.filter((c) => c.id !== chapterId);
      setActiveNovel({ ...activeNovel, chapters: remaining });
      if (activeChapterId === chapterId) {
        setActiveChapterId(remaining[0]?.id ?? null);
      }
    }
  }

  function handleReplaceAll() {
    if (!activeChapter || !findQuery) return;
    const next = activeChapter.content.split(findQuery).join(replaceQuery);
    handleChapterContentChange(next);
  }

  async function openHistory() {
    if (!activeChapter) return;
    setShowHistory(true);
    setCompareRevId(null);
    const res = await fetch(`/api/chapters/${activeChapter.id}/revisions`);
    if (res.ok) {
      const data = await res.json();
      setRevisions(data.revisions ?? []);
    }
  }

  const handleCreateSnapshot = useCallback(async () => {
    if (!activeChapter) return;
    await persistChapter(activeChapter.id, activeChapter.title, activeChapter.content);
    const res = await fetch(`/api/chapters/${activeChapter.id}/revisions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ note: snapshotNote || "Manual snapshot" }),
    });
    if (res.ok) {
      setSnapshotNote("");
      const data = await res.json();
      setRevisions((prev) => [data.revision, ...prev]);
    }
  }, [activeChapter, persistChapter, snapshotNote]);

  async function handleRestoreRevision(revId: string) {
    if (!activeChapter || !activeNovel) return;
    const res = await fetch(`/api/chapters/${activeChapter.id}/revisions/${revId}/restore`, {
      method: "POST",
    });
    if (res.ok) {
      const data = await res.json();
      const updated = activeNovel.chapters.map((c) =>
        c.id === activeChapter.id ? data.chapter : c
      );
      setActiveNovel({ ...activeNovel, chapters: updated });
      setShowHistory(false);
    }
  }

  async function handleGlobalSearch(query: string) {
    setGlobalQuery(query);
    if (!activeNovel || !query.trim()) {
      setSearchResults([]);
      return;
    }
    const res = await fetch(
      `/api/novels/${activeNovel.id}/search?q=${encodeURIComponent(query.trim())}`
    );
    if (res.ok) {
      const data = await res.json();
      setSearchResults(data.results ?? []);
    }
  }

  async function handleFileSelectForImport(files: FileList | null) {
    if (!files) return;
    const loaded: Array<{
      kind: "chapter" | "story_bible" | "character";
      title: string;
      content: string;
    }> = [];

    for (const file of Array.from(files)) {
      const content = await file.text();
      const lower = file.name.toLowerCase();
      const headingMatch = content.match(/^#\s+(.+)$/m);
      const title = headingMatch
        ? headingMatch[1].trim()
        : file.name.replace(/\.(md|txt)$/i, "");

      let kind: "chapter" | "story_bible" | "character" = "chapter";
      if (lower.includes("bible") || lower.includes("lore") || lower.includes("world")) {
        kind = "story_bible";
      } else if (!lower.startsWith("chapter")) {
        kind = "character";
      }
      loaded.push({ kind, title, content });
    }
    setImportFiles(loaded);
  }

  async function handleConfirmImport() {
    if (!activeNovel || importFiles.length === 0) return;
    setImporting(true);
    try {
      const res = await fetch(`/api/novels/${activeNovel.id}/import`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: importFiles }),
      });
      if (res.ok) {
        setShowImport(false);
        setImportFiles([]);
        await loadNovelDetails(activeNovel.id);
      }
    } finally {
      setImporting(false);
    }
  }

  async function uploadImageFile(file: File): Promise<string | null> {
    const formData = new FormData();
    formData.append("file", file);
    const res = await fetch("/api/upload", { method: "POST", body: formData });
    if (!res.ok) return null;
    const data = await res.json();
    return typeof data.url === "string" ? data.url : null;
  }

  async function handleNovelCoverUpload(file: File | null) {
    if (!file || !activeNovel) return;
    const url = await uploadImageFile(file);
    if (!url) return;
    const res = await fetch(`/api/novels/${activeNovel.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ coverImage: url }),
    });
    if (res.ok) {
      setActiveNovel({ ...activeNovel, coverImage: url });
    }
  }

  async function handleCharacterAvatarUpload(file: File | null) {
    if (!file || !activeLore) return;
    const url = await uploadImageFile(file);
    if (!url) return;
    const nextMeta = JSON.stringify({ avatarUrl: url });
    setLoreEntries((prev) =>
      prev.map((e) => (e.id === activeLore.id ? { ...e, metadata: nextMeta } : e))
    );
    await fetch(`/api/lore/${activeLore.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ metadata: nextMeta }),
    });
  }

  async function handleCreateLore() {
    if (!activeNovel) return;
    const label = activeLoreTab === "CHARACTER" ? "New Character" : "New Story Bible Entry";
    const title = await promptDialog({
      title: label,
      placeholder: activeLoreTab === "CHARACTER" ? "Character name" : "Entry title",
      confirmLabel: "Create",
    });
    if (!title?.trim()) return;
    const res = await fetch(`/api/novels/${activeNovel.id}/lore`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: activeLoreTab, title: title.trim() }),
    });
    if (res.ok) {
      const data = await res.json();
      setLoreEntries((prev) => [...prev, data.entry]);
      setActiveLoreId(data.entry.id);
    }
  }

  function handleLoreChange(content: string) {
    if (!activeLore) return;
    setLoreEntries((prev) =>
      prev.map((e) => (e.id === activeLore.id ? { ...e, content } : e))
    );
    if (loreTimerRef.current) clearTimeout(loreTimerRef.current);
    const loreId = activeLore.id;
    loreTimerRef.current = setTimeout(async () => {
      await fetch(`/api/lore/${loreId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content }),
      });
    }, 800);
  }

  async function handleDeleteLore(loreId: string) {
    const confirmed = await confirmDialog({
      title: "Delete Entry",
      message: "Are you sure you want to delete this entry? This cannot be undone.",
      confirmLabel: "Delete",
      danger: true,
    });
    if (!confirmed) return;
    const res = await fetch(`/api/lore/${loreId}`, { method: "DELETE" });
    if (res.ok) {
      setLoreEntries((prev) => prev.filter((e) => e.id !== loreId));
      if (activeLoreId === loreId) setActiveLoreId(null);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.refresh();
  }

  if (loading) {
    return (
      <div className="auth-wrapper">
        <div>Loading Novel Studio...</div>
      </div>
    );
  }

  return (
    <div className="studio-shell">
      {/* Top Bar */}
      <header className="topbar">
        <div className="topbar-group">
          {!focusMode && (
            <button className="btn" onClick={() => setShowLeft((v) => !v)} title="Toggle Chapters">
              ☰
            </button>
          )}
          <span className="brand">⏳ Novel Studio</span>

          <select
            className="select-input"
            value={activeNovel?.id ?? ""}
            onChange={(e) => loadNovelDetails(e.target.value)}
            aria-label="Select Novel"
          >
            {novels.map((n) => (
              <option key={n.id} value={n.id}>
                {n.title}
              </option>
            ))}
          </select>
          <button className="btn" onClick={handleCreateNovel}>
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
            onClick={() => setViewMode("write")}
          >
            Write
          </button>
          <button
            className={`btn ${viewMode === "split" ? "active" : ""}`}
            onClick={() => setViewMode("split")}
          >
            Split
          </button>
          <button
            className={`btn ${viewMode === "preview" ? "active" : ""}`}
            onClick={() => setViewMode("preview")}
          >
            Preview
          </button>
        </div>

        <div className="topbar-group">
          <button
            className="btn"
            onClick={() => setShowGlobalSearch(true)}
            title="Search Whole Novel (Ctrl+Shift+F)"
          >
            🔍 Search All
          </button>
          <button
            className={`btn ${typewriterMode ? "active" : ""}`}
            onClick={() => setTypewriterMode((v) => !v)}
            title="Keep active line centered"
          >
            Typewriter
          </button>
          <button
            className={`btn ${focusMode ? "active" : ""}`}
            onClick={() => setFocusMode((v) => !v)}
          >
            {focusMode ? "Exit Focus" : "Focus"}
          </button>

          <select
            className="select-input"
            value={theme}
            onChange={(e) => setTheme(e.target.value as "dark" | "sepia" | "light")}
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
                window.location.href = `/api/novels/${activeNovel.id}/export?format=${fmt}`;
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
                onClick={() => {
                  if (showRight && rightPanelMode === "LORE") {
                    setShowRight(false);
                  } else {
                    setRightPanelMode("LORE");
                    setShowRight(true);
                  }
                }}
                title="Toggle Lore"
              >
                📖 Lore
              </button>
              <button
                className={`btn ${showRight && rightPanelMode === "AI" ? "active" : ""}`}
                onClick={() => {
                  if (showRight && rightPanelMode === "AI") {
                    setShowRight(false);
                  } else {
                    setRightPanelMode("AI");
                    setShowRight(true);
                  }
                }}
                title="Toggle AI Writing Assistant"
              >
                ✨ AI Chat
              </button>
            </>
          )}

          <button className="btn" onClick={handleLogout} title={`Signed in as ${user.email}`}>
            Sign Out
          </button>
        </div>
      </header>

      {/* Main 3-Column Workspace */}
      <div className="workspace">
        {/* Left Sidebar */}
        {!focusMode && showLeft && (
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
                      onChange={(e) => void handleNovelCoverUpload(e.target.files?.[0] ?? null)}
                    />
                  </label>
                </div>
              </div>
            )}

            <div className="sidebar-section">
              <div className="section-header">
                <h2 className="section-title">Chapters</h2>
                <div className="topbar-group">
                  <button className="btn" onClick={() => setShowImport(true)} title="Import .md files">
                    Import
                  </button>
                  <button className="btn" onClick={handleCreateChapter}>
                    + New
                  </button>
                </div>
              </div>
              <ul className="item-list">
                {activeNovel?.chapters.map((ch, idx) => (
                  <li
                    key={ch.id}
                    className={`item-row ${ch.id === activeChapterId ? "active" : ""}`}
                    onClick={() => setActiveChapterId(ch.id)}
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
                          void handleMoveChapter(idx, -1);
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
                          void handleMoveChapter(idx, 1);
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
                            void handleDeleteChapter(ch.id);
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
        )}

        {/* Center Editor Stage */}
        <main className="editor-stage">
          {activeChapter ? (
            <>
              <div className="toolbar">
                <div className="topbar-group">
                  <input
                    className="text-input"
                    value={activeChapter.title}
                    onChange={(e) => handleChapterTitleChange(e.target.value)}
                    style={{ fontWeight: 600, width: 220 }}
                    aria-label="Chapter Title"
                  />
                  <select
                    className="select-input"
                    value={defaultFontFamily}
                    onChange={(e) => setDefaultFontFamily(e.target.value)}
                    aria-label="Document Font"
                    title="Document Base Font"
                  >
                    <option value="Georgia, serif">Georgia</option>
                    <option value='"Palatino Linotype", "Book Antiqua", Palatino, serif'>Palatino</option>
                    <option value="Garamond, Baskerville, serif">Garamond</option>
                    <option value="Inter, system-ui, sans-serif">Inter (Sans)</option>
                  </select>
                </div>

                <div className="topbar-group">
                  <button className="btn" onClick={() => setShowFind((v) => !v)} title="Find (Ctrl+F)">
                    Find
                  </button>
                  <button className="btn" onClick={openHistory} title="Version History (Ctrl+S snapshot)">
                    History
                  </button>
                  <label className="topbar-group" style={{ fontSize: 12 }}>
                    Aa
                    <input
                      type="range"
                      min={14}
                      max={24}
                      value={fontSize}
                      onChange={(e) => setFontSize(Number(e.target.value))}
                    />
                  </label>
                </div>
              </div>

              {showFind && (
                <div className="toolbar" style={{ justifyContent: "flex-start" }}>
                  <input
                    className="text-input"
                    placeholder="Find..."
                    value={findQuery}
                    onChange={(e) => setFindQuery(e.target.value)}
                  />
                  <input
                    className="text-input"
                    placeholder="Replace with..."
                    value={replaceQuery}
                    onChange={(e) => setReplaceQuery(e.target.value)}
                  />
                  <button className="btn" onClick={handleReplaceAll}>
                    Replace All
                  </button>
                  <button className="btn" onClick={() => setShowFind(false)}>
                    ✕
                  </button>
                </div>
              )}

              <div className="editor-panes">
                {(viewMode === "write" || viewMode === "split") && (
                  <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
                    <RichTextEditor
                      value={activeChapter.content}
                      fontSize={fontSize}
                      defaultFontFamily={defaultFontFamily}
                      typewriterMode={typewriterMode}
                      onChange={handleChapterContentChange}
                      onSelectionChange={setSelectedText}
                      onToggleFind={() => setShowFind((v) => !v)}
                      onSaveSnapshot={() => void handleCreateSnapshot()}
                    />
                  </div>
                )}
                {(viewMode === "preview" || viewMode === "split") && (
                  <div className="pane">
                    <article
                      className="prose-preview"
                      style={{ fontSize, fontFamily: defaultFontFamily }}
                      dangerouslySetInnerHTML={{ __html: previewHtml }}
                    />
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="auth-wrapper">
              <div style={{ textAlign: "center" }}>
                <p>No novel selected yet.</p>
                <button className="btn btn-primary" onClick={handleCreateNovel}>
                  + Create Your First Novel
                </button>
              </div>
            </div>
          )}
        </main>

        {/* Right Sidebar: Story Bible, Characters & AI Assistant */}
        {!focusMode && showRight && activeNovel && (
          <>
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize right panel"
              className={`resize-handle-x ${resizingRight ? "active" : ""}`}
              onPointerDown={handleStartRightResize}
              title="Drag to resize panel"
            />
            <aside className="sidebar sidebar-right" style={{ width: rightPanelWidth }}>
            <div className="sidebar-section" style={{ paddingBottom: rightPanelMode === "AI" ? 10 : undefined }}>
              <div className="topbar-group" style={{ marginBottom: rightPanelMode === "AI" ? 0 : 10 }}>
                <button
                  className={`btn ${rightPanelMode === "LORE" && activeLoreTab === "STORY_BIBLE" ? "active" : ""}`}
                  style={{ flex: 1 }}
                  onClick={() => {
                    setRightPanelMode("LORE");
                    setActiveLoreTab("STORY_BIBLE");
                    setActiveLoreId(null);
                  }}
                >
                  Story Bible
                </button>
                <button
                  className={`btn ${rightPanelMode === "LORE" && activeLoreTab === "CHARACTER" ? "active" : ""}`}
                  style={{ flex: 1 }}
                  onClick={() => {
                    setRightPanelMode("LORE");
                    setActiveLoreTab("CHARACTER");
                    setActiveLoreId(null);
                  }}
                >
                  Characters
                </button>
                <button
                  className={`btn ${rightPanelMode === "AI" ? "active" : ""}`}
                  style={{ flex: 1 }}
                  onClick={() => setRightPanelMode("AI")}
                >
                  ✨ AI
                </button>
              </div>

              {rightPanelMode === "LORE" && (
                <>
                  <div className="section-header">
                    <h2 className="section-title">
                      {activeLoreTab === "STORY_BIBLE" ? "World & Lore" : "Character Sheets"}
                    </h2>
                    <button className="btn" onClick={handleCreateLore}>
                      + Add
                    </button>
                  </div>

                  <ul className="item-list">
                    {filteredLore.map((entry) => (
                      <li
                        key={entry.id}
                        className={`item-row ${activeLore?.id === entry.id ? "active" : ""}`}
                        onClick={() => setActiveLoreId(entry.id)}
                      >
                        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {entry.title}
                        </span>
                        <button
                          className="btn btn-danger"
                          style={{ padding: "2px 6px", fontSize: 11 }}
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleDeleteLore(entry.id);
                          }}
                        >
                          ✕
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
                    <label className="btn" style={{ padding: "2px 8px", fontSize: 11 }}>
                      Portrait
                      <input
                        type="file"
                        accept="image/*"
                        style={{ display: "none" }}
                        onChange={(e) => void handleCharacterAvatarUpload(e.target.files?.[0] ?? null)}
                      />
                    </label>
                  )}
                </div>

                {activeLore.type === "CHARACTER" && parseLoreAvatar(activeLore.metadata) && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={parseLoreAvatar(activeLore.metadata)}
                    alt={activeLore.title}
                    style={{ width: "100%", maxHeight: 160, objectFit: "cover", borderRadius: 6, border: "1px solid var(--border)" }}
                  />
                )}

                <textarea
                  className="text-input"
                  style={{ flex: 1, minHeight: 220, resize: "none", lineHeight: 1.6 }}
                  value={activeLore.content}
                  onChange={(e) => handleLoreChange(e.target.value)}
                  placeholder="Write notes, lore, or character details..."
                />
              </div>
              )
            )}
          </aside>
          </>
        )}
      </div>

      {/* Bottom Status Bar */}
      <footer className="statusbar">
        <span>
          {activeChapter
            ? `${activeChapter.title} • ${activeChapter.wordCount.toLocaleString()} words • ~${Math.max(1, Math.ceil(activeChapter.wordCount / 250))} min read`
            : "Ready"}
        </span>
        <span>Author: {user.name}</span>
      </footer>

      {/* Global Search Modal */}
      {showGlobalSearch && (
        <div className="modal-backdrop" onClick={() => setShowGlobalSearch(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="section-header">
              <h3 style={{ margin: 0 }}>Search Across Novel</h3>
              <button className="btn" onClick={() => setShowGlobalSearch(false)}>
                ✕
              </button>
            </div>
            <input
              className="text-input"
              style={{ width: "100%", marginBottom: 12 }}
              autoFocus
              placeholder="Search chapters, story bible, and characters..."
              value={globalQuery}
              onChange={(e) => void handleGlobalSearch(e.target.value)}
            />
            {searchResults.length === 0 ? (
              <div className="item-meta">
                {globalQuery.trim() ? "No matching passages found." : "Type a keyword to search."}
              </div>
            ) : (
              <ul className="item-list">
                {searchResults.map((res) => (
                  <li
                    key={`${res.kind}-${res.id}`}
                    className="item-row"
                    onClick={() => {
                      if (res.kind === "CHAPTER") {
                        setActiveChapterId(res.id);
                      } else {
                        setActiveLoreTab(res.kind);
                        setActiveLoreId(res.id);
                        setShowRight(true);
                      }
                      setShowGlobalSearch(false);
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 600 }}>
                        [{res.kind === "CHAPTER" ? "Chapter" : res.kind === "CHARACTER" ? "Character" : "Story Bible"}] {res.title}
                      </div>
                      <div className="item-meta">{res.snippet}</div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* Import Markdown Modal */}
      {showImport && (
        <div className="modal-backdrop" onClick={() => setShowImport(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="section-header">
              <h3 style={{ margin: 0 }}>Import Markdown Files</h3>
              <button className="btn" onClick={() => setShowImport(false)}>
                ✕
              </button>
            </div>
            <p className="item-meta">
              Select your `.md` files (chapters, `story-bible.md`, or character sheets) to import into {activeNovel?.title}.
            </p>
            <input
              type="file"
              multiple
              accept=".md,.txt"
              onChange={(e) => void handleFileSelectForImport(e.target.files)}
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
                        onChange={(e) => {
                          const nextKind = e.target.value as "chapter" | "story_bible" | "character";
                          setImportFiles((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, kind: nextKind } : item))
                          );
                        }}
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
                  onClick={() => void handleConfirmImport()}
                >
                  {importing ? "Importing..." : `Import ${importFiles.length} file(s)`}
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Version History + Diff Modal */}
      {showHistory && activeChapter && (
        <div className="modal-backdrop" onClick={() => setShowHistory(false)}>
          <div className="modal-card" style={{ maxWidth: 680 }} onClick={(e) => e.stopPropagation()}>
            <div className="section-header">
              <h3 style={{ margin: 0 }}>Version History — {activeChapter.title}</h3>
              <button className="btn" onClick={() => setShowHistory(false)}>
                ✕
              </button>
            </div>

            <div className="topbar-group" style={{ marginBottom: 14 }}>
              <input
                className="text-input"
                style={{ flex: 1 }}
                placeholder="Snapshot note (e.g. Before rewrite)"
                value={snapshotNote}
                onChange={(e) => setSnapshotNote(e.target.value)}
              />
              <button className="btn btn-primary" onClick={() => void handleCreateSnapshot()}>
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
                      <button
                        className="btn"
                        onClick={() =>
                          setCompareRevId((prev) => (prev === rev.id ? null : rev.id))
                        }
                      >
                        {compareRevId === rev.id ? "Hide Diff" : "Compare"}
                      </button>
                      <button className="btn" onClick={() => void handleRestoreRevision(rev.id)}>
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
      )}

      <AppDialog dialog={dialog} />
    </div>
  );
}
