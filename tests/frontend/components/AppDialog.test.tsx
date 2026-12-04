// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { fireEvent, screen, waitFor } from "@testing-library/dom";
import "@testing-library/jest-dom/vitest";
import { useState } from "react";

import AppDialog, { useAppDialog } from "@/components/AppDialog";

function DialogHarness() {
  const { dialog, promptDialog, confirmDialog } = useAppDialog();
  const [result, setResult] = useState("");

  return (
    <div>
      <button
        type="button"
        onClick={async () => {
          const val = await promptDialog({
            title: "Rename Chat Thread",
            defaultValue: "Old Title",
            confirmLabel: "Rename",
          });
          setResult(val === null ? "cancelled" : val);
        }}
      >
        Open Prompt
      </button>
      <button
        type="button"
        onClick={async () => {
          const ok = await confirmDialog({
            title: "Delete Chapter",
            message: "Are you sure?",
            confirmLabel: "Delete",
            danger: true,
          });
          setResult(ok ? "confirmed" : "declined");
        }}
      >
        Open Confirm
      </button>
      <div data-testid="result">{result}</div>
      <AppDialog dialog={dialog} />
    </div>
  );
}

describe("AppDialog", () => {
  afterEach(() => {
    cleanup();
  });

  it("handles prompt submit and cancel", async () => {
    render(<DialogHarness />);

    fireEvent.click(screen.getByRole("button", { name: "Open Prompt" }));
    const input = await screen.findByDisplayValue("Old Title");
    fireEvent.change(input, { target: { value: "New Title" } });
    fireEvent.click(screen.getByRole("button", { name: "Rename" }));

    await waitFor(() => {
      expect(screen.getByTestId("result")).toHaveTextContent("New Title");
    });

    fireEvent.click(screen.getByRole("button", { name: "Open Prompt" }));
    await screen.findByDisplayValue("Old Title");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    await waitFor(() => {
      expect(screen.getByTestId("result")).toHaveTextContent("cancelled");
    });
  });

  it("handles confirm dialog", async () => {
    render(<DialogHarness />);

    fireEvent.click(screen.getByRole("button", { name: "Open Confirm" }));
    expect(await screen.findByText("Are you sure?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));

    await waitFor(() => {
      expect(screen.getByTestId("result")).toHaveTextContent("confirmed");
    });
  });
});
