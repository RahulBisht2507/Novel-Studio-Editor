"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, LogOut, Settings, User } from "lucide-react";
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
        <User size={14} />
        <span>{user.name}</span>
        <ChevronDown size={13} />
      </button>

      {menuOpen && (
        <div role="menu" className="dropdown-menu">
          <div
            style={{
              padding: "6px 9px",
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
            className="dropdown-item"
            onClick={() => setMenuOpen(false)}
          >
            <Settings size={14} />
            <span>Settings</span>
          </Link>

          <div style={{ borderTop: "1px solid var(--border)", marginTop: 2, paddingTop: 4 }}>
            <button
              type="button"
              role="menuitem"
              className="dropdown-item danger"
              onClick={() => {
                setMenuOpen(false);
                onLogout();
              }}
            >
              <LogOut size={14} />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
