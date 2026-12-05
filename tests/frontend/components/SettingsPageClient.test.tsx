// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { screen, waitFor } from "@testing-library/dom";
import "@testing-library/jest-dom/vitest";

const { mockPush, mockRefresh } = vi.hoisted(() => ({
  mockPush: vi.fn(),
  mockRefresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush, refresh: mockRefresh }),
}));

import SettingsPageClient from "@/components/studio/SettingsPageClient";

describe("SettingsPageClient", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("renders User Settings and AI Settings tabs and saves both", async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/ai/settings" && (!init || init.method !== "PUT")) {
        return {
          ok: true,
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
      if (url === "/api/auth/me" && init?.method === "PATCH") {
        return {
          ok: true,
          json: async () => ({
            user: { userId: "u1", email: "writer@example.com", name: "Elena Vance" },
          }),
        };
      }
      if (url === "/api/ai/settings" && init?.method === "PUT") {
        return {
          ok: true,
          json: async () => ({
            settings: {
              hasCustomKey: true,
              maskedKey: "AIza••••9876",
              model: "gemini-2.5-pro",
              defaultModel: "gemini-3.5-flash-lite",
              hasServerDefaultKey: true,
            },
          }),
        };
      }
      return { ok: true, json: async () => ({}) };
    });

    vi.stubGlobal("fetch", fetchMock);

    render(
      <SettingsPageClient
        initialUser={{ userId: "u1", email: "writer@example.com", name: "Elena" }}
      />
    );

    expect(screen.getByRole("tab", { name: /User Settings/i })).toHaveAttribute(
      "aria-selected",
      "true"
    );
    expect(screen.getByRole("tabpanel", { name: "User Settings" })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Display Name"), {
      target: { value: "Elena Vance" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save User Settings" }));

    await waitFor(() => {
      expect(screen.getByText("Profile settings saved.")).toBeInTheDocument();
    });

    // Switch to AI Settings tab
    fireEvent.click(screen.getByRole("tab", { name: /AI Settings/i }));
    expect(screen.getByRole("tabpanel", { name: "AI Settings" })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText(/App default key/i)).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/Personal Gemini API Key/i), {
      target: { value: "AIzaSyPersonalKey9876" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save AI Settings" }));

    await waitFor(() => {
      expect(screen.getByText(/Personal key \(AIza••••9876\)/i)).toBeInTheDocument();
    });
  });
});
