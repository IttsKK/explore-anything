import type { Item, Stage } from "@explore/protocol";
import { compile } from "./expr.ts";
import { sampleScopes } from "./samples.ts";
import { valuesUnder, type ScopeModel } from "./scope.ts";
import { modelOf } from "./stage.ts";

interface Found {
  key: string;
  message: string;
}

/**
 * What's wrong with how the stage draws, new in this step: a problem the stage
 * already had before it was warned about on the step that made it.
 */
export function drawingProblems(stage: Stage, before: Stage, model: ScopeModel): string[] {
  const seen = new Set(found(before, () => modelOf(before)).map((f) => f.key));
  return found(stage, () => model).flatMap((f) => (seen.has(f.key) ? [] : [f.message]));
}

function found(stage: Stage, model: () => ScopeModel): Found[] {
  const out: Found[] = [];
  for (const item of stage.items) {
    out.push(...coincidentCurves(item), ...plotProblems(item));
    if (Array.isArray(item.state.tokens) && item.live) out.push(...shortTokens(item, model()));
  }
  return out;
}

const SAMPLES = 240;
/** Curves closer than this share of the view's height everywhere draw as one line. */
const TOGETHER = 0.004;

const pair = (v: unknown): [number, number] | undefined =>
  Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === "number" && Number.isFinite(n)) && v[0] < v[1] ? [v[0], v[1]] : undefined;

/**
 * Two curves of a plot that coincide across the view at the step's values
 * ("10+d-x" at d = 0 under a dashed "10-x"): one hides the other, and its label
 * floats beside nothing. Only labelled pairs: an unlabelled ghost marking where
 * a curve started sits unseen under it until the learner moves it away.
 */
function coincidentCurves(item: Item): Found[] {
  const s = item.state as { functions?: unknown; params?: unknown; xRange?: unknown; yRange?: unknown };
  const xRange = pair(s.xRange);
  const yRange = pair(s.yRange);
  if (!Array.isArray(s.functions) || s.functions.length < 2 || !xRange || !yRange || item.display?.labels === false) return [];
  const params: Record<string, number> = {};
  for (const [name, p] of Object.entries((s.params ?? {}) as Record<string, { value?: unknown }>)) if (typeof p?.value === "number") params[name] = p.value;
  const fns = (s.functions as { expr?: unknown; label?: unknown; domain?: unknown }[]).map((f) => {
    if (typeof f?.expr !== "string") return undefined;
    try {
      return { f: compile(f.expr, ["x", ...Object.keys(params)]), expr: f.expr, label: typeof f.label === "string" ? f.label : undefined, domain: pair(f.domain) ?? xRange };
    } catch {
      return undefined;
    }
  });
  const out: Found[] = [];
  const span = yRange[1] - yRange[0];
  const pad = span * 0.05;
  const clip = (y: number) => Math.min(yRange[1] + pad, Math.max(yRange[0] - pad, y));
  for (let i = 0; i < fns.length; i++) {
    for (let j = i + 1; j < fns.length; j++) {
      const a = fns[i];
      const b = fns[j];
      // An unlabelled ghost under the live curve (where it started) reads as one line; two labels on one line don't.
      if (!a?.label || !b?.label) continue;
      const lo = Math.max(xRange[0], a.domain[0], b.domain[0]);
      const hi = Math.min(xRange[1], a.domain[1], b.domain[1]);
      if (hi <= lo) continue;
      let shown = 0;
      let apart = false;
      for (let k = 0; k <= SAMPLES && !apart; k++) {
        const x = lo + ((hi - lo) * k) / SAMPLES;
        const ya = a.f({ ...params, x });
        const yb = b.f({ ...params, x });
        const fa = Number.isFinite(ya);
        if (fa !== Number.isFinite(yb)) apart = true;
        else if (fa) {
          if (Math.abs(clip(ya) - clip(yb)) > TOGETHER * span) apart = true;
          else if (ya >= yRange[0] && ya <= yRange[1]) shown++;
        }
      }
      // Coinciding off screen, or at a few points only, isn't seen.
      if (apart || shown < SAMPLES / 10) continue;
      const name = (fn: { expr: string; label?: string }, n: number) => `functions[${n}] "${fn.label}" (${fn.expr})`;
      const at = Object.entries(params).map(([p, v]) => `${p} = ${short(v)}`).join(", ");
      out.push({
        key: `curves:${item.id}:${i}:${j}`,
        message: `${item.id}: ${name(a, i)} and ${name(b, j)} draw on top of each other${at ? ` at the step's values (${at})` : ""}, so one hides the other and its label floats beside nothing. Remove the stale one, or hold it back until a step moves them apart.`,
      });
    }
  }
  return out;
}

