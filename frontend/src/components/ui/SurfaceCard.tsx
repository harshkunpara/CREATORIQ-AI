"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";
import { AlertCircle, RefreshCw } from "lucide-react";

export type BadgeTone = "indigo" | "violet" | "emerald" | "amber" | "rose" | "slate";

const BADGE_STYLES: Record<BadgeTone, string> = {
  indigo: "bg-indigo-50 text-indigo-700 border-indigo-200",
  violet: "bg-violet-50 text-violet-700 border-violet-200",
  emerald: "bg-emerald-50 text-emerald-700 border-emerald-200",
  amber: "bg-amber-50 text-amber-800 border-amber-200",
  rose: "bg-rose-50 text-rose-700 border-rose-200",
  slate: "bg-slate-100 text-slate-700 border-slate-200",
};

export function Badge({
  tone = "slate",
  children,
  className = "",
}: {
  tone?: BadgeTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${BADGE_STYLES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function SurfaceCard({
  children,
  className = "",
  interactive = false,
  padding = "p-5",
}: {
  children: ReactNode;
  className?: string;
  interactive?: boolean;
  padding?: string;
}) {
  return (
    <div className={`${interactive ? "surface-card-interactive" : "surface-card"} ${padding} ${className}`}>
      {children}
    </div>
  );
}

export function SectionHeader({
  title,
  description,
  eyebrow,
  badge,
  action,
}: {
  title: string;
  description?: string;
  eyebrow?: string;
  badge?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="section-heading flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="space-y-1">
        {eyebrow && (
          <p className="section-eyebrow text-[11px] font-semibold uppercase tracking-wider text-indigo-600">{eyebrow}</p>
        )}
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="section-title text-lg font-semibold tracking-tight text-slate-900">{title}</h2>
          {badge}
        </div>
        {description && <p className="section-description text-sm text-slate-600 max-w-2xl leading-relaxed">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function KpiCard({
  label,
  value,
  sublabel,
  icon,
  tone = "indigo",
  className = "",
}: {
  label: string;
  value: ReactNode;
  sublabel?: string;
  icon?: ReactNode;
  tone?: BadgeTone;
  className?: string;
}) {
  const iconTone: Record<BadgeTone, string> = {
    indigo: "bg-indigo-50 text-indigo-600 border-indigo-100",
    violet: "bg-violet-50 text-violet-600 border-violet-100",
    emerald: "bg-emerald-50 text-emerald-600 border-emerald-100",
    amber: "bg-amber-50 text-amber-700 border-amber-100",
    rose: "bg-rose-50 text-rose-600 border-rose-100",
    slate: "bg-slate-100 text-slate-600 border-slate-200",
  };

  return (
    <div className={`kpi-card surface-card p-5 ${className}`}>
      <div className="flex items-start justify-between gap-3">
        <span className="text-xs font-medium text-slate-500">{label}</span>
        {icon && (
          <span
            className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${iconTone[tone]}`}
            aria-hidden="true"
          >
            {icon}
          </span>
        )}
      </div>
      <div className="mt-2.5 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">{value}</div>
      {sublabel && <p className="mt-1 text-xs text-slate-500 leading-snug">{sublabel}</p>}
    </div>
  );
}

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
type ButtonSize = "sm" | "md" | "lg";

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary:
    "bg-indigo-600 text-white border border-indigo-600 hover:bg-indigo-700 hover:border-indigo-700 shadow-xs",
  secondary:
    "bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 hover:border-slate-300 shadow-2xs",
  ghost: "bg-transparent text-slate-600 border border-transparent hover:bg-slate-100 hover:text-slate-900",
  danger:
    "bg-white text-rose-700 border border-rose-200 hover:bg-rose-50 hover:border-rose-300 shadow-2xs",
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: "min-h-10 px-3 py-2 text-sm rounded-md gap-2",
  md: "min-h-10 px-4 py-2 text-sm rounded-md gap-2",
  lg: "min-h-10 px-5 py-2 text-base rounded-md gap-2",
};

export function Button({
  variant = "secondary",
  size = "md",
  className = "",
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
}) {
  return (
    <button
      {...rest}
      className={`inline-flex items-center justify-center font-medium transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.99] ${BUTTON_VARIANTS[variant]} ${BUTTON_SIZES[size]} ${className}`}
    >
      {children}
    </button>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className = "",
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`surface-card p-10 text-center flex flex-col items-center justify-center gap-3 ${className}`}
    >
      <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-indigo-600">
        {icon}
      </div>
      <div className="space-y-1 max-w-md">
        <h3 className="text-base font-semibold text-slate-900">{title}</h3>
        <p className="text-sm text-slate-500 leading-relaxed">{description}</p>
      </div>
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}

export function ErrorAlert({
  title = "Unable to complete request",
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50/90 px-4 py-3 text-sm text-rose-800"
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
        <div>
          <p className="font-semibold text-rose-900">{title}</p>
          <p className="text-xs text-rose-700 mt-0.5">{message}</p>
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Retry
        </button>
      )}
    </div>
  );
}

export function SkeletonCard({ rows = 3 }: { rows?: number }) {
  return (
    <div className="surface-card p-5 space-y-3 animate-pulse" aria-hidden="true">
      <div className="h-3 w-28 rounded bg-slate-200" />
      <div className="h-7 w-36 rounded bg-slate-200" />
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-3 w-full rounded bg-slate-100" />
      ))}
    </div>
  );
}

export function SkeletonTable({ rows = 6 }: { rows?: number }) {
  return (
    <div className="surface-card p-5 space-y-3 animate-pulse" aria-hidden="true">
      <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-3">
        <div className="h-4 w-40 rounded bg-slate-200" />
        <div className="h-4 w-24 rounded bg-slate-100" />
      </div>
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="grid grid-cols-5 gap-3 py-2">
          <div className="h-3.5 rounded bg-slate-200" />
          <div className="h-3.5 rounded bg-slate-100" />
          <div className="h-3.5 rounded bg-slate-100" />
          <div className="h-3.5 rounded bg-slate-100" />
          <div className="h-3.5 rounded bg-slate-200" />
        </div>
      ))}
    </div>
  );
}
