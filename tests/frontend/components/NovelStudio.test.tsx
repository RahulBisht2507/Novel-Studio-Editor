// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { screen, waitFor } from "@testing-library/dom";
import "@testing-library/jest-dom/vitest";

const { mockRefresh } = vi.hoisted(() => ({
  mockRefresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: mockRefresh }),
}));

vi.mock("@/components/RichTextEditor", () => ({
  default: ({ value }: { value: string }) => <div data-testid="rich-editor">{value}</div>,
}));

import NovelStudio from "@/components/NovelStudio";

describe("NovelStudio", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("loads novels and displays chapters", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url === "/api/novels") {
        return {
          ok: true,
          json: async () => ({
            novels: [{ id: "n1", title: "The Merchant of Time", subtitle: "", synopsis: "", dailyGoal: 1000, chapters: [] }],
          }),
        };
      }
      if (url === "/api/novels/n1") {
        return {
          ok: true,
          json: async () => ({
            novel: {
              id: "n1",
              title: "The Merchant of Time",
              subtitle: "",
              synopsis: "",
              dailyGoal: 1000,
              chapters: [
                {
                  id: "c1",
                  novelId: "n1",
                  title: "Chapter 1",
                  content: "<p>Opening scene</p>",
                  orderIndex: 0,
                  wordCount: 2,
                  updatedAt: new Date().toISOString(),
                },
              ],
              loreEntries: [],
            },
          }),
        };
      }
      return { ok: true, json: async () => ({}) };
    });

    vi.stubGlobal("fetch", fetchMock);

    render(<NovelStudio user={{ userId: "u1", email: "a@b.com", name: "Author" }} />);

    await waitFor(() => {
      expect(screen.getByTestId("rich-editor")).toHaveTextContent("<p>Opening scene</p>");
    });
    expect(screen.getByText("Chapter 1")).toBeInTheDocument();
    cleanup();
    await new Promise((r) => setTimeout(r, 0));
  });
});
