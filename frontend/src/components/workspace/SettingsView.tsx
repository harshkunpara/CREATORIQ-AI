"use client";

import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, KeyRound, Palette, Sliders, Trash2 } from "lucide-react";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { api } from "@/lib/api";
import type { AppSettings } from "@/lib/types";

export function SettingsView() {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [geminiKey, setGeminiKey] = useState("");
  const [geminiModel, setGeminiModel] = useState("gemini-helium");
  const [maxShare, setMaxShare] = useState(35);
  const [riskTol, setRiskTol] = useState<"strict" | "moderate" | "permissive">("moderate");
  const [savedBanner, setSavedBanner] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [hasSessionKey, setHasSessionKey] = useState(false);

  useEffect(() => {
    api
      .getSettings()
      .then((s) => {
        setSettings(s);
        setGeminiModel(s.gemini_model);
        setMaxShare(s.default_max_creator_share_pct);
        setRiskTol(s.default_risk_tolerance);
        setErrorBanner(null);
        try {
          setHasSessionKey(Boolean(sessionStorage.getItem("creatoriq_gemini_key")?.trim()));
        } catch {
          setHasSessionKey(false);
        }
      })
      .catch((err) => {
        setErrorBanner(err instanceof Error ? err.message : "Failed to load runtime settings.");
      });
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner(null);
    setSavedBanner(null);

    if (geminiKey.trim()) {
      try {
        sessionStorage.setItem("creatoriq_gemini_key", geminiKey.trim());
        setHasSessionKey(true);
      } catch {
        setErrorBanner("Unable to store session key in browser sessionStorage.");
        return;
      }
    }

    try {
      const updated = await api.updateSettings({
        gemini_model: geminiModel,
        default_max_creator_share_pct: maxShare,
        default_risk_tolerance: riskTol,
      });
      setSettings(updated);
      setGeminiKey("");
      setSavedBanner("Preferences updated cleanly (session API key stays browser-only via X-Gemini-Api-Key header).");
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : "Failed to save settings.");
    }
  };

  const handleClearSessionKey = async () => {
    try {
      sessionStorage.removeItem("creatoriq_gemini_key");
      setHasSessionKey(false);
      const refreshed = await api.getSettings();
      setSettings(refreshed);
      setSavedBanner("Browser session Gemini key cleared.");
      setErrorBanner(null);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : "Failed to clear session key.");
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Platform Settings</h1>
        <p className="text-sm text-muted mt-0.5">
          Configure appearance, per-request Gemini NLU session key, and default MILP optimization constraints.
        </p>
      </div>

      {/* Appearance */}
      <div className="surface-card p-6 space-y-4">
        <div className="flex items-center gap-2 font-bold text-base">
          <Palette className="h-5 w-5 text-blue-500" aria-hidden="true" />
          <h2>Color Theme Preference</h2>
        </div>
        <p className="text-xs text-muted">
          Follows your operating system preference by default, or pin Light / Dark mode across sessions.
        </p>
        <ThemeToggle />
      </div>

      {/* LLM & Optimizer Defaults */}
      <form onSubmit={handleSave} className="surface-card p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-bold text-base">
            <KeyRound className="h-5 w-5 text-violet-500" aria-hidden="true" />
            <h2>Gemini API &amp; NLU Runtime</h2>
          </div>
          {settings && (
            <span className="rounded-full bg-[var(--bg-elevated)] px-3 py-1 text-xs font-mono">
              {settings.llm_mode}
            </span>
          )}
        </div>

        <p className="text-xs text-muted">
          When no Gemini API key is configured, CREATORIQ AI runs transparently in deterministic NLP fallback mode
          without inventing numbers. Session keys stay strictly in browser <code>sessionStorage</code> and are sent per
          request via <code>X-Gemini-Api-Key</code> (never persisted or shared server-side).
        </p>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="gemini-key-input" className="block text-xs font-semibold mb-1">
              Optional Per-Session Gemini API Key
            </label>
            <input
              id="gemini-key-input"
              type="password"
              autoComplete="off"
              value={geminiKey}
              onChange={(e) => setGeminiKey(e.target.value)}
              placeholder={hasSessionKey ? "Session key active (paste to replace)" : "Paste AIza... (browser sessionStorage only)"}
              className="w-full min-h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-sm"
            />
            {hasSessionKey && (
              <button
                type="button"
                onClick={handleClearSessionKey}
                className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-rose-500 hover:underline cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Clear browser session key</span>
              </button>
            )}
          </div>
          <div>
            <label htmlFor="gemini-model-select" className="block text-xs font-semibold mb-1">
              Gemini Model
            </label>
            <select
              id="gemini-model-select"
              value={geminiModel}
              onChange={(e) => setGeminiModel(e.target.value)}
              className="w-full min-h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-sm"
            >
              <option value="gemini-helium">gemini-helium (Recommended Fast Default)</option>
              <option value="gemini-4-neon">gemini-4-neon</option>
              <option value="gemini-4-carbon">gemini-4-carbon</option>
            </select>
          </div>
        </div>

        <div className="pt-3 border-t border-[var(--border-subtle)] space-y-4">
          <div className="flex items-center gap-2 font-bold text-base">
            <Sliders className="h-5 w-5 text-emerald-500" aria-hidden="true" />
            <h2>Default Optimization Guardrails</h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="default-cap-input" className="block text-xs font-semibold mb-1">
                Default Max Creator Budget Share (%)
              </label>
              <input
                id="default-cap-input"
                type="number"
                min={15}
                max={100}
                value={maxShare}
                onChange={(e) => setMaxShare(Number(e.target.value))}
                className="w-full min-h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-sm font-mono"
              />
            </div>
            <div>
              <label htmlFor="default-risk-select" className="block text-xs font-semibold mb-1">
                Default Auditor Risk Policy
              </label>
              <select
                id="default-risk-select"
                value={riskTol}
                onChange={(e) => setRiskTol(e.target.value as "strict" | "moderate" | "permissive")}
                className="w-full min-h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-sm"
              >
                <option value="strict">Strict</option>
                <option value="moderate">Moderate</option>
                <option value="permissive">Permissive</option>
              </select>
            </div>
          </div>
        </div>

        {errorBanner && (
          <div role="alert" className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs font-semibold text-rose-500">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorBanner}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="submit"
            className="min-h-10 rounded-xl bg-blue-600 px-5 py-2 text-sm font-bold text-white hover:bg-blue-500 cursor-pointer"
          >
            Save Preferences
          </button>
          {savedBanner && (
            <span role="status" className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-500">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{savedBanner}</span>
            </span>
          )}
        </div>
      </form>
    </div>
  );
}
