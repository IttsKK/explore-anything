import { length, lerp, pointAt, slice, type Pt } from "./geometry.ts";
import type { TokenRoute } from "./route.ts";
import type { Placed } from "./shapes.ts";
import type { ToneName, TokenShape } from "./schema.ts";
import type { ChartToken } from "./spec.ts";

/** Share of a hop spent passing through the node it leaves (hidden under the box). */
export const PASS = 0.14;
/** Glow builds over this much of the hop before arriving. */
const RAMP = 0.12;
/** An arrived token lingers this long, fading, before the next is sent on an open repeat. */
const LINGER = 0.3;

/** A token as drawn. */
export interface Marker extends Pt {
  key: string;
  token: string;
  shape: TokenShape;
  tone: ToneName;
  angle: number;
  opacity: number;
  stuck: boolean;
  lead: boolean;
  drag: boolean;
}

/** Where a packet was lost in transit, flashing for a moment. */
export interface Ghost extends Pt {
  key: string;
}

export interface Geometry {
  nodes: Record<string, Placed>;
  edges: Record<string, Pt[]>;
}

/** One hop's path on screen: through the node it leaves (if any), then along its edge. */
interface HopPath {
  pass: Pt[] | undefined;
  line: Pt[];
  len: number;
}

function hopPaths(r: TokenRoute, g: Geometry): HopPath[] | undefined {
  const lines = r.hops.map((h) => {
    const e = g.edges[h.edge];
    return e ? (h.forward ? e : e.slice().reverse()) : undefined;
  });
  if (lines.some((l) => !l || l.length < 2)) return undefined;
  return lines.map((line, k) => {
    const before = k > 0 ? lines[k - 1] : r.closed ? lines.at(-1) : undefined;
    return { pass: before ? [before.at(-1)!, line![0]!] : undefined, line: line!, len: length(line!) };
  });
}

export interface Spot extends Pt {
  angle: number;
  /** 0 while hidden inside a node, 1 out on an edge: words fade as it passes through. */
  clear: number;
}

/** Where `p` hops along the route is on screen. */
/** Where `p` hops along a route is on screen, or undefined while its edges aren't laid out. */
export function spotOn(r: TokenRoute, g: Geometry, p: number): Spot | undefined {
  const paths = hopPaths(r, g);
  return paths && paths.length ? spotAt(paths, p) : undefined;
}

export function spotAt(paths: HopPath[], p: number): Spot {
  const L = paths.length;
  const k = Math.min(L - 1, Math.max(0, Math.floor(p)));
  const t = Math.max(0, Math.min(1, p - k));
  const hop = paths[k]!;
  const delta = hop.pass ? PASS : 0;
  if (t < delta) {
    const u = t / delta;
    const [a, b] = hop.pass!;
    return { ...lerp(a!, b!, u), angle: Math.atan2(b!.y - a!.y, b!.x - a!.x), clear: Math.abs(1 - 2 * u) };
  }
  const at = pointAt(hop.line, ((t - delta) / (1 - delta)) * hop.len);
  return { ...at, clear: 1 };
}

export interface Instance extends Spot {
  key: string;
  token: string;
  /** Hops along the route. */
  p: number;
  opacity: number;
  words: string | undefined;
  /** Waiting before a cut link, or with no route at all. */
  stuck: boolean;
}

/** The hops apart a stream's tokens travel. */
export const gapOf = (t: ChartToken, r: TokenRoute): number => t.gap ?? (t.repeat && r.closed ? r.hops.length / t.count : 1);

/** Hops along the route for each token of a stream, keyed by when it was sent. */
export function positions(t: ChartToken, r: TokenRoute): { n: number; p: number; fade: number }[] {
  const L = r.hops.length;
  if (L === 0) return t.at >= 0 ? [{ n: 0, p: 0, fade: 1 }] : [];
  // Negative is not sent yet, for a stream too: a flow held back until a step turns it on.
  if (t.repeat && t.at < 0) return [];
  const gap = gapOf(t, r);
  const out: { n: number; p: number; fade: number }[] = [];
  if (t.repeat && r.closed) {
    for (let i = 0; i < t.count; i++) {
      const raw = t.at - i * gap;
      out.push({ n: i, p: ((raw % L) + L) % L, fade: 1 });
    }
  } else if (t.repeat) {
    // An open repeat is a steady stream: one leaves every `gap` hops.
    const phase = ((t.at % gap) + gap) % gap;
    const latest = Math.floor(t.at / gap);
    for (let k = 0; phase + k * gap <= L + LINGER && k < 40; k++) {
      const p = phase + k * gap;
      const fade = Math.min(1, p / 0.15, p > L ? 1 - (p - L) / LINGER : 1);
      out.push({ n: latest - k, p: Math.min(p, L), fade: Math.max(0, fade) });
    }
  } else {
    for (let i = 0; i < t.count; i++) {
      const p = t.at - i * gap;
      if (p < 0) continue;
      // Followers that arrive fade into the node; the first one waits there.
      const fade = i > 0 && p > L ? Math.max(0, 1 - (p - L) / LINGER) : 1;
      out.push({ n: i, p: Math.min(p, L), fade });
    }
  }
  return out.filter((o) => o.fade > 0.01);
}

