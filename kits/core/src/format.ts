const MINUS = "−";

/** Formats a number for display with a true minus sign and trimmed zeros. */
export function fmt(n: number, digits = 2): string {
  if (!Number.isFinite(n)) return "—";
  const fixed = Math.abs(n) < 0.5 * 10 ** -digits ? (0).toFixed(digits) : n.toFixed(digits);
  return fixed.replace("-", MINUS);
}

/** Like fmt but drops trailing zeros: 2.50 → 2.5, 3.00 → 3. */
export function short(n: number, digits = 2): string {
  const text = fmt(n, digits);
  return text.includes(".") ? text.replace(/\.?0+$/, "") : text;
}

/** The nearest multiple of `step` counted from `from`, without float noise: 0.1 + 0.2 lands on 0.3, not 0.30000000000000004. */
export const round = (n: number, step: number, from = 0) => Number((from + Math.round((n - from) / step) * step).toFixed(10));
export const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
