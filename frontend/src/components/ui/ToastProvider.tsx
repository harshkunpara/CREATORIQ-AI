"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AlertTriangle, CheckCircle2, Info, ShieldAlert, X } from "lucide-react";

export type ToastTone = "success" | "info" | "warning" | "error";

interface ToastItem {
  id: string;
  tone: ToastTone;
  title: string;
  description?: string;
}

interface ToastContextValue {
  notify: (toast: Omit<ToastItem, "id">) => void;
}

const ToastContext = createContext<ToastContextValue>({
  notify: () => {},
});

export function useToast(): ToastContextValue {
  return useContext(ToastContext);
}

const TONE_MAP: Record<ToastTone, { border: string; iconBg: string; iconColor: string; Icon: typeof CheckCircle2 }> = {
  success: {
    border: "border-emerald-200",
    iconBg: "bg-emerald-50",
    iconColor: "text-emerald-600",
    Icon: CheckCircle2,
  },
  info: {
    border: "border-indigo-200",
    iconBg: "bg-indigo-50",
    iconColor: "text-indigo-600",
    Icon: Info,
  },
  warning: {
    border: "border-amber-200",
    iconBg: "bg-amber-50",
    iconColor: "text-amber-600",
    Icon: AlertTriangle,
  },
  error: {
    border: "border-rose-200",
    iconBg: "bg-rose-50",
    iconColor: "text-rose-600",
    Icon: ShieldAlert,
  },
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [paused, setPaused] = useState(false);
  const stackRef = useRef<HTMLDivElement | null>(null);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const dismiss = useCallback((id: string) => {
    const t = timersRef.current.get(id);
    if (t) {
      clearTimeout(t);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const notify = useCallback(
    ({ tone, title, description }: Omit<ToastItem, "id">) => {
      // Modern Web Guidance: do not pop background toasts over an open modal dialog.
      if (typeof document !== "undefined" && document.querySelector("dialog[open]")) {
        return;
      }
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, tone, title, description }]);
    },
    [],
  );

  // Auto-dismiss timer that respects pointer hover or keyboard focus inside the toast region
  useEffect(() => {
    if (paused) {
      for (const timer of timersRef.current.values()) clearTimeout(timer);
      timersRef.current.clear();
      return;
    }
    for (const item of toasts) {
      if (!timersRef.current.has(item.id)) {
        const duration = item.tone === "error" ? 6500 : 4200;
        const timer = setTimeout(() => dismiss(item.id), duration);
        timersRef.current.set(item.id, timer);
      }
    }
  }, [toasts, paused, dismiss]);

  useEffect(() => {
    const el = stackRef.current;
    if (!el || typeof el.showPopover !== "function") return;
    try {
      const isOpen = el.matches(":popover-open");
      if (toasts.length > 0 && !isOpen) {
        el.showPopover();
      } else if (toasts.length === 0 && isOpen) {
        el.hidePopover();
      }
    } catch {
      // Graceful fallback when top-layer popover is unavailable
    }
  }, [toasts.length]);

  const value = useMemo(() => ({ notify }), [notify]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <p className="inclusively-hidden">Status notifications</p>
      <div
        ref={stackRef}
        role="region"
        aria-label="Notifications"
        aria-live="polite"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onFocus={() => setPaused(true)}
        onBlur={() => setPaused(false)}
        {...({ popover: "manual" } as Record<string, string>)}
        className={`toast-region z-50 ${toasts.length === 0 ? "hidden" : ""}`}
      >
        {toasts.map((toast) => {
          const style = TONE_MAP[toast.tone];
          const Icon = style.Icon;
          return (
            <div
              key={toast.id}
              role="status"
              className={`flex w-full min-w-[280px] max-w-sm items-start gap-3 rounded-xl border bg-white p-3.5 shadow-lg ${style.border}`}
            >
              <span
                className={`mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${style.iconBg} ${style.iconColor}`}
                aria-hidden="true"
              >
                <Icon className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-slate-900">{toast.title}</p>
                {toast.description && <p className="mt-0.5 text-xs text-slate-600 leading-snug">{toast.description}</p>}
              </div>
              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                aria-label="Dismiss notification"
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
