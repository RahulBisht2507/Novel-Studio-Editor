"use client";

import { useEffect, useRef, useState } from "react";
import { renderMarkdownToSafeHtml } from "@/lib/markdown";
import { API_ENDPOINTS } from "@/lib/endpoints";
import { apiFetch } from "@/lib/api-client";
import AppDialog, { useAppDialog } from "./AppDialog";
import AiSettingsModal from "./studio/AiSettingsModal";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

interface ChatSessionSummary {
  id: string;
  title: string;
  updatedAt: string;
}

interface WritingAssistantProps {
  novelId: string;
  novelTitle: string;
  chapterId?: string;
  chapterTitle?: string;
  selectedText?: string;
}

const QUICK_PROMPTS = [
  "Brainstorm what could happen next in this chapter",
  "Suggest ways to sharpen the dialogue and pacing",
  "Check consistency with my Story Bible and characters",
  "Give me 3 conflict ideas for the protagonist",
];

const SELECTION_ACTIONS = [
  {
    label: "Rewrite",
    buildPrompt: (text: string) =>
      `Rewrite the following passage to improve flow, imagery, and clarity while preserving its meaning and voice:\n\n"${text}"`,
  },
  {
    label: "Expand",
    buildPrompt: (text: string) =>
      `Expand the following passage with richer sensory details, emotion, and pacing:\n\n"${text}"`,
  },
  {
    label: "Shorten",
    buildPrompt: (text: string) =>
      `Tighten and shorten the following passage so it reads punchier without losing key beats:\n\n"${text}"`,
  },
  {
    label: "Check Tone",
    buildPrompt: (text: string) =>
      `Analyze the tone, pacing, and character voice of the following passage, and suggest specific improvements:\n\n"${text}"`,
  },
];

