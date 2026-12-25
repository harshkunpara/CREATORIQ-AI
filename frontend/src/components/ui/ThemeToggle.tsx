"use client";

import { Sun } from "lucide-react";

/**
 * CREATORIQ AI enforces a crisp Light Enterprise SaaS theme.
 * Export retained cleanly so no consumer references break while eliminating dark-mode switching.
 */
export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  return (
    <span
      aria-label="Enterprise Light Theme active"
      className={`inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 font-medium shadow-2xs ${
        compact ? "px-2.5 py-1.5 text-xs" : "px-3 py-2 text-xs"
      }`}
    >
      <Sun className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
      <span>Light Workspace</span>
    </span>
  );
}
