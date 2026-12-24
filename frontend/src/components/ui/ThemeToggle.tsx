"use client";

import { useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";

type ThemePref = "light dark" | "light" | "dark";

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const [pref, setPref] = useState<ThemePref>("light dark");

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const saved = localStorage.getItem("color-scheme");
      if (saved === "light" || saved === "dark") {
        timer = setTimeout(() => setPref(saved), 0);
      }
    } catch {
      // Ignore storage failures
    }
    const onStorage = (e: StorageEvent) => {
      if (e.key === "color-scheme") {
        const next = e.newValue === "light" || e.newValue === "dark" ? e.newValue : "light dark";
        setPref(next);
        const meta = document.querySelector('meta[name="color-scheme"]');
        if (meta) meta.setAttribute("content", next);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const applyTheme = (next: ThemePref) => {
    setPref(next);
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) meta.setAttribute("content", next);
    try {
      if (next === "light dark") localStorage.removeItem("color-scheme");
      else localStorage.setItem("color-scheme", next);
    } catch {
      // Ignore storage failures
    }
  };

  if (compact) {
    const cycleNext = () => {
      const isDarkNow =
        pref === "dark" || (pref === "light dark" && typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches);
      const target: ThemePref = isDarkNow ? "light" : "dark";
      const systemDark = typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches;
      const matchesSystem = (target === "dark" && systemDark) || (target === "light" && !systemDark);
      applyTheme(matchesSystem ? "light dark" : target);
    };
    return (
      <button
        type="button"
        onClick={cycleNext}
        aria-label="Toggle light or dark color scheme"
        className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium hover:border-blue-500/60 transition-colors cursor-pointer"
      >
        {pref === "light" ? <Sun className="h-4 w-4 text-amber-500" aria-hidden="true" /> : <Moon className="h-4 w-4 text-blue-400" aria-hidden="true" />}
        <span>{pref === "light dark" ? "Auto Theme" : pref === "dark" ? "Dark" : "Light"}</span>
      </button>
    );
  }

  const options: Array<{ value: ThemePref; label: string; icon: typeof Sun }> = [
    { value: "light dark", label: "System", icon: Monitor },
    { value: "light", label: "Light", icon: Sun },
    { value: "dark", label: "Dark", icon: Moon },
  ];

  return (
    <div role="radiogroup" aria-label="Color theme preference" className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1">
      {options.map((opt) => {
        const Icon = opt.icon;
        const active = pref === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => applyTheme(opt.value)}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              active ? "bg-blue-600 text-white shadow-sm" : "text-muted hover:text-[var(--text-primary)]"
            }`}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
