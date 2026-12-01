"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type AuthMode = "login" | "register" | "verify";

export default function AuthView() {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [pendingEmail, setPendingEmail] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setInfo("");
    setLoading(true);

    try {
      if (mode === "verify") {
        const res = await fetch("/api/auth/verify-otp", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: pendingEmail || email, code: otp }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Verification failed");
          return;
        }
        router.refresh();
        return;
      }

      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          mode === "login" ? { email, password } : { name, email, password }
        ),
      });
      const data = await res.json();

      if (res.status === 403 && data.code === "EMAIL_NOT_VERIFIED") {
        setPendingEmail(data.email || email);
        setOtp("");
        setMode("verify");
        setInfo("Your email is not verified yet. Enter the 6-digit code sent to your email.");
        return;
      }

      if (!res.ok) {
        setError(data.error || "Authentication failed");
        return;
      }

      if (data.requiresVerification) {
        setPendingEmail(data.email || email);
        setOtp("");
        setMode("verify");
        setInfo(data.message || "Enter the 6-digit verification code sent to your email.");
        return;
      }

      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleResendOtp() {
    setError("");
    setInfo("");
    setResending(true);
    try {
      const res = await fetch("/api/auth/resend-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: pendingEmail || email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to resend code");
        return;
      }
      setInfo(data.message || "A new verification code has been sent.");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setResending(false);
    }
  }

  const subtitle =
    mode === "login"
      ? "Sign in to your cloud writing workspace"
      : mode === "register"
        ? "Create a free author account"
        : `Verify ${pendingEmail || email}`;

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

          {mode !== "verify" ? (
            <>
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
            </>
          ) : (
            <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span style={{ fontSize: 12, color: "var(--text-muted)" }}>6-Digit Verification Code</span>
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

          {info && (
            <div style={{ color: "var(--text-muted)", fontSize: 13 }}>{info}</div>
          )}

          {error && (
            <div style={{ color: "var(--danger)", fontSize: 13 }}>{error}</div>
          )}

          <button className="btn btn-primary" type="submit" disabled={loading} style={{ padding: "8px 12px" }}>
            {loading
              ? "Please wait..."
              : mode === "login"
                ? "Sign In"
                : mode === "register"
                  ? "Create Account"
                  : "Verify & Sign In"}
          </button>
        </form>

        <div style={{ marginTop: 14, textAlign: "center", fontSize: 13, color: "var(--text-muted)" }}>
          {mode === "verify" ? (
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
                onClick={() => {
                  setMode("login");
                  setError("");
                  setInfo("");
                }}
              >
                Back to sign in
              </button>
            </div>
          ) : mode === "login" ? (
            <>
              New here?{" "}
              <button
                type="button"
                className="btn"
                style={{ padding: "2px 8px", marginLeft: 4 }}
                onClick={() => {
                  setMode("register");
                  setError("");
                  setInfo("");
                }}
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
                onClick={() => {
                  setMode("login");
                  setError("");
                  setInfo("");
                }}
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
