"use client";

import { useState } from "react";
import type { AuthPayload } from "@/lib/auth";
import { API_ENDPOINTS } from "@/lib/endpoints";
import { apiFetch } from "@/lib/api-client";

interface UserSettingsModalProps {
  user: AuthPayload;
  onUserUpdated: (user: AuthPayload) => void;
  onClose: () => void;
}

export default function UserSettingsModal({
  user,
  onUserUpdated,
  onClose,
}: UserSettingsModalProps) {
  const [name, setName] = useState(user.name);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setStatusMessage("");

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("Display name is required.");
      return;
    }

    setSaving(true);
    try {
      const payload: {
        name: string;
        currentPassword?: string;
        newPassword?: string;
      } = { name: trimmedName };

      if (newPassword) {
        payload.currentPassword = currentPassword;
        payload.newPassword = newPassword;
      }

      const data = await apiFetch<{ user: AuthPayload }>(API_ENDPOINTS.auth.me, {
        method: "PATCH",
        json: payload,
      });

      onUserUpdated(data.user);
      setCurrentPassword("");
      setNewPassword("");
      setStatusMessage("Profile settings saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update settings");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        style={{ maxWidth: 440 }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="User Settings"
      >
        <div className="section-header" style={{ marginBottom: 12 }}>
          <h3 style={{ margin: 0 }}>User Settings</h3>
          <button type="button" className="btn" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        <form onSubmit={handleSave} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12 }}>
            <span>Email</span>
            <input
              type="email"
              className="text-input"
              value={user.email}
              disabled
              style={{ opacity: 0.75 }}
            />
          </label>

          <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12 }}>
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
              paddingTop: 10,
              display: "flex",
              flexDirection: "column",
              gap: 10,
            }}
          >
            <div style={{ fontSize: 12, fontWeight: 600 }}>Change Password (optional)</div>
            <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12 }}>
              <span>Current Password</span>
              <input
                type="password"
                className="text-input"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                autoComplete="current-password"
              />
            </label>
            <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12 }}>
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

          {error && (
            <div style={{ fontSize: 12, color: "var(--danger, #e57373)" }}>{error}</div>
          )}
          {statusMessage && (
            <div style={{ fontSize: 12, color: "var(--accent, #d4a373)" }}>{statusMessage}</div>
          )}

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 4 }}>
            <button type="button" className="btn" onClick={onClose} disabled={saving}>
              Close
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
