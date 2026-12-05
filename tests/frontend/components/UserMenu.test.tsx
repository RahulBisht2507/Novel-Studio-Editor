// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { screen } from "@testing-library/dom";
import "@testing-library/jest-dom/vitest";

import UserMenu from "@/components/studio/UserMenu";

describe("UserMenu", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it("opens dropdown with only Settings link and Sign Out", () => {
    const onLogout = vi.fn();

    render(
      <UserMenu
        user={{ userId: "u1", email: "writer@example.com", name: "Elena" }}
        onLogout={onLogout}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /Elena/i }));

    const settingsLink = screen.getByRole("menuitem", { name: /Settings/i });
    expect(settingsLink).toHaveAttribute("href", "/settings");
    expect(screen.queryByRole("menuitem", { name: /AI Settings/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("menuitem", { name: /Sign Out/i }));
    expect(onLogout).toHaveBeenCalledTimes(1);
  });
});