export default function WritingAssistant({
  novelId,
  novelTitle,
  chapterId,
  chapterTitle,
  selectedText = "",
}: WritingAssistantProps) {
  const [sessions, setSessions] = useState<ChatSessionSummary[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [input, setInput] = useState("");
  const [includeContext, setIncludeContext] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [hasCustomKey, setHasCustomKey] = useState<boolean | null>(null);

  function refreshAiKeyStatus() {
    fetch(API_ENDPOINTS.ai.settings)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.settings && typeof data.settings.hasCustomKey === "boolean") {
          setHasCustomKey(data.settings.hasCustomKey);
        }
      })
      .catch(() => {});
  }

  useEffect(() => {
    refreshAiKeyStatus();
  }, []);
  const { dialog, promptDialog } = useAppDialog();
  const endRef = useRef<HTMLDivElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  useEffect(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    let cancelled = false;
    setSessions([]);
    setActiveSessionId(null);
    setMessages([]);
    setError("");
    setLoading(false);
    setHistoryLoading(true);

    fetch(API_ENDPOINTS.novels.aiChat(novelId))
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as {
          sessions?: ChatSessionSummary[];
          activeSessionId?: string | null;
          messages?: ChatMessage[];
        };
      })
      .then((data) => {
        if (cancelled || !data) return;
        if (Array.isArray(data.sessions)) {
          setSessions(data.sessions);
        }
        if (data.activeSessionId !== undefined) {
          setActiveSessionId(data.activeSessionId ?? null);
        }
        if (Array.isArray(data.messages) && data.messages.length > 0) {
          const loaded = data.messages;
          setMessages((prev) => (prev.length === 0 ? loaded : prev));
        }
      })
      .catch(() => {
        // Ignore transient history load errors
      })
      .finally(() => {
        if (!cancelled) setHistoryLoading(false);
      });

    return () => {
      cancelled = true;
      abortControllerRef.current?.abort();
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, [novelId]);

  function upsertSession(session: ChatSessionSummary) {
    setActiveSessionId(session.id);
    setSessions((prev) => [session, ...prev.filter((s) => s.id !== session.id)]);
  }

  async function handleSelectSession(sessionId: string) {
    if (!sessionId || sessionId === activeSessionId) return;
    handleStop();
    setActiveSessionId(sessionId);
    setMessages([]);
    setError("");
    setHistoryLoading(true);

    try {
      const data = await apiFetch<{ messages?: ChatMessage[] }>(
        API_ENDPOINTS.novels.aiChat(novelId, sessionId)
      );
      setMessages(Array.isArray(data.messages) ? data.messages : []);
    } catch {
      setError("Failed to load chat thread.");
    } finally {
      setHistoryLoading(false);
    }
  }

  async function handleNewSession() {
    handleStop();
    setError("");
    try {
      const data = await apiFetch<{ session?: ChatSessionSummary }>(
        API_ENDPOINTS.novels.aiChat(novelId),
        { method: "POST", json: {} }
      );
      if (data.session) {
        upsertSession(data.session);
        setMessages([]);
      }
    } catch {
      setError("Failed to create new chat thread.");
    }
  }

  async function handleRenameSession() {
    if (!activeSessionId) return;
    const current = sessions.find((s) => s.id === activeSessionId);
    const nextTitle = await promptDialog({
      title: "Rename Chat Thread",
      defaultValue: current?.title || "New Chat",
      placeholder: "Enter thread name",
      confirmLabel: "Rename",
    });
    if (!nextTitle?.trim()) return;

    try {
      const data = await apiFetch<{ session?: ChatSessionSummary }>(
        API_ENDPOINTS.novels.aiChat(novelId),
        { method: "PATCH", json: { sessionId: activeSessionId, title: nextTitle.trim() } }
      );
      if (data.session) {
        setSessions((prev) =>
          prev.map((s) => (s.id === data.session!.id ? data.session! : s))
        );
      }
    } catch {
      setError("Failed to rename chat thread.");
    }
  }

  async function handleDeleteSession() {
    if (!activeSessionId) return;
    handleStop();
    const targetId = activeSessionId;

    try {
      await apiFetch(API_ENDPOINTS.novels.aiChat(novelId, targetId), {
        method: "DELETE",
      });

      const remaining = sessions.filter((s) => s.id !== targetId);
      setSessions(remaining);
      setMessages([]);
      setError("");

      if (remaining.length > 0) {
        await handleSelectSession(remaining[0].id);
      } else {
        setActiveSessionId(null);
      }
    } catch {
      setError("Failed to delete chat thread.");
    }
  }

  async function requestReply(historyToSend: ChatMessage[], isRegenerate = false) {
    abortControllerRef.current?.abort();
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;

    setError("");
    setLoading(true);

    let fullText = "";
    let displayedLen = 0;
    let streamDone = false;

    const drainLoop = () => {
      return new Promise<void>((resolve) => {
        const tick = () => {
          if (controller.signal.aborted) {
            rafRef.current = null;
            resolve();
            return;
          }

          if (displayedLen < fullText.length) {
            const backlog = fullText.length - displayedLen;
            const step = backlog > 80 ? Math.ceil(backlog / 18) : backlog > 25 ? 3 : 2;
            displayedLen = Math.min(fullText.length, displayedLen + step);
            const slice = fullText.slice(0, displayedLen);
            setMessages([...historyToSend, { role: "assistant", content: slice }]);
          }

          if (streamDone && displayedLen >= fullText.length) {
            rafRef.current = null;
            resolve();
            return;
          }

          rafRef.current = requestAnimationFrame(tick);
        };

        rafRef.current = requestAnimationFrame(tick);
      });
    };

    try {
      const res = await fetch(API_ENDPOINTS.ai.chat, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          novelId,
          chapterId,
          sessionId: activeSessionId ?? undefined,
          includeContext,
          stream: true,
          isRegenerate,
          messages: historyToSend,
        }),
      });

      const contentType = res.headers?.get("content-type") ?? "";
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        setError(data?.error || "Failed to get a response from the assistant.");
        return;
      }

      if (!contentType.includes("text/event-stream") || !res.body) {
        const data = (await res.json()) as { reply?: string; session?: ChatSessionSummary };
        if (data.session) {
          upsertSession(data.session);
        }
        if (data.reply) {
          fullText = data.reply;
          streamDone = true;
          await drainLoop();
        }
        return;
      }

      const drainPromise = drainLoop();
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith("data:")) continue;
          const jsonText = line.slice(5).trim();
          if (!jsonText) continue;

          try {
            const event = JSON.parse(jsonText) as {
              delta?: string;
              done?: boolean;
              error?: string;
              session?: ChatSessionSummary;
            };
            if (event.error) {
              setError(event.error);
              streamDone = true;
              await drainPromise;
              return;
            }
            if (event.delta) {
              fullText += event.delta;
            }
            if (event.session) {
              upsertSession(event.session);
            }
          } catch {
            // Ignore malformed SSE lines
          }
        }
      }

      streamDone = true;
      await drainPromise;
    } catch (err) {
      streamDone = true;
      if ((err as { name?: string })?.name === "AbortError") {
        return;
      }
      setError("Network error. Please try again.");
    } finally {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      setLoading(false);
    }
  }

  async function sendMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    const nextMessages: ChatMessage[] = [...messages, { role: "user", content: trimmed }];
    setMessages(nextMessages);
    setInput("");
    await requestReply(nextMessages);
  }

  function handleStop() {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setLoading(false);
  }

  function handleRetry() {
    if (loading || messages.length === 0) return;
    const last = messages[messages.length - 1];
    const isRegenerate = last.role === "assistant";
    const historyToRetry = isRegenerate ? messages.slice(0, -1) : messages;
    if (historyToRetry.length === 0 || historyToRetry[historyToRetry.length - 1].role !== "user") {
      return;
    }
    setMessages(historyToRetry);
    void requestReply(historyToRetry, isRegenerate);
  }

  async function handleClear() {
    handleStop();
    setMessages([]);
    setError("");
    try {
      await fetch(API_ENDPOINTS.novels.aiChat(novelId, activeSessionId ?? undefined), {
        method: "DELETE",
      });
      if (activeSessionId) {
        const remaining = sessions.filter((s) => s.id !== activeSessionId);
        setSessions(remaining);
        setActiveSessionId(remaining[0]?.id ?? null);
      }
    } catch {
      // Ignore clear error
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    void sendMessage(input);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void sendMessage(input);
    }
  }

  async function handleCopy(content: string, index: number) {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedIndex(index);
      setTimeout(() => setCopiedIndex((prev) => (prev === index ? null : prev)), 1500);
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
  }

  const trimmedSelection = selectedText.trim();
  const canRetry =
    !loading &&
    messages.length > 0 &&
    (messages[messages.length - 1].role === "user" ||
      (messages.length >= 2 && messages[messages.length - 1].role === "assistant"));

  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0, padding: 12, gap: 10 }}>
      <div className="section-header" style={{ marginBottom: 0 }}>
        <div>
          <h2 className="section-title" style={{ margin: 0 }}>
            AI Writing Assistant
          </h2>
          <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>
            {chapterTitle ? `${novelTitle} • ${chapterTitle}` : novelTitle}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <button
            type="button"
            className="btn"
            style={{ padding: "2px 8px", fontSize: 11 }}
            onClick={() => setSettingsOpen(true)}
            title="Configure personal Gemini API key and model"
          >
            API Key
          </button>
          {messages.length > 0 && (
            <button
              type="button"
              className="btn"
              style={{ padding: "2px 8px", fontSize: 11 }}
              onClick={() => void handleClear()}
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Thread Switcher */}
      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
        <select
          className="select-input"
          aria-label="Chat thread"
          value={activeSessionId ?? ""}
          onChange={(e) => void handleSelectSession(e.target.value)}
          style={{ flex: 1, minWidth: 0, fontSize: 12 }}
        >
          {sessions.length === 0 ? (
            <option value="">New Chat</option>
          ) : (
            sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))
          )}
        </select>
        <button
          type="button"
          className="btn"
          style={{ padding: "4px 8px", fontSize: 11, flexShrink: 0 }}
          onClick={() => void handleNewSession()}
          title="Start new chat thread"
        >
          + New
        </button>
        {activeSessionId && (
          <>
            <button
              type="button"
              className="btn"
              style={{ padding: "4px 7px", fontSize: 11, flexShrink: 0 }}
              onClick={() => void handleRenameSession()}
              title="Rename chat thread"
              aria-label="Rename thread"
            >
              ✎
            </button>
            <button
              type="button"
              className="btn btn-danger"
              style={{ padding: "4px 7px", fontSize: 11, flexShrink: 0 }}
              onClick={() => void handleDeleteSession()}
              title="Delete chat thread"
              aria-label="Delete thread"
            >
              ✕
            </button>
          </>
        )}
      </div>

      <label
        style={{
          display: "flex",
          alignItems: "center",
          gap: 6,
          fontSize: 12,
          color: "var(--text-muted)",
          cursor: "pointer",
        }}
      >
        <input
          type="checkbox"
          checked={includeContext}
          onChange={(e) => setIncludeContext(e.target.checked)}
        />
        Include active chapter &amp; lore context
      </label>

      {hasCustomKey === false && (
        <div
          role="note"
          style={{
            fontSize: 11,
            lineHeight: 1.45,
            padding: "7px 9px",
            borderRadius: 6,
            border: "1px solid rgba(212, 163, 115, 0.45)",
            background: "rgba(212, 163, 115, 0.1)",
            color: "var(--text-muted)",
          }}
        >
          <strong style={{ color: "var(--text-primary, inherit)" }}>Free-tier notice:</strong>{" "}
          Prompts and novel text sent on the free tier may be logged or used by Google. To keep
          your story private, add your own paid key in{" "}
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            style={{
              background: "none",
              border: "none",
              padding: 0,
              color: "var(--accent, #d4a373)",
              textDecoration: "underline",
              cursor: "pointer",
              fontSize: "inherit",
            }}
          >
            API Key settings
          </button>
          .
        </div>
      )}

      {hasCustomKey === true && (
        <div
          role="note"
          style={{
            fontSize: 11,
            lineHeight: 1.4,
            padding: "5px 8px",
            borderRadius: 6,
            border: "1px solid var(--border)",
            background: "var(--bg-editor, rgba(0, 0, 0, 0.12))",
            color: "var(--text-muted)",
          }}
        >
          Using your personal API key (requests use your own account &amp; privacy terms).
        </div>
      )}

      {trimmedSelection && (
        <div
          style={{
            padding: 8,
            borderRadius: 8,
            border: "1px solid var(--border)",
            background: "var(--bg-panel, rgba(255, 255, 255, 0.04))",
            display: "flex",
            flexDirection: "column",
            gap: 6,
          }}
        >
          <div
            style={{
              fontSize: 11,
              color: "var(--text-muted)",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
            title={trimmedSelection}
          >
            Selected: &ldquo;{trimmedSelection}&rdquo;
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
            {SELECTION_ACTIONS.map((action) => (
              <button
                key={action.label}
                type="button"
                className="btn"
                disabled={loading}
                style={{ padding: "3px 7px", fontSize: 11 }}
                onClick={() => void sendMessage(action.buildPrompt(trimmedSelection.slice(0, 1500)))}
              >
                {action.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div
        style={{
          flex: 1,
          minHeight: 200,
          overflowY: "auto",
          display: "flex",
          flexDirection: "column",
          gap: 10,
          padding: 8,
          border: "1px solid var(--border)",
          borderRadius: 8,
          background: "var(--bg-editor, rgba(0, 0, 0, 0.12))",
        }}
      >
        {historyLoading && messages.length === 0 ? (
          <div style={{ fontSize: 12, color: "var(--text-muted)", fontStyle: "italic" }}>
            Loading chat history...
          </div>
        ) : messages.length === 0 ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ fontSize: 12, color: "var(--text-muted)", lineHeight: 1.5 }}>
              Ask for scene ideas, dialogue polish, plot feedback, or lore consistency checks.
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  className="btn"
                  style={{
                    textAlign: "left",
                    fontSize: 12,
                    padding: "6px 8px",
                    whiteSpace: "normal",
                  }}
                  onClick={() => void sendMessage(prompt)}
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg, idx) => (
            <div
              key={`${msg.role}-${idx}`}
              style={{
                alignSelf: msg.role === "user" ? "flex-end" : "flex-start",
                maxWidth: "92%",
                padding: "8px 10px",
                borderRadius: 8,
                fontSize: 13,
                lineHeight: 1.5,
                border: "1px solid var(--border)",
                background:
                  msg.role === "user"
                    ? "var(--accent-soft, rgba(212, 163, 115, 0.16))"
                    : "var(--bg-panel, rgba(255, 255, 255, 0.04))",
              }}
            >
              <div style={{ fontSize: 10, fontWeight: 600, color: "var(--text-muted)", marginBottom: 4 }}>
                {msg.role === "user" ? "You" : "Assistant"}
              </div>
              {msg.role === "assistant" ? (
                <>
                  <div
                    className="ai-markdown"
                    dangerouslySetInnerHTML={{ __html: renderMarkdownToSafeHtml(msg.content) }}
                  />
                  {loading && idx === messages.length - 1 && <span className="typing-cursor" aria-hidden="true" />}
                </>
              ) : (
                <div style={{ whiteSpace: "pre-wrap" }}>{msg.content}</div>
              )}
              {msg.role === "assistant" && (
                <div style={{ display: "flex", justifyContent: "flex-end", gap: 6, marginTop: 6 }}>
                  {idx === messages.length - 1 && !loading && (
                    <button
                      type="button"
                      className="btn"
                      style={{ padding: "2px 6px", fontSize: 10 }}
                      onClick={handleRetry}
                    >
                      Regenerate
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: "2px 6px", fontSize: 10 }}
                    onClick={() => void handleCopy(msg.content, idx)}
                  >
                    {copiedIndex === idx ? "Copied" : "Copy"}
                  </button>
                </div>
              )}
            </div>
          ))
        )}

        {loading && (
          <div style={{ fontSize: 12, color: "var(--text-muted)", fontStyle: "italic" }}>
            Thinking...
          </div>
        )}
        <div ref={endRef} />
      </div>

      {error && (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <div style={{ color: "var(--danger)", fontSize: 12, lineHeight: 1.4 }}>{error}</div>
          {canRetry && (
            <button
              type="button"
              className="btn"
              style={{ padding: "2px 8px", fontSize: 11, flexShrink: 0 }}
              onClick={handleRetry}
            >
              Retry
            </button>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <textarea
          className="text-input"
          rows={3}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask about your story, characters, or next scene..."
          style={{ resize: "vertical", lineHeight: 1.4 }}
        />
        <div style={{ display: "flex", gap: 6 }}>
          {loading ? (
            <button
              type="button"
              className="btn btn-danger"
              onClick={handleStop}
              style={{ flex: 1, padding: "7px 12px" }}
            >
              Stop
            </button>
          ) : (
            <button
              className="btn btn-primary"
              type="submit"
              disabled={!input.trim()}
              style={{ flex: 1, padding: "7px 12px" }}
            >
              Send
            </button>
          )}
        </div>
      </form>

      <AppDialog dialog={dialog} />
      {settingsOpen && (
        <AiSettingsModal
          onClose={() => {
            setSettingsOpen(false);
            refreshAiKeyStatus();
          }}
        />
      )}
    </div>
  );
}
