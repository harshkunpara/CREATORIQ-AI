export function formatINR(amount: number): string {
  const val = Math.round(amount || 0);
  const sign = val < 0 ? "-" : "";
  const absStr = Math.abs(val).toString();
  if (absStr.length <= 3) return `${sign}₹${absStr}`;
  const last3 = absStr.slice(-3);
  let rest = absStr.slice(0, -3);
  const groups: string[] = [];
  while (rest.length > 2) {
    groups.unshift(rest.slice(-2));
    rest = rest.slice(0, -2);
  }
  if (rest.length > 0) groups.unshift(rest);
  return `${sign}₹${groups.join(",")},${last3}`;
}

export function formatINRCompact(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? "-" : "";
  if (abs >= 10_000_000) return `${sign}₹${(abs / 10_000_000).toFixed(2)} Cr`;
  if (abs >= 100_000) return `${sign}₹${(abs / 100_000).toFixed(2)} L`;
  if (abs >= 1_000) return `${sign}₹${(abs / 1_000).toFixed(1)}K`;
  return formatINR(amount);
}

export function formatCountCompact(n: number): string {
  const abs = Math.abs(n || 0);
  const sign = n < 0 ? "-" : "";
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${sign}${(abs / 1_000).toFixed(1)}K`;
  return `${sign}${Math.round(abs).toLocaleString("en-IN")}`;
}

export function riskLabelMeta(label: string): {
  text: string;
  tone: "emerald" | "amber" | "rose" | "slate";
  symbol: string;
} {
  switch (label) {
    case "LOW_RISK":
      return { text: "Low Risk Signal", tone: "emerald", symbol: "✓" };
    case "ELEVATED_RISK_SIGNAL":
      return { text: "Elevated Risk Signal", tone: "amber", symbol: "⚠" };
    case "HIGH_RISK_SIGNAL":
      return { text: "High Risk Signal", tone: "rose", symbol: "✕" };
    default:
      return { text: "Insufficient Evidence", tone: "slate", symbol: "?" };
  }
}
