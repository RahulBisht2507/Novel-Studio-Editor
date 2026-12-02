// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { fireEvent, screen, waitFor } from "@testing-library/dom";
import "@testing-library/jest-dom/vitest";

const mockRefresh = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: mockRefresh }),
}));

import AuthView from "@/components/AuthView";

describe("AuthView", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("renders sign-in form by default and toggles to register", () => {
    render(<AuthView />);
    expect(screen.getByRole("button", { name: "Sign In" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect(screen.getByPlaceholderText("Your pen name")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Create Account" })).toBeInTheDocument();
  });

  it("transitions to 6-digit OTP verification after registration and verifies OTP", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: async () => ({
          requiresVerification: true,
          email: "author@example.com",
          message: "Verification code sent to your email.",
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ user: { id: "u1", email: "author@example.com", name: "Author" } }),
      });
    vi.stubGlobal("fetch", fetchMock);

    render(<AuthView />);
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));

    fireEvent.change(screen.getByPlaceholderText("Your pen name"), { target: { value: "Author" } });
    fireEvent.change(screen.getByPlaceholderText("author@example.com"), { target: { value: "author@example.com" } });
    fireEvent.change(screen.getByPlaceholderText("At least 6 characters"), { target: { value: "secret123" } });
    fireEvent.click(screen.getByRole("button", { name: "Create Account" }));

    await waitFor(() => {
      expect(screen.getByPlaceholderText("000000")).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText("000000"), { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: "Verify & Sign In" }));

    await waitFor(() => {
      expect(mockRefresh).toHaveBeenCalled();
    });
  });

  it("opens OTP verification when login returns 403 EMAIL_NOT_VERIFIED and supports resend", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 403,
        json: async () => ({
          code: "EMAIL_NOT_VERIFIED",
          email: "author@example.com",
          error: "Please verify your email",
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ ok: true, message: "A new verification code has been sent." }),
      });
    vi.stubGlobal("fetch", fetchMock);

    render(<AuthView />);
    fireEvent.change(screen.getByPlaceholderText("author@example.com"), { target: { value: "author@example.com" } });
    fireEvent.change(screen.getByPlaceholderText("At least 6 characters"), { target: { value: "secret123" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign In" }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Resend code" })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Resend code" }));
    await waitFor(() => {
      expect(screen.getByText("A new verification code has been sent.")).toBeInTheDocument();
    });
  });

  it("supports forgot password flow with OTP verification and password mismatch check", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          message: "If an account exists for this email, a password reset code has been sent.",
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          message: "Password reset successfully. You can now sign in.",
        }),
      });
    vi.stubGlobal("fetch", fetchMock);

    render(<AuthView />);
    fireEvent.click(screen.getByRole("button", { name: "Forgot password?" }));

    fireEvent.change(screen.getByPlaceholderText("author@example.com"), {
      target: { value: "author@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send Reset Code" }));

    await waitFor(() => {
      expect(screen.getByPlaceholderText("000000")).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText("000000"), { target: { value: "654321" } });
    fireEvent.change(screen.getByPlaceholderText("New password (at least 6 characters)"), {
      target: { value: "newsecret123" },
    });
    fireEvent.change(screen.getByPlaceholderText("Confirm new password"), {
      target: { value: "mismatch123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Reset Password" }));

    expect(screen.getByText("Passwords do not match")).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText("Confirm new password"), {
      target: { value: "newsecret123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Reset Password" }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Sign In" })).toBeInTheDocument();
      expect(screen.getByText("Password reset successfully. You can now sign in.")).toBeInTheDocument();
    });
  });
});
