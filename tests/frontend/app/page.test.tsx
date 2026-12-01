// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { screen, waitFor } from "@testing-library/dom";
import "@testing-library/jest-dom/vitest";

const { mockGetSessionUser } = vi.hoisted(() => ({
  mockGetSessionUser: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));

vi.mock("@/lib/auth", () => ({
  getSessionUser: mockGetSessionUser,
}));

vi.mock("@/components/RichTextEditor", () => ({
  default: ({ value }: { value: string }) => <div data-testid="rich-editor">{value}</div>,
}));

import HomePage from "@/app/page";

describe("HomePage", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("renders AuthView when unauthenticated and NovelStudio when authenticated", async () => {
    mockGetSessionUser.mockResolvedValue(null);
    const unauthEl = await HomePage();
    render(unauthEl);
    expect(screen.getByRole("button", { name: "Sign In" })).toBeInTheDocument();
    cleanup();

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ novels: [] }),
      })
    );
    mockGetSessionUser.mockResolvedValue({ userId: "u1", email: "a@b.com", name: "Author" });
    const authEl = await HomePage();
    render(authEl);
    await waitFor(() => {
      expect(screen.getByText(/Novel Studio/i)).toBeInTheDocument();
    });
  });
});
