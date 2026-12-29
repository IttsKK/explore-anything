import { compile } from "@explore/kit-core";
import type { Scalar } from "@explore/protocol";
import type { PlotState } from "../plot/spec.ts";
import type { MarketState } from "./spec.ts";

/** Quantity as a function of price. */
export type Schedule = (p: number) => number;

export interface Market {
  demand: Schedule;
  supply: Schedule;
}

/** Where the market lands: the equilibrium, and what trades at the price actually charged. */
export interface Outcome {
  /** Where demand meets supply in the view's prices; undefined if they don't cross there. */
  equilibrium?: { price: number; quantity: number };
  /** The price charged: the equilibrium's, or the ceiling when it binds. */
  price?: number;
  demanded?: number;
  supplied?: number;
  /** What changes hands: the smaller of the two (the short side decides). */
  traded?: number;
  /** Buyers left wanting at a binding ceiling; 0 otherwise. */
  shortage: number;
  /** A ceiling below the equilibrium price: it holds the price down. */
  binding: boolean;
}

/** The names a schedule may use: the price, then the market's own params. */
export const scheduleNames = (state: Pick<MarketState, "params">) => ["p", ...Object.keys(state.params)];

/** Compiles demand and supply, in p, with the current param values bound. */
export function bindMarket(state: Pick<MarketState, "demand" | "supply" | "params">): Market {
  const names = scheduleNames(state);
  const scope = Object.fromEntries(Object.entries(state.params).map(([n, v]) => [n, v.value]));
  const bind = (expr: string): Schedule => {
    const run = compile(expr, names);
    return (p) => run({ ...scope, p });
  };
  return { demand: bind(state.demand.q), supply: bind(state.supply.q) };
}

const SAMPLES = 400;

/**
 * The price where demand meets supply, between p0 and p1: the first change of sign of
 * excess demand, sampled across the range and then bisected to the exact crossing.
 */
export function equilibrium({ demand, supply }: Market, [p0, p1]: [number, number]): { price: number; quantity: number } | undefined {
  const excess = (p: number) => demand(p) - supply(p);
  let lo = p0;
  let fLo = excess(lo);
  for (let k = 1; k <= SAMPLES; k++) {
    const hi = p0 + ((p1 - p0) * k) / SAMPLES;
    const fHi = excess(hi);
    if (Number.isFinite(fLo) && Number.isFinite(fHi)) {
      if (fLo === 0) return { price: lo, quantity: supply(lo) };
      if (fLo * fHi < 0) {
        let a = lo;
        let b = hi;
        for (let i = 0; i < 60; i++) {
          const mid = (a + b) / 2;
          if (excess(a) * excess(mid) <= 0) b = mid;
          else a = mid;
        }
        const price = (a + b) / 2;
        return { price, quantity: (demand(price) + supply(price)) / 2 };
      }
    }
    lo = hi;
    fLo = fHi;
  }
  return Number.isFinite(fLo) && fLo === 0 ? { price: p1, quantity: supply(p1) } : undefined;
}

/** The equilibrium, and what a ceiling does to it. */
export function outcome(state: Pick<MarketState, "ceiling" | "yRange">, market: Market): Outcome {
  const eq = equilibrium(market, state.yRange);
  const binding = !!eq && state.ceiling !== undefined && state.ceiling < eq.price;
  const price = binding ? state.ceiling : eq?.price;
  if (price === undefined) return { shortage: 0, binding: false };
  const demanded = market.demand(price);
  const supplied = market.supply(price);
  return {
    equilibrium: eq,
    price,
    demanded,
    supplied,
    traded: Math.min(demanded, supplied),
    shortage: binding ? Math.max(0, demanded - supplied) : 0,
    binding,
  };
}

/** The checkable properties, as the component publishes them (null where there's no equilibrium). */
export function properties(o: Outcome): Record<string, Scalar | null> {
  const n = (v: number | undefined) => (v !== undefined && Number.isFinite(v) ? v : null);
  return {
    "equilibrium.price": n(o.equilibrium?.price),
    "equilibrium.quantity": n(o.equilibrium?.quantity),
    price: n(o.price),
    demanded: n(o.demanded),
    supplied: n(o.supplied),
    traded: n(o.traded),
    shortage: o.shortage,
    binding: o.binding,
  };
}

/** A schedule in p rewritten in t, the plot's curve parameter (p is never part of a longer name). */
export const inT = (expr: string) => expr.replace(/(?<![\w.])p(?![\w.])/g, "t");

/**
 * The market as a function plot: each schedule a curve of quantity across against price up,
 * the equilibrium with dashed drops to the axes, and a ceiling's line. When the ceiling binds,
 * the equilibrium fades to where the price would have gone, and the shortage is the band
 * between what sellers bring and what buyers want at the ceiling.
 */
export function marketPlot(state: MarketState, o: Outcome): PlotState {
  const [x0] = state.xRange;
  const [y0] = state.yRange;
  const curve = (s: MarketState["demand"]) => ({ x: inT(s.q), y: "t", t: state.yRange, tone: s.tone, dashed: false, label: s.label });
  const drop = (x: number, y: number, tone: "muted" | "ink") => [
    { from: { x, y }, to: { x, y: y0 }, tone, style: "dashed" as const },
    { from: { x, y }, to: { x: x0, y }, tone, style: "dashed" as const },
  ];
  const eq = o.equilibrium;
  const points: PlotState["points"] = [];
  const segments: PlotState["segments"] = [];
  const notes: PlotState["notes"] = [];
  if (o.binding && o.price !== undefined && o.demanded !== undefined && o.supplied !== undefined) {
    const p = o.price;
    points.push(
      { id: "Qs", label: "", tone: state.supply.tone, x: o.supplied, y: p, draggable: false, trace: false },
      { id: "Qd", label: "", tone: state.demand.tone, x: o.demanded, y: p, draggable: false, trace: false },
    );
    segments.push({ from: { x: o.supplied, y: p }, to: { x: o.demanded, y: p }, tone: "warn", style: "band" }, ...drop(o.supplied, p, "muted").slice(0, 1));
    notes.push({ x: (o.supplied + o.demanded) / 2, y: p, text: state.shortageLabel, tone: "warn" });
  }
  // After the shortage's dots: near the threshold, where they all meet, the plot shows the
  // first dot of a pile (see crowded in plot/draw.ts), so E gives way to what trades now.
  if (eq) {
    const tone = o.binding ? "muted" : "ink";
    points.push({ id: "E", label: state.equilibriumLabel, tone, x: eq.quantity, y: eq.price, draggable: false, trace: false });
    if (!o.binding) segments.push(...drop(eq.quantity, eq.price, "muted"));
  }
  return {
    functions: [],
    params: state.params,
    points,
    tangents: [],
    guides: state.ceiling !== undefined ? [{ y: state.ceiling, label: state.ceilingLabel }] : [],
    segments,
    areas: [],
    curves: [curve(state.demand), curve(state.supply)],
    data: [],
    notes,
    xRange: state.xRange,
    yRange: state.yRange,
    xLabel: state.xLabel,
    yLabel: state.yLabel,
  };
}
