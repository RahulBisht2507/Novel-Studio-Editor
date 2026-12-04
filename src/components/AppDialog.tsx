"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type AppDialogState =
  | {
      kind: "prompt";
      title: string;
      message?: string;
      placeholder?: string;
      defaultValue: string;
      confirmLabel: string;
      cancelLabel: string;
      resolve: (value: string | null) => void;
    }
  | {
      kind: "confirm";
      title: string;
      message?: string;
      confirmLabel: string;
      cancelLabel: string;
      danger?: boolean;
      resolve: (confirmed: boolean) => void;
    };

export interface PromptDialogOptions {
  title: string;
  message?: string;
  placeholder?: string;
  defaultValue?: string;
  confirmLabel?: string;
  cancelLabel?: string;
}

export interface ConfirmDialogOptions {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

export function useAppDialog() {
  const [dialog, setDialog] = useState<AppDialogState | null>(null);
  const dialogRef = useRef<AppDialogState | null>(null);
  dialogRef.current = dialog;

  useEffect(() => {
    return () => {
      if (dialogRef.current) {
        if (dialogRef.current.kind === "prompt") {
          dialogRef.current.resolve(null);
        } else {
          dialogRef.current.resolve(false);
        }
      }
    };
  }, []);

  const promptDialog = useCallback((options: PromptDialogOptions): Promise<string | null> => {
    return new Promise((resolve) => {
      setDialog({
        kind: "prompt",
        title: options.title,
        message: options.message,
        placeholder: options.placeholder,
        defaultValue: options.defaultValue ?? "",
        confirmLabel: options.confirmLabel ?? "Save",
        cancelLabel: options.cancelLabel ?? "Cancel",
        resolve: (value) => {
          setDialog(null);
          resolve(value);
        },
      });
    });
  }, []);

  const confirmDialog = useCallback((options: ConfirmDialogOptions): Promise<boolean> => {
    return new Promise((resolve) => {
      setDialog({
        kind: "confirm",
        title: options.title,
        message: options.message,
        confirmLabel: options.confirmLabel ?? "Confirm",
        cancelLabel: options.cancelLabel ?? "Cancel",
        danger: options.danger,
        resolve: (confirmed) => {
          setDialog(null);
          resolve(confirmed);
        },
      });
    });
  }, []);

  return { dialog, promptDialog, confirmDialog };
}

export default function AppDialog({ dialog }: { dialog: AppDialogState | null }) {
  const [value, setValue] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (dialog?.kind === "prompt") {
      setValue(dialog.defaultValue);
      requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      });
    }
  }, [dialog]);

  useEffect(() => {
    if (!dialog) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        if (dialog?.kind === "prompt") {
          dialog.resolve(null);
        } else {
          dialog?.resolve(false);
        }
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dialog]);

  if (!dialog) return null;

  function handleCancel() {
    if (!dialog) return;
    if (dialog.kind === "prompt") {
      dialog.resolve(null);
    } else {
      dialog.resolve(false);
    }
  }

  function handleConfirm(e?: React.FormEvent) {
    e?.preventDefault();
    if (!dialog) return;
    if (dialog.kind === "prompt") {
      dialog.resolve(value);
    } else {
      dialog.resolve(true);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="app-dialog-title"
      onClick={handleCancel}
    >
      <div
        className="modal-card"
        style={{ maxWidth: 420 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="section-header" style={{ marginBottom: 10 }}>
          <h3 id="app-dialog-title" style={{ margin: 0, fontSize: 16 }}>
            {dialog.title}
          </h3>
          <button
            type="button"
            className="btn"
            aria-label="Close dialog"
            onClick={handleCancel}
          >
            ✕
          </button>
        </div>

        {dialog.message && (
          <p className="item-meta" style={{ marginTop: 0, marginBottom: 12, fontSize: 13 }}>
            {dialog.message}
          </p>
        )}

        <form onSubmit={handleConfirm} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {dialog.kind === "prompt" && (
            <input
              ref={inputRef}
              className="text-input"
              type="text"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={dialog.placeholder}
              style={{ width: "100%" }}
            />
          )}

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <button type="button" className="btn" onClick={handleCancel}>
              {dialog.cancelLabel}
            </button>
            <button
              type="submit"
              className={`btn ${dialog.kind === "confirm" && dialog.danger ? "btn-danger" : "btn-primary"}`}
            >
              {dialog.confirmLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
