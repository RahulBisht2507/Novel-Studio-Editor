// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { fireEvent, screen, waitFor } from "@testing-library/dom";
import "@testing-library/jest-dom/vitest";

import WritingAssistant from "@/components/WritingAssistant";

describe("WritingAssistant", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("renders quick prompts, loads sessions, creates new thread, sends prompt, and clears thread", async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/ai/settings") {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            settings: {
              hasCustomKey: false,
              maskedKey: null,
              model: null,
              defaultModel: "gemini-3.5-flash-lite",
              hasServerDefaultKey: true,
            },
          }),
        };
      }
      if (url === "/api/novels/n1/ai-chat" && (!init || !init.method)) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            sessions: [{ id: "s1", title: "Plot Thread", updatedAt: "2026-12-04T10:00:00.000Z" }],
            activeSessionId: "s1",
            messages: [{ role: "assistant", content: "Previously saved tip." }],
          }),
        };
      }
      if (url === "/api/novels/n1/ai-chat" && init?.method === "POST") {
        return {
          ok: true,
          status: 201,
          json: async () => ({
            session: { id: "s2", title: "New Chat", updatedAt: "2026-12-04T10:01:00.000Z" },
          }),
        };
      }
      if (url === "/api/ai/chat") {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ "content-type": "application/json" }),
          json: async () => ({
            reply: "### Scene Idea\n* **Hook:** Have Elena confront the clockmaker.",
            model: "gemini-3.5-flash-lite",
            session: { id: "s2", title: "What should happen next?", updatedAt: "2026-12-04T10:02:00.000Z" },
          }),
        };
      }
      if (url === "/api/novels/n1/ai-chat?sessionId=s2" && init?.method === "DELETE") {
        return {
          ok: true,
          status: 200,
          json: async () => ({ ok: true }),
        };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <WritingAssistant
        novelId="n1"
        novelTitle="Clockwork Dawn"
        chapterId="c1"
        chapterTitle="Chapter 1"
      />
    );

    expect(screen.getByText("AI Writing Assistant")).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText(/Free-tier notice:/i)).toBeInTheDocument();
      expect(screen.getByText("Previously saved tip.")).toBeInTheDocument();
      expect(screen.getByLabelText("Chat thread")).toHaveValue("s1");
    });

    fireEvent.click(screen.getByRole("button", { name: "+ New" }));
    await waitFor(() => {
      expect(screen.getByLabelText("Chat thread")).toHaveValue("s2");
      expect(screen.queryByText("Previously saved tip.")).not.toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText("Ask about your story, characters, or next scene..."), {
      target: { value: "What should happen next?" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    await waitFor(
      () => {
        expect(screen.getByRole("heading", { level: 3, name: "Scene Idea" })).toBeInTheDocument();
        expect(screen.getByText("Hook:")).toBeInTheDocument();
        expect(screen.getByText(/Have Elena confront the clockmaker\./)).toBeInTheDocument();
      },
      { timeout: 3000 }
    );

    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(screen.queryByRole("heading", { level: 3, name: "Scene Idea" })).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenLastCalledWith("/api/novels/n1/ai-chat?sessionId=s2", { method: "DELETE" });
  });

  it("shows API error message with Retry and supports SSE streaming + selection actions", async () => {
    const encoder = new TextEncoder();
    const sseStream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode('data: {"delta":"Sharper "}\n\n'));
        controller.enqueue(encoder.encode('data: {"delta":"prose."}\n\n'));
        controller.enqueue(encoder.encode('data: {"done":true}\n\n'));
        controller.close();
      },
    });

    let chatAttempts = 0;
    const fetchMock = vi.fn(async (url: string) => {
      if (url === "/api/ai/settings") {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            settings: {
              hasCustomKey: true,
              maskedKey: "AIza••••9876",
              model: null,
              defaultModel: "gemini-3.5-flash-lite",
              hasServerDefaultKey: true,
            },
          }),
        };
      }
      if (url === "/api/novels/n1/ai-chat") {
        return {
          ok: true,
          status: 200,
          json: async () => ({ messages: [] }),
        };
      }
      if (url === "/api/ai/chat") {
        chatAttempts += 1;
        if (chatAttempts === 1) {
          return {
            ok: false,
            status: 503,
            headers: new Headers({ "content-type": "application/json" }),
            json: async () => ({ error: "GEMINI_API_KEY is not set in .env." }),
          };
        }
        return {
          ok: true,
          status: 200,
          headers: new Headers({ "content-type": "text/event-stream" }),
          body: sseStream,
        };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <WritingAssistant
        novelId="n1"
        novelTitle="Clockwork Dawn"
        selectedText="The clock ticked loudly in the quiet hall."
      />
    );

    await waitFor(() => {
      expect(screen.getByText(/Using your personal API key/i)).toBeInTheDocument();
    });

    expect(screen.getByText(/Selected:/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Rewrite" }));

    await waitFor(() => {
      expect(screen.getByText("GEMINI_API_KEY is not set in .env.")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => {
      expect(screen.getByText("Sharper prose.")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Regenerate" })).toBeInTheDocument();
    });
  });
});
