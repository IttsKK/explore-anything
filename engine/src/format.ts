const MINUS = "−";
/** The number's place: "0", "0.00", or the grouped forms spreadsheets write ("0,0", "0,000.00", "#,##0"). */
const NUMBER = /([+]?)(?:#,##0|0(?:,0+)*)(?:\.(0+))?/;
/** A currency sign before the number, with an optional "+": the sign goes in front of it ("−$5", "+$5"). */
const CURRENCY = /^(\+?)([$£€¥])$/;

/**
 * Formats a number with a small pattern: "$0.00" → "$4.50", "0 apples" →
 * "45 apples", "+0" → "+3" / "−3". The first 0 (with any decimals after its
 * point) stands for the number; the rest is kept as written ('quoted' text
 * loses its quotes, as in spreadsheet formats). A sign goes before a currency
 * symbol: "+$0" → "+$5" / "−$5". Without a pattern, up to two decimals,
 * trailing zeros dropped.
 */
export function formatNumber(n: number, pattern?: string): string {
  if (!Number.isFinite(n)) return "—";
  if (pattern?.startsWith("ratio:")) return formatNumber(n * 100, pattern.slice(6));
  // Spreadsheet authors also quote literal units with double quotes.
  pattern = pattern?.replace(/"([^"]*)"/g, "'$1'");
  // Spreadsheet sections select a pattern by sign. Quoted units can contain semicolons.
  if (pattern?.includes(";")) {
    const sections = pattern.split(/;(?=(?:[^']*'[^']*')*[^']*$)/);
    if (sections.length > 1) {
      pattern = (n < 0 ? sections[1] : n === 0 ? sections[2] : sections[0]) || sections[0];
      if (n < 0 && sections[1]) {
        n = Math.abs(n);
        pattern = pattern?.replace(/^-/, MINUS);
      }
      if (pattern && !NUMBER.test(pattern)) return pattern.replace(/'([^']*)'/g, "$1");
    }
  }
  const plain = pattern?.replace(/'([^']*)'/g, "$1");
  const match = plain ? NUMBER.exec(plain) : null;
  if (!plain || !match) return trimmed(n, 2);
  const decimals = match[2]?.length ?? 0;
  let before = plain.slice(0, match.index);
  const after = plain.slice(match.index + match[0].length);
  const currency = CURRENCY.exec(before);
  const signed = match[1] === "+" || currency?.[1] === "+";
  const body = digits(n, decimals, signed, !!currency || match[0].includes(","));
  if (!currency) return before + body + after;
  before = currency[2]!;
  return /^[+−]/.test(body) ? body[0] + before + body.slice(1) + after : before + body + after;
}

/** Long numbers get commas. A bare four-digit one might be a year, so only money, or a pattern with a comma, does from 1,000. */
function digits(n: number, decimals: number, signed: boolean, grouped = false): string {
  const rounded = Number(n.toFixed(decimals));
  const plain = Math.abs(rounded).toFixed(decimals);
  const text = Math.abs(rounded) >= (grouped ? 1e3 : 1e4) ? plain.replace(/\B(?<!\.\d*)(?=(\d{3})+(?!\d))/g, ",") : plain;
  if (rounded < 0) return MINUS + text;
  return signed && rounded > 0 ? "+" + text : text;
}

function trimmed(n: number, decimals: number): string {
  const text = digits(n, decimals, false);
  return text.includes(".") ? text.replace(/\.?0+$/, "") : text;
}
