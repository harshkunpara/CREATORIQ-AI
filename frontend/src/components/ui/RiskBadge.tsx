import { AlertTriangle, CheckCircle2, HelpCircle, ShieldAlert } from "lucide-react";
import { riskLabelMeta } from "@/lib/formatters";
import type { RiskLabel } from "@/lib/types";

export function RiskBadge({ label }: { label: RiskLabel | string }) {
  const meta = riskLabelMeta(label);
  const toneClasses = {
    emerald: "bg-emerald-50 text-emerald-700 border-emerald-200",
    amber: "bg-amber-50 text-amber-800 border-amber-200",
    rose: "bg-rose-50 text-rose-700 border-rose-200",
    slate: "bg-slate-100 text-slate-600 border-slate-200",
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
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${toneClasses}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{meta.text}</span>
    </span>
  );
}
