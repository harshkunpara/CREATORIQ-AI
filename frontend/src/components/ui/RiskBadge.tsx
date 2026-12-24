import { AlertTriangle, CheckCircle2, HelpCircle, ShieldAlert } from "lucide-react";
import { riskLabelMeta } from "@/lib/formatters";
import type { RiskLabel } from "@/lib/types";

export function RiskBadge({ label }: { label: RiskLabel | string }) {
  const meta = riskLabelMeta(label);
  const toneClasses = {
    emerald: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-300 border-emerald-500/35",
    amber: "bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/35",
    rose: "bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/35",
    slate: "bg-slate-500/12 text-slate-600 dark:text-slate-300 border-slate-500/35",
  }[meta.tone];

  const Icon =
    meta.tone === "emerald"
      ? CheckCircle2
      : meta.tone === "amber"
        ? AlertTriangle
        : meta.tone === "rose"
          ? ShieldAlert
          : HelpCircle;

  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${toneClasses}`}>
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{meta.text}</span>
    </span>
  );
}
