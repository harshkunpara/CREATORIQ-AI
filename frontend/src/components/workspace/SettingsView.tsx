"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, KeyRound, Palette, Sliders, Trash2 } from "lucide-react";
import { Badge, Button, ErrorAlert, SectionHeader, SurfaceCard } from "@/components/ui/SurfaceCard";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { useToast } from "@/components/ui/ToastProvider";
import { api } from "@/lib/api";
import type { AppSettings } from "@/lib/types";

export function SettingsView() {
  const { notify } = useToast();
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
      const msg = "Preferences updated cleanly (session API key stays browser-only via X-Gemini-Api-Key header).";
      setSavedBanner(msg);
      notify({ tone: "success", title: "Settings Saved", description: msg });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to save settings.";
      setErrorBanner(msg);
      notify({ tone: "error", title: "Settings Error", description: msg });
    }
  };

  const handleClearSessionKey = async () => {
    try {
      sessionStorage.removeItem("creatoriq_gemini_key");
      setHasSessionKey(false);
      const refreshed = await api.getSettings();
      setSettings(refreshed);
      const msg = "Browser session Gemini key cleared.";
      setSavedBanner(msg);
      setErrorBanner(null);
      notify({ tone: "info", title: "Session Key Cleared", description: msg });
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : "Failed to clear session key.");
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <SectionHeader
        eyebrow="Workspace Preferences"
        title="Platform Settings"
        description="Configure per-request Gemini NLU session authentication and default MILP budget optimization guardrails."
      />

      {/* Enterprise Light Mode Status */}
      <SurfaceCard className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-semibold text-base text-slate-900">
            <Palette className="h-4.5 w-4.5 text-indigo-600" aria-hidden="true" />
            <h2>Workspace Appearance</h2>
          </div>
          <ThemeToggle />
        </div>
        <p className="text-xs text-slate-600 leading-relaxed">
          CREATORIQ AI uses a unified Light Enterprise SaaS visual system (#F8F9FC canvas, #FFFFFF surfaces, hairline
          contrast borders) designed for financial allocation readability and analytical clarity.
        </p>
      </SurfaceCard>

      {/* LLM & Optimizer Defaults */}
      <form onSubmit={handleSave} className="surface-card p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-semibold text-base text-slate-900">
            <KeyRound className="h-4.5 w-4.5 text-violet-600" aria-hidden="true" />
            <h2>Gemini API &amp; NLU Runtime</h2>
          </div>
          {settings && (
            <Badge tone={settings.llm_configured ? "emerald" : "slate"}>
              <span className="font-mono">{settings.llm_mode}</span>
            </Badge>
          )}
        </div>

        <p className="text-xs text-slate-600 leading-relaxed">
          When no Gemini API key is configured, CREATORIQ AI runs transparently in deterministic NLP fallback mode
          without inventing numbers. Session keys stay strictly in browser{" "}
          <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-slate-800">sessionStorage</code> and are sent
          per request via <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-slate-800">X-Gemini-Api-Key</code>{" "}
          (never persisted or shared server-side).
        </p>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="gemini-key-input" className="block text-xs font-medium text-slate-700 mb-1.5">
              Optional Per-Session Gemini API Key
            </label>
            <input
              id="gemini-key-input"
              type="password"
              autoComplete="off"
              value={geminiKey}
              onChange={(e) => setGeminiKey(e.target.value)}
              placeholder={hasSessionKey ? "Session key active (paste to replace)" : "Paste AIza... (browser sessionStorage only)"}
              className="saas-input w-full min-h-10 px-3 text-sm"
            />
            {hasSessionKey && (
              <button
                type="button"
                onClick={handleClearSessionKey}
                className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-rose-600 hover:underline cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Clear browser session key</span>
              </button>
            )}
          </div>
          <div>
            <label htmlFor="gemini-model-select" className="block text-xs font-medium text-slate-700 mb-1.5">
              Gemini Model
            </label>
            <select
              id="gemini-model-select"
              value={geminiModel}
              onChange={(e) => setGeminiModel(e.target.value)}
              className="saas-input w-full min-h-10 px-3 text-sm"
            >
              <option value="gemini-helium">gemini-helium (Recommended Fast Default)</option>
              <option value="gemini-4-neon">gemini-4-neon</option>
              <option value="gemini-4-carbon">gemini-4-carbon</option>
            </select>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-100 space-y-4">
          <div className="flex items-center gap-2 font-semibold text-base text-slate-900">
            <Sliders className="h-4.5 w-4.5 text-emerald-600" aria-hidden="true" />
            <h2>Default Optimization Guardrails</h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="default-cap-input" className="block text-xs font-medium text-slate-700 mb-1.5">
                Default Max Creator Budget Share (%)
              </label>
              <input
                id="default-cap-input"
                type="number"
                min={15}
                max={100}
                value={maxShare}
                onChange={(e) => setMaxShare(Number(e.target.value))}
                className="saas-input w-full min-h-10 px-3 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="default-risk-select" className="block text-xs font-medium text-slate-700 mb-1.5">
                Default Auditor Risk Policy
              </label>
              <select
                id="default-risk-select"
                value={riskTol}
                onChange={(e) => setRiskTol(e.target.value as "strict" | "moderate" | "permissive")}
                className="saas-input w-full min-h-10 px-3 text-sm"
              >
                <option value="strict">Strict</option>
                <option value="moderate">Moderate</option>
                <option value="permissive">Permissive</option>
              </select>
            </div>
          </div>
        </div>

        {errorBanner && <ErrorAlert title="Settings Update Failed" message={errorBanner} />}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <Button type="submit" variant="primary" size="md">
            Save Preferences
          </Button>
          {savedBanner && (
            <span role="status" className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
              <span>{savedBanner}</span>
            </span>
          )}
        </div>
      </form>
    </div>
  );
}
