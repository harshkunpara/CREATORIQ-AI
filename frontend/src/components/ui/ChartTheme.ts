import type { CSSProperties } from "react";

export const CHART_COLORS = {
  indigo: "#4F46E5",
  indigoSoft: "#818CF8",
  violet: "#7C3AED",
  emerald: "#059669",
  amber: "#D97706",
  rose: "#E11D48",
  slate: "#94A3B8",
  axis: "#64748B",
  grid: "#E2E8F0",
};

export const CHART_SERIES_PALETTE = [
  "#4F46E5",
  "#7C3AED",
  "#059669",
  "#0284C7",
  "#D97706",
];

export const LIGHT_TOOLTIP_STYLE: CSSProperties = {
  backgroundColor: "#FFFFFF",
  border: "1px solid #E2E8F0",
  borderRadius: "10px",
  boxShadow: "0 10px 25px -5px rgba(15, 23, 42, 0.08), 0 4px 10px -2px rgba(15, 23, 42, 0.04)",
  fontSize: "12px",
  color: "#0F172A",
  padding: "8px 12px",
};

export const LIGHT_AXIS_TICK = {
  fontSize: 11,
  fill: "#64748B",
};