/** The words a token carries at `p` hops: its label, or labels[hop]. */
export function wordsAt(t: ChartToken, p: number, L: number): string | undefined {
  if (t.labels) return t.labels[Math.min(t.labels.length - 1, Math.max(0, Math.min(L, Math.floor(p + 1e-9))))];
  return t.label;
}

/** Every token of a stream on screen. A token on a fixed route waits before a cut link. */
/** `lost` hides tokens lost in transit (by key) until they fall back within that many hops. */
export function instances(t: ChartToken, r: TokenRoute, g: Geometry, lost: Record<string, number> = {}): Instance[] {
  const L = r.hops.length;
  const words = (p: number) => (!r.routed && r.cost === null && !t.route ? "No route" : wordsAt(t, p, L));
  if (L === 0) {
    const n = g.nodes[r.nodes[0]!];
    if (!n || t.at < 0) return [];
    // Nowhere to go: it waits just beside where it started.
    return [{ key: `${t.id}:0`, token: t.id, x: n.x + n.w / 2 + 9, y: n.y, angle: 0, clear: 1, p: 0, opacity: 1, words: words(0), stuck: !r.routed }];
  }
  const paths = hopPaths(r, g);
  if (!paths) return [];
  return positions(t, r)
    .filter((o) => {
      const d = lost[`${t.id}:${o.n}`];
      return d === undefined || o.p <= d;
    })
    .map((o) => {
      const p = Math.min(o.p, r.reach);
      return { key: `${t.id}:${o.n}`, token: t.id, ...spotAt(paths, p === L ? L : p), p, opacity: o.fade, words: words(p), stuck: o.p > r.reach };
    });
}

/**
 * How brightly a node glows with a token `d` hops past arriving at it. One token's
 * glow lingers through the next hop; a stream's is a brief flash, so a busy node
 * flickers with traffic rather than staying lit.
 */
export function glowAt(d: number, stream = false): number {
  const fade = stream ? 0.4 : 1;
  if (d < -RAMP || d > fade) return 0;
  if (d < 0) return (1 + d / RAMP) * (stream ? 0.7 : 1);
  if (d <= PASS) return stream ? 0.7 : 1;
  const u = (d - PASS) / (fade - PASS);
  return (1 - u) ** 2 * (stream ? 0.7 : 1);
}

/** The glow on each node from tokens arriving and passing through, and the tone of the brightest. */
export function nodeGlow(list: { route: TokenRoute; tone: ToneName; stream: boolean; spots: Instance[] }[]): Record<string, { glow: number; tone: ToneName }> {
  const out: Record<string, { glow: number; tone: ToneName }> = {};
  for (const { route, tone, stream, spots } of list) {
    for (const s of spots) {
      route.nodes.forEach((id, k) => {
        if (k > route.reach) return;
        const g = glowAt(s.p - k, stream) * s.opacity;
        if (g > (out[id]?.glow ?? 0)) out[id] = { glow: g, tone: s.stuck ? "warn" : tone };
      });
    }
  }
  return out;
}

export interface TrailPiece {
  key: string;
  hop: number;
  points: Pt[];
  strength: number;
  /** A whole route that's lit at once: it draws in when the route changes. */
  whole?: boolean;
}

/** The lit trail behind a token: hops done, plus the part of this one behind it. A repeating route is lit whole. */
export function trail(t: ChartToken, r: TokenRoute, g: Geometry, lead: number): TrailPiece[] {
  if (!t.trail || r.hops.length === 0) return [];
  const paths = hopPaths(r, g);
  if (!paths) return [];
  // A cycle is its own route: lighting all of it would say nothing.
  if (t.repeat && r.closed) return [];
  if (t.repeat) return paths.slice(0, r.reach).map((h, k) => ({ key: `${t.id}:${r.hops[k]!.edge}:${r.hops[k]!.forward}`, hop: k, points: h.line, strength: 0.55, whole: true }));
  const done = Math.min(r.reach, lead);
  const out: TrailPiece[] = [];
  const current = Math.floor(done);
  paths.forEach((h, k) => {
    if (k > current || k >= r.reach) return;
    const t0 = k === current ? done - k : 1;
    const delta = h.pass ? PASS : 0;
    const along = Math.max(0, (t0 - delta) / (1 - delta));
    if (along <= 0) return;
    const newest = k === current || (k === current - 1 && done - current < PASS);
    out.push({ key: `${t.id}:${k}`, hop: k, points: along >= 1 ? h.line : slice(h.line, 0, along * h.len), strength: newest ? 1 : 0.42 });
  });
  return out;
}
