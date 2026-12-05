"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { AuthPayload } from "@/lib/auth";

interface UserMenuProps {
  user: AuthPayload;
  onUserUpdated?: (user: AuthPayload) => void;
  onLogout: () => void;
}

export default function UserMenu({ user, onLogout }: UserMenuProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;

    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setMenuOpen(false);
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  return (
    <div ref={containerRef} style={{ position: "relative" }}>
      <button
        type="button"
        className={`btn ${menuOpen ? "active" : ""}`}
        onClick={() => setMenuOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        title={`Account (${user.email})`}
      >
        👤 {user.name} ▾
      </button>

      {menuOpen && (
        <div
          role="menu"
          style={{
            position: "absolute",
            right: 0,
            top: "calc(100% + 6px)",
            minWidth: 210,
            padding: 6,
            borderRadius: 8,
            border: "1px solid var(--border)",
            background: "var(--bg-panel, #1b1d24)",
            boxShadow: "0 10px 28px rgba(0, 0, 0, 0.35)",
            zIndex: 60,
            display: "flex",
            flexDirection: "column",
            gap: 4,
          }}
        >
          <div
            style={{
              padding: "6px 8px",
              borderBottom: "1px solid var(--border)",
              marginBottom: 2,
            }}
          >
            <div style={{ fontSize: 12, fontWeight: 600 }}>{user.name}</div>
            <div style={{ fontSize: 11, color: "var(--text-muted)", wordBreak: "break-all" }}>
              {user.email}
            </div>
          </div>

          <Link
            href="/settings"
            role="menuitem"
            className="btn"
            style={{
              width: "100%",
              justifyContent: "flex-start",
              textAlign: "left",
              textDecoration: "none",
            }}
            onClick={() => setMenuOpen(false)}
          >
            ⚙ Settings
          </Link>

          <div style={{ borderTop: "1px solid var(--border)", marginTop: 2, paddingTop: 4 }}>
            <button
              type="button"
              role="menuitem"
              className="btn btn-danger"
              style={{ width: "100%", justifyContent: "flex-start", textAlign: "left" }}
              onClick={() => {
                setMenuOpen(false);
                onLogout();
              }}
            >
              Sign Out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
