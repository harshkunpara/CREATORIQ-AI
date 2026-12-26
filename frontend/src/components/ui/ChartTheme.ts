import type { CSSProperties } from "react";

export const CHART_COLORS = {
  indigo: "#0F6B4F",
  indigoSoft: "#76A995",
  violet: "#658678",
  emerald: "#348263",
  amber: "#E8A317",
  rose: "#B42318",
  slate: "#819087",
  axis: "#55645E",
  grid: "#DDE3E0",
};

export const CHART_SERIES_PALETTE = [
  "#0F6B4F", "#76A995", "#55645E", "#A3B4AA", "#E8A317",
];

export const LIGHT_TOOLTIP_STYLE: CSSProperties = {
  backgroundColor: "#FFFFFF",
  border: "1px solid #DDE3E0",
  borderRadius: "10px",
  boxShadow: "0 10px 25px -5px rgba(15, 23, 42, 0.08), 0 4px 10px -2px rgba(15, 23, 42, 0.04)",
  fontSize: "12px",
  color: "#16211D",
  padding: "8px 12px",
};

export const LIGHT_AXIS_TICK = {
  fontSize: 11,
  fill: "#55645E",
};
