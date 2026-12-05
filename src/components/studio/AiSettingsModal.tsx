"use client";

import { useEffect, useState } from "react";
import { API_ENDPOINTS } from "@/lib/endpoints";
import { apiFetch } from "@/lib/api-client";

interface UserAiSettingsView {
  hasCustomKey: boolean;
  maskedKey: string | null;
  model: string | null;
  defaultModel: string;
  hasServerDefaultKey: boolean;
}

interface AiSettingsModalProps {
  onClose: () => void;
}

const PRESET_MODELS = [
  { value: "", label: "Use server default" },
  { value: "gemini-3.5-flash-lite", label: "gemini-3.5-flash-lite (Fast / Free tier)" },
  { value: "gemini-2.5-flash", label: "gemini-2.5-flash (Balanced)" },
  { value: "gemini-2.5-pro", label: "gemini-2.5-pro (Strongest reasoning & prose)" },
];

export default function AiSettingsModal({ onClose }: AiSettingsModalProps) {
  const [settings, setSettings] = useState<UserAiSettingsView | null>(null);
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [modelInput, setModelInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");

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
        setSettings(data.settings);
        setModelInput(data.settings.model ?? "");
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load AI settings");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setStatusMessage("");
    setSaving(true);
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
      setSettings(data.settings);
      setApiKeyInput("");
      setModelInput(data.settings.model ?? "");
      setStatusMessage("Saved! Your AI settings will be used on your next message.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save AI settings");
    } finally {
      setSaving(false);
    }
  }

  async function handleClearKey() {
    setError("");
    setStatusMessage("");
    setSaving(true);
    try {
      const data = await apiFetch<{ settings: UserAiSettingsView }>(
        API_ENDPOINTS.ai.settings,
        {
          method: "PUT",
          json: { clearKey: true },
        }
      );
      setSettings(data.settings);
      setApiKeyInput("");
      setStatusMessage("Personal API key removed.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to clear API key");
    } finally {
      setSaving(false);
    }
  }

  const isPresetModel = PRESET_MODELS.some((m) => m.value === modelInput);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        style={{ maxWidth: 480 }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="AI Key & Model Settings"
      >
        <div className="section-header" style={{ marginBottom: 12 }}>
          <h3 style={{ margin: 0 }}>AI Key &amp; Model Settings</h3>
          <button type="button" className="btn" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        {loading ? (
          <div style={{ fontSize: 13, color: "var(--text-muted)", padding: "12px 0" }}>
            Loading settings...
          </div>
        ) : (
          <form onSubmit={handleSave} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ fontSize: 12, color: "var(--text-muted)", lineHeight: 1.5 }}>
              Add your own Gemini API key from Google AI Studio to use your personal quota and
              preferred model. Your key is encrypted before being stored.
            </div>

            {settings && (
              <div
                style={{
                  fontSize: 12,
                  padding: "8px 10px",
                  borderRadius: 6,
                  border: "1px solid var(--border)",
                  background: "var(--bg-editor, rgba(0, 0, 0, 0.12))",
                }}
              >
                <div>
                  <strong>Current key:</strong>{" "}
                  {settings.hasCustomKey
                    ? `Personal key (${settings.maskedKey})`
                    : settings.hasServerDefaultKey
                      ? "App default key"
                      : "None configured"}
                </div>
                <div style={{ marginTop: 4 }}>
                  <strong>Default model:</strong> {settings.defaultModel}
                </div>
              </div>
            )}

            <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12 }}>
              <span>Personal Gemini API Key {settings?.hasCustomKey ? "(leave blank to keep current)" : ""}</span>
              <input
                type="password"
                className="text-input"
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                placeholder={settings?.hasCustomKey ? "••••••••••••••••" : "AIza..."}
                autoComplete="off"
              />
            </label>

            <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12 }}>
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

            <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12 }}>
              <span>Or enter custom model ID</span>
              <input
                type="text"
                className="text-input"
                value={modelInput}
                onChange={(e) => setModelInput(e.target.value)}
                placeholder={settings?.defaultModel || "gemini-3.5-flash-lite"}
              />
            </label>

            {error && (
              <div style={{ fontSize: 12, color: "var(--danger, #e57373)" }}>{error}</div>
            )}
            {statusMessage && (
              <div style={{ fontSize: 12, color: "var(--accent, #d4a373)" }}>{statusMessage}</div>
            )}

            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, marginTop: 4 }}>
              {settings?.hasCustomKey ? (
                <button
                  type="button"
                  className="btn btn-danger"
                  disabled={saving}
                  onClick={() => void handleClearKey()}
                >
                  Remove Key
                </button>
              ) : (
                <span />
              )}
              <div style={{ display: "flex", gap: 8 }}>
                <button type="button" className="btn" onClick={onClose} disabled={saving}>
                  Close
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? "Saving..." : "Save Settings"}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