const short = (n: number) => String(Math.round(n * 1000) / 1000);

interface Token {
  id?: unknown;
  route?: unknown;
  repeat?: unknown;
  count?: unknown;
  gap?: unknown;
}

/**
 * A flow token whose live `at` can't carry it to the end of its route: at counts
 * hops (0 at the first node, N−1 at the last of N), so a 0–1 value on a four-node
 * route stops at the second box. A repeating stream loops, so it may run past the
 * end; it needs to run at least one gap, or each loop jumps back instead of flowing.
 */
function shortTokens(item: Item, model: ScopeModel): Found[] {
  const out: Found[] = [];
  for (const t of item.state.tokens as Token[]) {
    if (typeof t?.id !== "string" || !Array.isArray(t.route) || t.route.length < 2) continue;
    const expr = item.live?.[`tokens.${t.id}.at`];
    if (!expr) continue;
    let reach: { max: number; min: number; values: string[] };
    try {
      const values = [...valuesUnder(expr, model)];
      if (!values.length || values.length > 3) continue;
      const f = model.expression(expr);
      const ats = sampleScopes(model, values).map(f).filter(Number.isFinite);
      if (!ats.length) continue;
      reach = { max: Math.max(...ats), min: Math.min(...ats), values };
    } catch {
      continue;
    }
    const route = t.route as string[];
    const hops = route.length - 1;
    const bare = expr.trim() in model.values;
    const drive = bare ? `${expr.trim()}` : `${expr} (from ${reach.values.join(", ")})`;
    const where = `${item.id}: token "${t.id}"`;
    if (t.repeat === true) {
      const closed = route.length > 2 && route[0] === route.at(-1);
      const count = typeof t.count === "number" ? t.count : 1;
      const gap = typeof t.gap === "number" ? t.gap : closed ? hops / count : 1;
      if (reach.max - reach.min >= gap - 1e-6) continue;
      out.push({
        key: `token:${item.id}:${t.id}:loop`,
        message: `${where} repeats, but at = ${drive} only runs ${short(reach.max - reach.min)} hop${reach.max - reach.min === 1 ? "" : "s"}, less than the ${short(gap)} between its tokens, so each loop jumps back instead of flowing on. at counts hops (0 at the first node, 1 at the second); make the value run at least ${short(gap)}${closed ? ` (${hops} for a whole lap)` : ""}.`,
      });
    } else if (reach.max < hops - 1e-6) {
      const stop = route[Math.max(0, Math.floor(reach.max + 1e-9))]!;
      out.push({
        key: `token:${item.id}:${t.id}:short`,
        message: `${where} moves by at = ${drive}, which reaches ${short(reach.max)} at most, so it stops at ${stop} and never reaches ${route.at(-1)}. at counts hops from 0 at the first node to ${hops} at the last of the route's ${route.length} nodes; ${bare ? `make ${expr.trim()}'s max ${hops}` : `make it reach ${hops}`} (or give the token a shorter route).`,
      });
    }
  }
  return out;
}

// Check plotted quantities against the same coordinate system the learner sees.
function plotProblems(item: Item): Found[] {
  if (item.kind !== "math.plot") return [];
  const { points, functions, params } = item.state;
  const xr = pair(item.state.xRange), yr = pair(item.state.yRange);
  if (!xr || !yr || !Array.isArray(points) || !Array.isArray(functions)) return [];
  const values: Record<string, number> = {};
  for (const [key, p] of Object.entries((params ?? {}) as Record<string, {value:number}>)) values[key] = p.value;
  const out: Found[] = [];
  for (const [i, p] of points.entries()) {
    if (typeof p?.x !== "number") continue;
    const key = item.id + ".points[" + i + "]";
    if (p.x < xr[0] || p.x > xr[1] || (typeof p.y === "number" && (p.y < yr[0] || p.y > yr[1]))) {
      out.push({key:key + ".range", message:key + " starts outside the plot. Check xRange, yRange and the starting values."});
    }
    if (!p.label || typeof p.y !== "number" || p.on !== undefined) continue;
    const matching = functions.filter(f => f.label === p.label);
    if (matching.length !== 1) continue;
    const fn = matching[0];
    const domain = pair(fn.domain);
    if (domain && (p.x < domain[0] || p.x > domain[1])) continue;
    try {
      const y = compile(fn.expr, ["x", ...Object.keys(values)])({...values, x:p.x});
      if (Math.abs(y - p.y) > (yr[1] - yr[0]) * 0.01)
        out.push({key:key + ".curve",message:key + ' and the curve named "' + p.label + '" disagree at x=' + p.x + '. Plot y as a function of x or bind the point with on.'});
    } catch { /* Component-specific expressions may use a different evaluator. */ }
  }
  return out;
}
