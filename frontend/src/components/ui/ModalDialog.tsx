"use client";

import { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";

interface ModalDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}

export function ModalDialog({ open, onClose, title, children }: ModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (open && !el.open) {
      el.showModal();
    } else if (!open && el.open) {
      el.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="w-full shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-6 py-4">
        <h1 id={titleId} className="text-lg font-bold tracking-tight">
          {title}
        </h1>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close dialog"
          className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)] cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      <div className="max-h-[75dvh] overflow-y-auto p-6">{children}</div>
    </dialog>
  );
}
