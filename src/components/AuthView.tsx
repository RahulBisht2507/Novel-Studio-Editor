"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { API_ENDPOINTS } from "@/lib/endpoints";
import { ApiError, apiFetch } from "@/lib/api-client";

type AuthMode = "login" | "register" | "verify" | "forgot" | "reset";

export default function AuthView() {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [pendingEmail, setPendingEmail] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);

  function switchMode(nextMode: AuthMode) {
    setMode(nextMode);
    setError("");
    setInfo("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setInfo("");
    setLoading(true);

    try {
      if (mode === "verify") {
        await apiFetch(API_ENDPOINTS.auth.verifyOtp, {
          method: "POST",
          json: { email: pendingEmail || email, code: otp },
        });
        router.refresh();
        return;
      }

      if (mode === "forgot") {
        const data = await apiFetch<{ message?: string }>(API_ENDPOINTS.auth.forgotPassword, {
          method: "POST",
          json: { email },
        });
        setPendingEmail(email);
        setOtp("");
        setNewPassword("");
        setConfirmPassword("");
        setMode("reset");
        setInfo(data.message || "Enter the 6-digit reset code sent to your email.");
        return;
      }

      if (mode === "reset") {
        if (newPassword !== confirmPassword) {
          setError("Passwords do not match");
          return;
        }
        const targetEmail = pendingEmail || email;
        const data = await apiFetch<{ message?: string }>(API_ENDPOINTS.auth.resetPassword, {
          method: "POST",
          json: { email: targetEmail, code: otp, newPassword },
        });
        setEmail(targetEmail);
        setPassword("");
        setOtp("");
        setNewPassword("");
        setConfirmPassword("");
        setMode("login");
        setInfo(data.message || "Password reset successfully. You can now sign in.");
        return;
      }

      const endpoint =
        mode === "login" ? API_ENDPOINTS.auth.login : API_ENDPOINTS.auth.register;
      const data = await apiFetch<{
        requiresVerification?: boolean;
        email?: string;
        message?: string;
      }>(endpoint, {
        method: "POST",
        json: mode === "login" ? { email, password } : { name, email, password },
      });

      if (data.requiresVerification) {
        setPendingEmail(data.email || email);
        setOtp("");
        setMode("verify");
        setInfo(data.message || "Enter the 6-digit verification code sent to your email.");
        return;
      }

      router.refresh();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 403 && err.code === "EMAIL_NOT_VERIFIED") {
          const errData = err.data as { email?: string } | undefined;
          setPendingEmail(errData?.email || email);
          setOtp("");
          setMode("verify");
          setInfo("Your email is not verified yet. Enter the 6-digit code sent to your email.");
          return;
        }
        setError(err.message);
      } else {
        setError("Network error. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleResendOtp() {
    setError("");
    setInfo("");
    setResending(true);
    try {
      const endpoint =
        mode === "reset"
          ? API_ENDPOINTS.auth.forgotPassword
          : API_ENDPOINTS.auth.resendOtp;
      const data = await apiFetch<{ message?: string }>(endpoint, {
        method: "POST",
        json: { email: pendingEmail || email },
      });
      setInfo(data.message || "A new verification code has been sent.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Network error. Please try again.");
    } finally {
      setResending(false);
    }
  }

  const subtitle =
    mode === "login"
      ? "Sign in to your cloud writing workspace"
      : mode === "register"
        ? "Create a free author account"
        : mode === "forgot"
          ? "Reset your password"
          : mode === "reset"
            ? `Reset password for ${pendingEmail || email}`
            : `Verify ${pendingEmail || email}`;

  const submitLabel = loading
    ? "Please wait..."
    : mode === "login"
      ? "Sign In"
      : mode === "register"
        ? "Create Account"
        : mode === "forgot"
          ? "Send Reset Code"
          : mode === "reset"
            ? "Reset Password"
            : "Verify & Sign In";

  return (
    <main className="auth-wrapper">
      <div className="auth-card">
        <div style={{ marginBottom: 18 }}>
          <div style={{ fontSize: 22, fontWeight: 700, marginBottom: 4 }}>
            ⏳ Novel Studio
          </div>
          <div style={{ color: "var(--text-muted)", fontSize: 13 }}>{subtitle}</div>
        </div>

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {mode === "register" && (
            <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span style={{ fontSize: 12, color: "var(--text-muted)" }}>Author Name</span>
              <input
                className="text-input"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your pen name"
              />
            </label>
          )}

          {(mode === "login" || mode === "register" || mode === "forgot") && (
            <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span style={{ fontSize: 12, color: "var(--text-muted)" }}>Email</span>
              <input
                className="text-input"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="author@example.com"
              />
            </label>
          )}

          {(mode === "login" || mode === "register") && (
            <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span style={{ fontSize: 12, color: "var(--text-muted)" }}>Password</span>
              <input
                className="text-input"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
              />
            </label>
          )}

          {mode === "login" && (
            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: -4 }}>
              <button
                type="button"
                className="btn"
                style={{ padding: "2px 6px", fontSize: 12 }}
                onClick={() => switchMode("forgot")}
              >
                Forgot password?
              </button>
            </div>
          )}

          {(mode === "verify" || mode === "reset") && (
            <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                {mode === "reset" ? "6-Digit Reset Code" : "6-Digit Verification Code"}
              </span>
              <input
                className="text-input"
                type="text"
                inputMode="numeric"
                pattern="\d{6}"
                maxLength={6}
                required
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="000000"
                style={{ letterSpacing: "0.25em", textAlign: "center", fontSize: 18, fontWeight: 600 }}
              />
            </label>
          )}

          {mode === "reset" && (
            <>
              <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <span style={{ fontSize: 12, color: "var(--text-muted)" }}>New Password</span>
                <input
                  className="text-input"
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New password (at least 6 characters)"
                />
              </label>

              <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <span style={{ fontSize: 12, color: "var(--text-muted)" }}>Confirm New Password</span>
                <input
                  className="text-input"
                  type="password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirm new password"
                />
              </label>
            </>
          )}

          {info && (
            <div style={{ color: "var(--text-muted)", fontSize: 13 }}>{info}</div>
          )}

          {error && (
            <div style={{ color: "var(--danger)", fontSize: 13 }}>{error}</div>
          )}

          <button className="btn btn-primary" type="submit" disabled={loading} style={{ padding: "8px 12px" }}>
            {submitLabel}
          </button>
        </form>

        <div style={{ marginTop: 14, textAlign: "center", fontSize: 13, color: "var(--text-muted)" }}>
          {mode === "verify" || mode === "reset" ? (
            <div style={{ display: "flex", justifyContent: "center", gap: 8, flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn"
                disabled={resending}
                style={{ padding: "2px 8px" }}
                onClick={handleResendOtp}
              >
                {resending ? "Sending..." : "Resend code"}
              </button>
              <button
                type="button"
                className="btn"
                style={{ padding: "2px 8px" }}
                onClick={() => switchMode("login")}
              >
                Back to sign in
              </button>
            </div>
          ) : mode === "forgot" ? (
            <button
              type="button"
              className="btn"
              style={{ padding: "2px 8px" }}
              onClick={() => switchMode("login")}
            >
              Back to sign in
            </button>
          ) : mode === "login" ? (
            <>
              New here?{" "}
              <button
                type="button"
                className="btn"
                style={{ padding: "2px 8px", marginLeft: 4 }}
                onClick={() => switchMode("register")}
              >
                Create account
              </button>
            </>
          ) : (
            <>
              Already have an account?{" "}
              <button
                type="button"
                className="btn"
                style={{ padding: "2px 8px", marginLeft: 4 }}
                onClick={() => switchMode("login")}
              >
                Sign in
              </button>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
