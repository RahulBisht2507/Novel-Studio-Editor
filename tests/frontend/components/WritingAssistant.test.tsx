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

  it("renders quick prompts, loads saved history, sends prompt, and clears chat", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          messages: [{ role: "assistant", content: "Previously saved tip." }],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ "content-type": "application/json" }),
        json: async () => ({
          reply: "### Scene Idea\n* **Hook:** Have Elena confront the clockmaker.",
          model: "gemini-3.5-flash-lite",
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ ok: true }),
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
      expect(screen.getByText("Previously saved tip.")).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText("Ask about your story, characters, or next scene..."), {
      target: { value: "What should happen next?" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    await waitFor(() => {
      expect(screen.getByRole("heading", { level: 3, name: "Scene Idea" })).toBeInTheDocument();
      expect(screen.getByText("Hook:")).toBeInTheDocument();
      expect(screen.getByText(/Have Elena confront the clockmaker\./)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(screen.queryByRole("heading", { level: 3, name: "Scene Idea" })).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenLastCalledWith("/api/novels/n1/ai-chat", { method: "DELETE" });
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

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ messages: [] }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 503,
        headers: new Headers({ "content-type": "application/json" }),
        json: async () => ({ error: "GEMINI_API_KEY is not set in .env." }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ "content-type": "text/event-stream" }),
        body: sseStream,
      });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <WritingAssistant
        novelId="n1"
        novelTitle="Clockwork Dawn"
        selectedText="The clock ticked loudly in the quiet hall."
      />
    );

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
