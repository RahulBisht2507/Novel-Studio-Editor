"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { AuthPayload } from "@/lib/auth";
import { countWords, extractOutline, isHtmlContent, markdownToBodyHtml, stripHtmlToPlainText } from "@/lib/markdown";
import { diffLines } from "@/lib/diff";
import { getOfflineDraft, getUnsyncedDrafts, saveOfflineDraft } from "@/lib/offline-cache";
import { API_ENDPOINTS } from "@/lib/endpoints";
import { ApiError, apiFetch } from "@/lib/api-client";
import RichTextEditor from "./RichTextEditor";
import AppDialog, { useAppDialog } from "./AppDialog";
import TopBar from "./studio/TopBar";
import ChapterSidebar from "./studio/ChapterSidebar";
import LorePanel from "./studio/LorePanel";
import GlobalSearchModal from "./studio/GlobalSearchModal";
import ImportModal from "./studio/ImportModal";
import HistoryModal from "./studio/HistoryModal";
import type { Chapter, ImportItem, LoreEntry, Novel, Revision, SearchResult } from "./studio/types";

export default function NovelStudio({ user }: { user: AuthPayload }) {
  const router = useRouter();
  const { dialog, promptDialog, confirmDialog } = useAppDialog();
  const [currentUser, setCurrentUser] = useState<AuthPayload>(user);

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

  const [showFind, setShowFind] = useState(false);
  const [findQuery, setFindQuery] = useState("");
  const [replaceQuery, setReplaceQuery] = useState("");

  const [showGlobalSearch, setShowGlobalSearch] = useState(false);
  const [globalQuery, setGlobalQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);

  const [showHistory, setShowHistory] = useState(false);
  const [revisions, setRevisions] = useState<Revision[]>([]);
  const [snapshotNote, setSnapshotNote] = useState("");
  const [compareRevId, setCompareRevId] = useState<string | null>(null);

  const [showImport, setShowImport] = useState(false);
  const [importFiles, setImportFiles] = useState<ImportItem[]>([]);
  const [importing, setImporting] = useState(false);

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loreTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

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
    try {
      const data = await apiFetch<{ novel: Novel }>(API_ENDPOINTS.novels.byId(novelId));
      const novel = data.novel;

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
    } catch {
      // Ignore transient load failures
    }
  }, []);

  const loadNovels = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<{ novels?: Novel[] }>(API_ENDPOINTS.novels.list, {
        onUnauthorized: () => router.refresh(),
      });
      const list = data.novels ?? [];
      setNovels(list);
      if (list.length > 0) {
        await loadNovelDetails(list[0].id);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return;
    } finally {
      setLoading(false);
    }
  }, [loadNovelDetails, router]);

  useEffect(() => {
    void loadNovels();
  }, [loadNovels]);

  const persistChapter = useCallback(async (chapterId: string, title: string, content: string) => {
    setSaveState("saving");
    try {
      await apiFetch(API_ENDPOINTS.chapters.byId(chapterId), {
        method: "PATCH",
        json: { title, content },
      });
      await saveOfflineDraft({
        chapterId,
        title,
        content,
        updatedAt: Date.now(),
        synced: true,
      });
      setSaveState("saved");
    } catch {
      setSaveState("offline");
    }
  }, []);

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
    try {
      const data = await apiFetch<{ novel: Novel }>(API_ENDPOINTS.novels.list, {
        method: "POST",
        json: { title: title.trim() },
      });
      setNovels((prev) => [data.novel, ...prev]);
      await loadNovelDetails(data.novel.id);
    } catch {
      // Ignore create error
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
    try {
      const data = await apiFetch<{ chapter: Chapter }>(
        API_ENDPOINTS.novels.chapters(activeNovel.id),
        { method: "POST", json: { title: title.trim() } }
      );
      setActiveNovel({
        ...activeNovel,
        chapters: [...activeNovel.chapters, data.chapter],
      });
      setActiveChapterId(data.chapter.id);
    } catch {
      // Ignore create error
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

    await apiFetch(API_ENDPOINTS.novels.reorderChapters(activeNovel.id), {
      method: "PATCH",
      json: { orderedIds: reordered.map((c) => c.id) },
    }).catch(() => undefined);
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
    try {
      await apiFetch(API_ENDPOINTS.chapters.byId(chapterId), { method: "DELETE" });
      const remaining = activeNovel.chapters.filter((c) => c.id !== chapterId);
      setActiveNovel({ ...activeNovel, chapters: remaining });
      if (activeChapterId === chapterId) {
        setActiveChapterId(remaining[0]?.id ?? null);
      }
    } catch {
      // Ignore delete error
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
    try {
      const data = await apiFetch<{ revisions?: Revision[] }>(
        API_ENDPOINTS.chapters.revisions(activeChapter.id)
      );
      setRevisions(data.revisions ?? []);
    } catch {
      setRevisions([]);
    }
  }

  const handleCreateSnapshot = useCallback(async () => {
    if (!activeChapter) return;
    await persistChapter(activeChapter.id, activeChapter.title, activeChapter.content);
    try {
      const data = await apiFetch<{ revision: Revision }>(
        API_ENDPOINTS.chapters.revisions(activeChapter.id),
        { method: "POST", json: { note: snapshotNote || "Manual snapshot" } }
      );
      setSnapshotNote("");
      setRevisions((prev) => [data.revision, ...prev]);
    } catch {
      // Ignore snapshot error
    }
  }, [activeChapter, persistChapter, snapshotNote]);

  async function handleRestoreRevision(revId: string) {
    if (!activeChapter || !activeNovel) return;
    try {
      const data = await apiFetch<{ chapter: Chapter }>(
        API_ENDPOINTS.chapters.restoreRevision(activeChapter.id, revId),
        { method: "POST" }
      );
      const updated = activeNovel.chapters.map((c) =>
        c.id === activeChapter.id ? data.chapter : c
      );
      setActiveNovel({ ...activeNovel, chapters: updated });
      setShowHistory(false);
    } catch {
      // Ignore restore error
    }
  }

  async function handleGlobalSearch(query: string) {
    setGlobalQuery(query);
    if (!activeNovel || !query.trim()) {
      setSearchResults([]);
      return;
    }
    try {
      const data = await apiFetch<{ results?: SearchResult[] }>(
        API_ENDPOINTS.novels.search(activeNovel.id, query.trim())
      );
      setSearchResults(data.results ?? []);
    } catch {
      setSearchResults([]);
    }
  }

  async function handleFileSelectForImport(files: FileList | null) {
    if (!files) return;
    const loaded: ImportItem[] = [];

    for (const file of Array.from(files)) {
      const content = await file.text();
      const lower = file.name.toLowerCase();
      const headingMatch = content.match(/^#\s+(.+)$/m);
      const title = headingMatch
        ? headingMatch[1].trim()
        : file.name.replace(/\.(md|txt)$/i, "");

      let kind: ImportItem["kind"] = "chapter";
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
      await apiFetch(API_ENDPOINTS.novels.import(activeNovel.id), {
        method: "POST",
        json: { items: importFiles },
      });
      setShowImport(false);
      setImportFiles([]);
      await loadNovelDetails(activeNovel.id);
    } catch {
      // Ignore import error
    } finally {
      setImporting(false);
    }
  }

  async function uploadImageFile(file: File): Promise<string | null> {
    const formData = new FormData();
    formData.append("file", file);
    try {
      const data = await apiFetch<{ url?: string }>(API_ENDPOINTS.upload, {
        method: "POST",
        body: formData,
      });
      return typeof data.url === "string" ? data.url : null;
    } catch {
      return null;
    }
  }

  async function handleNovelCoverUpload(file: File | null) {
    if (!file || !activeNovel) return;
    const url = await uploadImageFile(file);
    if (!url) return;
    try {
      await apiFetch(API_ENDPOINTS.novels.byId(activeNovel.id), {
        method: "PATCH",
        json: { coverImage: url },
      });
      setActiveNovel({ ...activeNovel, coverImage: url });
    } catch {
      // Ignore cover update error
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
    await apiFetch(API_ENDPOINTS.lore.byId(activeLore.id), {
      method: "PATCH",
      json: { metadata: nextMeta },
    }).catch(() => undefined);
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
    try {
      const data = await apiFetch<{ entry: LoreEntry }>(
        API_ENDPOINTS.novels.lore(activeNovel.id),
        { method: "POST", json: { type: activeLoreTab, title: title.trim() } }
      );
      setLoreEntries((prev) => [...prev, data.entry]);
      setActiveLoreId(data.entry.id);
    } catch {
      // Ignore create lore error
    }
  }

  function handleLoreChange(content: string) {
    if (!activeLore) return;
    setLoreEntries((prev) =>
      prev.map((e) => (e.id === activeLore.id ? { ...e, content } : e))
    );
    if (loreTimerRef.current) clearTimeout(loreTimerRef.current);
    const loreId = activeLore.id;
    loreTimerRef.current = setTimeout(() => {
      void apiFetch(API_ENDPOINTS.lore.byId(loreId), {
        method: "PATCH",
        json: { content },
      }).catch(() => undefined);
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
    try {
      await apiFetch(API_ENDPOINTS.lore.byId(loreId), { method: "DELETE" });
      setLoreEntries((prev) => prev.filter((e) => e.id !== loreId));
      if (activeLoreId === loreId) setActiveLoreId(null);
    } catch {
      // Ignore delete lore error
    }
  }

  async function handleLogout() {
    await apiFetch(API_ENDPOINTS.auth.logout, { method: "POST" }).catch(() => undefined);
    router.refresh();
  }

  if (loading) {
    return (
      <div className="auth-wrapper">
        <div style={{ color: "var(--text-muted)" }}>Loading Novel Studio...</div>
      </div>
    );
  }

  return (
    <div className="studio-shell">
      <TopBar
        user={currentUser}
        novels={novels}
        activeNovel={activeNovel}
        saveState={saveState}
        viewMode={viewMode}
        theme={theme}
        typewriterMode={typewriterMode}
        focusMode={focusMode}
        showLeft={showLeft}
        showRight={showRight}
        rightPanelMode={rightPanelMode}
        onToggleLeft={() => setShowLeft((v) => !v)}
        onSelectNovel={(id) => void loadNovelDetails(id)}
        onCreateNovel={() => void handleCreateNovel()}
        onChangeViewMode={setViewMode}
        onOpenGlobalSearch={() => setShowGlobalSearch(true)}
        onToggleTypewriter={() => setTypewriterMode((v) => !v)}
        onToggleFocus={() => setFocusMode((v) => !v)}
        onChangeTheme={setTheme}
        onToggleRightLore={() => {
          if (showRight && rightPanelMode === "LORE") {
            setShowRight(false);
          } else {
            setRightPanelMode("LORE");
            setShowRight(true);
          }
        }}
        onToggleRightAi={() => {
          if (showRight && rightPanelMode === "AI") {
            setShowRight(false);
          } else {
            setRightPanelMode("AI");
            setShowRight(true);
          }
        }}
        onUserUpdated={setCurrentUser}
        onLogout={() => void handleLogout()}
      />

      <div className="workspace">
        {!focusMode && showLeft && (
          <ChapterSidebar
            activeNovel={activeNovel}
            activeChapterId={activeChapterId}
            totalNovelWords={totalNovelWords}
            outline={outline}
            sessionDelta={sessionDelta}
            dailyGoal={dailyGoal}
            goalPct={goalPct}
            onSelectChapter={setActiveChapterId}
            onCreateChapter={() => void handleCreateChapter()}
            onMoveChapter={(idx, dir) => void handleMoveChapter(idx, dir)}
            onDeleteChapter={(id) => void handleDeleteChapter(id)}
            onOpenImport={() => setShowImport(true)}
            onUploadCover={(file) => void handleNovelCoverUpload(file)}
          />
        )}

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
                  <button className="btn" onClick={() => void openHistory()} title="Version History (Ctrl+S snapshot)">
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
                <button className="btn btn-primary" onClick={() => void handleCreateNovel()}>
                  + Create Your First Novel
                </button>
              </div>
            </div>
          )}
        </main>

        {!focusMode && showRight && activeNovel && (
          <LorePanel
            activeNovel={activeNovel}
            activeChapter={activeChapter}
            rightPanelMode={rightPanelMode}
            rightPanelWidth={rightPanelWidth}
            resizingRight={resizingRight}
            activeLoreTab={activeLoreTab}
            filteredLore={filteredLore}
            activeLore={activeLore}
            selectedText={selectedText}
            onStartResize={handleStartRightResize}
            onSelectLoreTab={(tab) => {
              setRightPanelMode("LORE");
              setActiveLoreTab(tab);
              setActiveLoreId(null);
            }}
            onSelectAiMode={() => setRightPanelMode("AI")}
            onSelectLoreId={setActiveLoreId}
            onCreateLore={() => void handleCreateLore()}
            onDeleteLore={(id) => void handleDeleteLore(id)}
            onChangeLoreContent={handleLoreChange}
            onUploadLoreAvatar={(file) => void handleCharacterAvatarUpload(file)}
          />
        )}
      </div>

      <footer className="statusbar">
        <span>
          {activeChapter
            ? `${activeChapter.title} • ${activeChapter.wordCount.toLocaleString()} words • ~${Math.max(1, Math.ceil(activeChapter.wordCount / 250))} min read`
            : "Ready"}
        </span>
        <span>Author: {currentUser.name}</span>
      </footer>

      {showGlobalSearch && (
        <GlobalSearchModal
          query={globalQuery}
          results={searchResults}
          onChangeQuery={(q) => void handleGlobalSearch(q)}
          onSelectResult={(res) => {
            if (res.kind === "CHAPTER") {
              setActiveChapterId(res.id);
            } else {
              setRightPanelMode("LORE");
              setActiveLoreTab(res.kind);
              setActiveLoreId(res.id);
              setShowRight(true);
            }
            setShowGlobalSearch(false);
          }}
          onClose={() => setShowGlobalSearch(false)}
        />
      )}

      {showImport && (
        <ImportModal
          novelTitle={activeNovel?.title}
          importFiles={importFiles}
          importing={importing}
          onSelectFiles={(files) => void handleFileSelectForImport(files)}
          onChangeItemKind={(idx, nextKind) =>
            setImportFiles((prev) =>
              prev.map((item, i) => (i === idx ? { ...item, kind: nextKind } : item))
            )
          }
          onConfirmImport={() => void handleConfirmImport()}
          onClose={() => setShowImport(false)}
        />
      )}

      {showHistory && activeChapter && (
        <HistoryModal
          chapterTitle={activeChapter.title}
          revisions={revisions}
          snapshotNote={snapshotNote}
          compareRevId={compareRevId}
          comparedRevision={comparedRevision}
          revisionDiff={revisionDiff}
          onChangeSnapshotNote={setSnapshotNote}
          onCreateSnapshot={() => void handleCreateSnapshot()}
          onToggleCompare={(id) => setCompareRevId((prev) => (prev === id ? null : id))}
          onRestoreRevision={(id) => void handleRestoreRevision(id)}
          onClose={() => setShowHistory(false)}
        />
      )}

      <AppDialog dialog={dialog} />
    </div>
  );
}
