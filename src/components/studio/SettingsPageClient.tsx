"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Hourglass, LogOut, Settings, Sparkles } from "lucide-react";
import type { AuthPayload } from "@/lib/auth";
import { API_ENDPOINTS } from "@/lib/endpoints";
import { apiFetch } from "@/lib/api-client";

interface UserAiSettingsView {
  hasCustomKey: boolean;
  maskedKey: string | null;
  model: string | null;
  defaultModel: string;
  hasServerDefaultKey: boolean;
}

interface SettingsPageClientProps {
  initialUser: AuthPayload;
  initialTab?: "user" | "ai";
}

const PRESET_MODELS = [
  { value: "", label: "Use server default" },
  { value: "gemini-3.5-flash-lite", label: "gemini-3.5-flash-lite (Fast / Free tier)" },
  { value: "gemini-2.5-flash", label: "gemini-2.5-flash (Balanced)" },
  { value: "gemini-2.5-pro", label: "gemini-2.5-pro (Strongest reasoning & prose)" },
];

export default function SettingsPageClient({
  initialUser,
  initialTab = "user",
}: SettingsPageClientProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"user" | "ai">(initialTab);
  const [user, setUser] = useState<AuthPayload>(initialUser);

  // User profile form state
  const [name, setName] = useState(initialUser.name);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [userSaving, setUserSaving] = useState(false);
  const [userError, setUserError] = useState("");
  const [userStatus, setUserStatus] = useState("");

  // AI settings form state
  const [aiSettings, setAiSettings] = useState<UserAiSettingsView | null>(null);
  const [aiLoading, setAiLoading] = useState(true);
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [modelInput, setModelInput] = useState("");
  const [aiSaving, setAiSaving] = useState(false);
  const [aiError, setAiError] = useState("");
  const [aiStatus, setAiStatus] = useState("");

  useEffect(() => {
    let cancelled = false;
    fetch(API_ENDPOINTS.ai.settings)
      .then(async (res) => {
        const data = await res.json().catch(() => null);
        if (!res.ok) throw new Error(data?.error || "Failed to load AI settings");
        return data as { settings: UserAiSettingsView };
      })
      .then((data) => {
        if (cancelled) return;
        setAiSettings(data.settings);
        setModelInput(data.settings.model ?? "");
      })
      .catch((err) => {
        if (cancelled) return;
        setAiError(err instanceof Error ? err.message : "Failed to load AI settings");
      })
      .finally(() => {
        if (!cancelled) setAiLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  async function handleLogout() {
    await fetch(API_ENDPOINTS.auth.logout, { method: "POST" });
    router.push("/");
    router.refresh();
  }

  async function handleSaveUser(e: React.FormEvent) {
    e.preventDefault();
    setUserError("");
    setUserStatus("");

    const trimmedName = name.trim();
    if (!trimmedName) {
      setUserError("Display name is required.");
      return;
    }

    setUserSaving(true);
    try {
      const payload: { name: string; currentPassword?: string; newPassword?: string } = {
        name: trimmedName,
      };
      if (newPassword) {
        payload.currentPassword = currentPassword;
        payload.newPassword = newPassword;
      }

      const data = await apiFetch<{ user: AuthPayload }>(API_ENDPOINTS.auth.me, {
        method: "PATCH",
        json: payload,
      });

      setUser(data.user);
      setName(data.user.name);
      setCurrentPassword("");
      setNewPassword("");
      setUserStatus("Profile settings saved.");
      router.refresh();
    } catch (err) {
      setUserError(err instanceof Error ? err.message : "Failed to update settings");
    } finally {
      setUserSaving(false);
    }
  }

  async function handleSaveAi(e: React.FormEvent) {
    e.preventDefault();
    setAiError("");
    setAiStatus("");
    setAiSaving(true);
    try {
      const payload: { apiKey?: string; model: string } = {
        model: modelInput.trim(),
      };
      if (apiKeyInput.trim()) {
        payload.apiKey = apiKeyInput.trim();
      }
      const data = await apiFetch<{ settings: UserAiSettingsView }>(
        API_ENDPOINTS.ai.settings,
        {
          method: "PUT",
          json: payload,
        }
      );
      setAiSettings(data.settings);
      setApiKeyInput("");
      setModelInput(data.settings.model ?? "");
      setAiStatus("AI settings saved! They will be used on your next message.");
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Failed to save AI settings");
    } finally {
      setAiSaving(false);
    }
  }

  async function handleClearAiKey() {
    setAiError("");
    setAiStatus("");
    setAiSaving(true);
    try {
      const data = await apiFetch<{ settings: UserAiSettingsView }>(
        API_ENDPOINTS.ai.settings,
        {
          method: "PUT",
          json: { clearKey: true },
        }
      );
      setAiSettings(data.settings);
      setApiKeyInput("");
      setAiStatus("Personal API key removed.");
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Failed to clear API key");
    } finally {
      setAiSaving(false);
    }
  }

  const isPresetModel = PRESET_MODELS.some((m) => m.value === modelInput);

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <header className="topbar">
        <div className="topbar-group">
          <Link href="/" className="btn" style={{ textDecoration: "none" }}>
            <ArrowLeft size={14} />
            <span>Back to Studio</span>
          </Link>
          <span className="brand">
            <Hourglass size={16} style={{ color: "var(--accent)" }} />
            <span>Novel Studio • Settings</span>
          </span>
        </div>
        <div className="topbar-group">
          <span style={{ fontSize: 12, color: "var(--text-muted)" }}>{user.email}</span>
          <button type="button" className="btn btn-danger" onClick={() => void handleLogout()}>
            <LogOut size={14} />
            <span>Sign Out</span>
          </button>
        </div>
      </header>

      <main
        style={{
          flex: 1,
          width: "100%",
          maxWidth: 920,
          margin: "32px auto",
          padding: "0 20px",
          display: "flex",
          flexDirection: "column",
          gap: 24,
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: 24, letterSpacing: "-0.02em" }}>
            Account &amp; Studio Settings
          </h1>
          <p style={{ margin: "6px 0 0", fontSize: 13, color: "var(--text-muted)" }}>
            Manage your author profile, password, and personal Gemini AI configuration.
          </p>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "minmax(180px, 210px) 1fr",
            gap: 24,
            alignItems: "start",
          }}
        >
          <div
            role="tablist"
            aria-label="Settings sections"
            aria-orientation="vertical"
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 6,
            }}
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "user"}
              className={`btn ${activeTab === "user" ? "active" : ""}`}
              style={{ justifyContent: "flex-start" }}
              onClick={() => setActiveTab("user")}
            >
              <Settings size={14} />
              <span>User Settings</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "ai"}
              className={`btn ${activeTab === "ai" ? "active" : ""}`}
              style={{ justifyContent: "flex-start" }}
              onClick={() => setActiveTab("ai")}
            >
              <Sparkles size={14} />
              <span>AI Settings</span>
            </button>
          </div>

          <div style={{ minWidth: 0 }}>

        {activeTab === "user" && (
          <section
            role="tabpanel"
            aria-label="User Settings"
            style={{
              padding: 20,
              borderRadius: 10,
              border: "1px solid var(--border)",
              background: "var(--bg-panel, rgba(255, 255, 255, 0.03))",
            }}
          >
            <h2 style={{ margin: "0 0 14px", fontSize: 16 }}>User Profile &amp; Security</h2>
            <form onSubmit={handleSaveUser} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13 }}>
                <span>Email</span>
                <input
                  type="email"
                  className="text-input"
                  value={user.email}
                  disabled
                  style={{ opacity: 0.75 }}
                />
              </label>

              <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13 }}>
                <span>Display Name</span>
                <input
                  type="text"
                  className="text-input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={80}
                  required
                />
              </label>

              <div
                style={{
                  borderTop: "1px solid var(--border)",
                  paddingTop: 14,
                  marginTop: 4,
                  display: "flex",
                  flexDirection: "column",
                  gap: 12,
                }}
              >
                <div style={{ fontSize: 13, fontWeight: 600 }}>Change Password (optional)</div>
                <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13 }}>
                  <span>Current Password</span>
                  <input
                    type="password"
                    className="text-input"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    autoComplete="current-password"
                  />
                </label>
                <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13 }}>
                  <span>New Password</span>
                  <input
                    type="password"
                    className="text-input"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    autoComplete="new-password"
                  />
                </label>
              </div>

              {userError && (
                <div style={{ fontSize: 13, color: "var(--danger, #e57373)" }}>{userError}</div>
              )}
              {userStatus && (
                <div style={{ fontSize: 13, color: "var(--accent, #d4a373)" }}>{userStatus}</div>
              )}

              <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 4 }}>
                <button type="submit" className="btn btn-primary" disabled={userSaving}>
                  {userSaving ? "Saving..." : "Save User Settings"}
                </button>
              </div>
            </form>
          </section>
        )}

        {activeTab === "ai" && (
          <section
            role="tabpanel"
            aria-label="AI Settings"
            style={{
              padding: 20,
              borderRadius: 10,
              border: "1px solid var(--border)",
              background: "var(--bg-panel, rgba(255, 255, 255, 0.03))",
            }}
          >
            <h2 style={{ margin: "0 0 8px", fontSize: 16 }}>AI Key &amp; Model Configuration</h2>
            <p style={{ margin: "0 0 16px", fontSize: 13, color: "var(--text-muted)", lineHeight: 1.5 }}>
              Add your personal Gemini API key from Google AI Studio to use your own quota and
              preferred model. Your key is encrypted before being stored.
            </p>

            {aiLoading ? (
              <div style={{ fontSize: 13, color: "var(--text-muted)" }}>Loading AI settings...</div>
            ) : (
              <form onSubmit={handleSaveAi} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                {aiSettings && (
                  <div
                    style={{
                      fontSize: 13,
                      padding: "10px 12px",
                      borderRadius: 8,
                      border: "1px solid var(--border)",
                      background: "var(--bg-editor, rgba(0, 0, 0, 0.12))",
                      display: "flex",
                      flexDirection: "column",
                      gap: 4,
                    }}
                  >
                    <div>
                      <strong>Active key:</strong>{" "}
                      {aiSettings.hasCustomKey
                        ? `Personal key (${aiSettings.maskedKey})`
                        : aiSettings.hasServerDefaultKey
                          ? "App default key"
                          : "None configured"}
                    </div>
                    <div>
                      <strong>Active model:</strong> {aiSettings.model || `${aiSettings.defaultModel} (default)`}
                    </div>
                  </div>
                )}

                <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13 }}>
                  <span>
                    Personal Gemini API Key{" "}
                    {aiSettings?.hasCustomKey ? "(leave blank to keep current)" : ""}
                  </span>
                  <input
                    type="password"
                    className="text-input"
                    value={apiKeyInput}
                    onChange={(e) => setApiKeyInput(e.target.value)}
                    placeholder={aiSettings?.hasCustomKey ? "••••••••••••••••" : "AIza..."}
                    autoComplete="off"
                  />
                </label>

                <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13 }}>
                  <span>Gemini Model Preset</span>
                  <select
                    className="select-input"
                    value={isPresetModel ? modelInput : "__custom__"}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val !== "__custom__") setModelInput(val);
                    }}
                  >
                    {PRESET_MODELS.map((m) => (
                      <option key={m.value || "default"} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                    {!isPresetModel && <option value="__custom__">Custom ({modelInput})</option>}
                  </select>
                </label>

                <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13 }}>
                  <span>Or enter custom model ID</span>
                  <input
                    type="text"
                    className="text-input"
                    value={modelInput}
                    onChange={(e) => setModelInput(e.target.value)}
                    placeholder={aiSettings?.defaultModel || "gemini-3.5-flash-lite"}
                  />
                </label>

                {aiError && (
                  <div style={{ fontSize: 13, color: "var(--danger, #e57373)" }}>{aiError}</div>
                )}
                {aiStatus && (
                  <div style={{ fontSize: 13, color: "var(--accent, #d4a373)" }}>{aiStatus}</div>
                )}

                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, marginTop: 4 }}>
                  {aiSettings?.hasCustomKey ? (
                    <button
                      type="button"
                      className="btn btn-danger"
                      disabled={aiSaving}
                      onClick={() => void handleClearAiKey()}
                    >
                      Remove Personal Key
                    </button>
                  ) : (
                    <span />
                  )}
                  <button type="submit" className="btn btn-primary" disabled={aiSaving}>
                    {aiSaving ? "Saving..." : "Save AI Settings"}
                  </button>
                </div>
              </form>
            )}
          </section>
        )}
          </div>
        </div>
      </main>
    </div>
  );
}
