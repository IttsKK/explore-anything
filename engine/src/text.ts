import { choiceName, type Scope } from "@explore/protocol";
import { formatNumber } from "./format.ts";
import { sampleScopes } from "./samples.ts";
import { valuesUnder, type ScopeModel } from "./scope.ts";

/** A piece of a paragraph: plain words, or a live number worked out from the lesson's values. */
export type Run = ({ text: string } | { expr: string }) & { bold?: boolean; italic?: boolean; code?: boolean };
export type Paragraph = Run[];

const LIVE = /\{([^{}]+)\}/g;

/**
 * Reads lesson text: paragraphs split by blank lines, **bold**, *italic*, `code` and
 * {expr} for live numbers. Nothing else is markup, so text can't inject anything.
 * An asterisk is italic only round words (" *new* "), never in a sum like 2*p.
 */
export function parseText(text: string): Paragraph[] {
  return text
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s*\n\s*/g, " ").trim())
    .filter(Boolean)
    .map(parseParagraph);
}

const ITALIC = /(?<=^|[\s(“"'—–-])\*(?=[^\s*])([^*]*?[^\s*])\*(?=$|[\s.,;:!?)”"'—–-])/g;

function parseParagraph(p: string): Paragraph {
  const runs: Run[] = [];
  let strong = false;
  p.split(/`([^`]+)`/).forEach((piece, n) => {
    if (n % 2) return void runs.push({ text: piece, code: true, ...(strong ? { bold: true } : {}) });
    words(runs, piece, strong);
    if (piece.split("**").length % 2 === 0) strong = !strong;
  });
  return runs;
}

function words(runs: Run[], p: string, strong: boolean) {
  p.split(/\*\*/).forEach((part, i) => {
    const bold = (i % 2 === 1) !== strong;
    let at = 0;
    for (const m of part.matchAll(ITALIC)) {
      if (m.index > at) live(runs, part.slice(at, m.index), bold, false);
      live(runs, m[1]!, bold, true);
      at = m.index + m[0].length;
    }
    if (at < part.length) live(runs, part.slice(at), bold, false);
  });
}

function live(runs: Run[], part: string, bold: boolean, italic: boolean) {
  const run = (r: Run): Run => ({ ...r, ...(bold ? { bold } : {}), ...(italic ? { italic } : {}) });
  let last = 0;
  for (const m of part.matchAll(LIVE)) {
    if (m.index > last) runs.push(run({ text: part.slice(last, m.index) }));
    runs.push(run({ expr: m[1]!.trim() }));
    last = m.index + m[0].length;
  }
  if (last < part.length) runs.push(run({ text: part.slice(last) }));
}

/** The live expressions a text quotes. */
export const liveIn = (text: string): string[] => [...text.matchAll(LIVE)].map((m) => m[1]!.trim());

/** A live number as the learner sees it: in its own format when it names a value or formula. */
export function formatLive(expr: string, scope: Scope, model: ScopeModel, format?: string): string {
  const value = model.has(expr) ? scope[expr]! : safe(() => model.expression(expr)(scope));
  const def = model.values[expr];
  const named = def && choiceName(def, value);
  if (named !== undefined) return named;
  return formatNumber(value, percentOf(expr, format ?? model.formatOf(expr), model));
}

const PERCENT = /^\+?0(?:\.0+)?%$/;
const percents = new WeakMap<ScopeModel, Map<string, string>>();

/**
 * "0%" on an expression that always stays within 0–1 means a fraction, as in a spreadsheet:
 * 0.4 reads "40%". Left alone when it can't be told: a measured input has no known range,
 * and one already in percentage points ("rate/12") can be small without being a fraction.
 */
function percentOf(expr: string, format: string | undefined, model: ScopeModel): string | undefined {
  if (!format || !PERCENT.test(format)) return format;
  let known = percents.get(model);
  if (!known) percents.set(model, (known = new Map()));
  const key = `${format} ${expr}`;
  let shown = known.get(key);
  if (shown === undefined) {
    const inputs = [...valuesUnder(expr, model)];
    const unclear = inputs.some((n) => model.values[n]!.measured || PERCENT.test(model.values[n]!.format ?? ""));
    const f = model.expression(expr);
    const seen = unclear ? [] : sampleScopes(model, inputs).map(f).filter(Number.isFinite);
    shown = seen.length && seen.every((v) => v >= 0 && v <= 1) ? "ratio:" + format : format;
    known.set(key, shown);
  }
  return shown;
}

/** Plain text with live numbers filled in, e.g. for the AI's digest. */
export function renderPlain(text: string, scope: Scope, model: ScopeModel): string {
  return parseText(text)
    .map((p) => p.map((r) => ("expr" in r ? formatLive(r.expr, scope, model) : r.text)).join(""))
    .join("\n\n");
}

/**
 * The longest each live number gets across `samples`, so text can be laid out
 * at its largest before it ever changes (digits are tabular, so length is width).
 */
export function widestLive(text: string, samples: Scope[], model: ScopeModel): Record<string, string> {
  const widest: Record<string, string> = {};
  for (const expr of liveIn(text)) {
    let best = "";
    for (const scope of samples) {
      const s = formatLive(expr, scope, model);
      if (s.length > best.length) best = s;
    }
    widest[expr] = best;
  }
  return widest;
}

function safe(f: () => number): number {
  try {
    return f();
  } catch {
    return Number.NaN;
  }
}

/**
 * Live numbers followed by the unit their format already shows ("{amps} A" where amps
 * shows as "1.00 A" reads "1.00 A A"): a warning each, naming the unit to drop.
 */
export function doubledUnits(text: string, scope: Scope, model: ScopeModel, where: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/\{([^{}]+)\}\s*([^\s\d{}.,;:!?)]+)/g)) {
    const expr = m[1]!.trim();
    if (model.issue(expr)) continue;
    const shown = formatLive(expr, scope, model);
    const unit = m[2]!;
    if (shown.endsWith("°") && /^°[CF]$/i.test(unit)) {
      out.push(`${where}: {${expr}} already shows degrees. Use "{${expr}}${unit.slice(1)}" to avoid "${shown}${unit}".`);
      continue;
    }
    if (shown.endsWith(unit) && /\D$/.test(shown)) out.push(`${where}: {${expr}} already shows its unit ("${shown}"), so "{${expr}} ${unit}" reads "${shown} ${unit}". Drop the "${unit}" after it.`);
  }
  return out;
}
