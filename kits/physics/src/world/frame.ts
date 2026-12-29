import type { Obstacles, Rect } from "@explore/kit-core";
import { arrowsFor, type ArrowDraw } from "./arrows.ts";
import type { LabelAsk } from "./labels.svelte.ts";
import { bodyAt, type Blend } from "./moment.ts";
import { lapEnd, pathPx, strobe, trailChunks, wholePath, type Chunk, type Dot } from "./paths.ts";
import type { BodySetup, Setup } from "./setup.ts";
import { drawnBody, liftedOff } from "./size.ts";
import type { WorldDisplay, WorldState } from "./spec.ts";
import type { Mapper } from "./view.ts";

/**
 * Everything drawn at one moment, in px, worked out from the runs: bodies,
 * trails, dashed paths, arrows, labels to place and edge markers.
 */

export interface BodyDraw {
  id: string;
  shape: BodySetup["shape"];
  tone: string;
  x: number;
  y: number;
  /** Degrees, clockwise on screen. */
  rot: number;
  w: number;
  h: number;
  ghost: boolean;
}

export interface DashDraw {
  key: string;
  d: string;
  pts: number[];
  tone: string;
  kind: "ahead" | "ghost" | "kept";
  /** Px of path before this one starts, so its dashes stay put in the world as it shortens. */
  offset: number;
}

export interface Marker {
  id: string;
  x: number;
  y: number;
  rot: number;
  tone: string;
}

export interface FrameDraw {
  bodies: BodyDraw[];
  trails: { id: string; tone: string; chunks: Chunk[] }[];
  dots: { id: string; tone: string; dots: Dot[] }[];
  dashes: DashDraw[];
  arrows: ArrowDraw[];
  asks: LabelAsk[];
  obstacles: Obstacles;
  markers: Marker[];
}

export interface FrameInput {
  s: WorldState;
  display: WorldDisplay;
  setup: Setup;
  main: Blend;
  ghost?: Blend | undefined;
  kept: { run: Blend; label: string; id: string }[];
  t: number;
  m: Mapper;
  box: Rect;
  perN: number;
  perV: number;
  /** Bodies whose whole path is dashed (one being launched). */
  showAhead: Set<string>;
  /** The latest run worked out to the end, for those dashed paths: whole, never half grown while a drag streams new runs. */
  whole?: Blend | undefined;
}

export const toneOf = (s: WorldState, i: number): string => s.bodies[i]?.tone ?? (i === 0 ? "accent" : "ink");

export function frameAt(f: FrameInput): FrameDraw {
  const { s, setup, m, t, box } = f;
  const out: FrameDraw = { bodies: [], trails: [], dots: [], dashes: [], arrows: [], asks: [], obstacles: {}, markers: [] };
  const segments: NonNullable<Obstacles["segments"]> = [];
  const rects: Rect[] = [];
  const until = s.until;
  const inside = (x: number, y: number) => x >= box.l && x <= box.r && y >= box.t && y <= box.b;
  // Labels keep off paths: every third point is close enough.
  const segs = (pts: number[]) => {
    for (let i = 6; i + 1 < pts.length; i += 6) segments.push([{ x: pts[i - 6]!, y: pts[i - 5]! }, { x: pts[i]!, y: pts[i + 1]! }]);
  };

  // Round a planet, a path stops after one lap: an orbit is one closed loop, not lap on lap.
  const centre = (r: Blend, id: string, at: number) => {
    const p = bodyAt(r, id, at);
    return p && setup.attractors.length ? setup.attractors.reduce((a, b) => (Math.hypot(b.x - p.x, b.y - p.y) < Math.hypot(a.x - p.x, a.y - p.y) ? b : a)) : undefined;
  };
  for (const k of f.kept) {
    const end = lapEnd(k.run, k.id, centre(k.run, k.id, 0), 0, until);
    out.dashes.push({ key: `kept:${k.label}`, ...wholePath(k.run, k.id, 0, end, m), tone: "muted", kind: "kept", offset: 0 });
    // Labelled where it lands, or half way round a loop that closes.
    const at = bodyAt(k.run, k.id, end < until - 1e-6 ? end / 2 : end);
    if (at && f.display.labels) out.asks.push({ id: `kept:${k.label}`, text: k.label, box: dotBox(m.px(at.x), m.py(at.y), 2), size: 11.5, weight: 500, priority: 5, optional: true });
  }

  if (f.ghost) {
    const g = f.ghost;
    let labelled = false;
    // A ghost drawn 'ahead' is a picture of where that run goes: its whole path at once, the
    // body where the path ends. Otherwise it runs beside the real one, up to now.
    // (A picture of the right answer is the real run: drawn too, unless other bodies differ.)
    const whole = s.ghost?.path === "ahead";
    const alike = g.shown.setup.bodies.map((b) => same(g, f.main, b.id, until, 2 / m.k));
    g.shown.setup.bodies.forEach((b, i) => {
      const end = whole ? lapEnd(g, b.id, centre(g, b.id, 0), 0, until) : t;
      const p = bodyAt(g, b.id, end);
      if (!p || (alike[i] && !(whole && alike.every(Boolean)))) return;
      if (whole && !moves(g, b.id, end, 2 / m.k)) return;
      out.dashes.push({ key: `ghost:${b.id}`, ...wholePath(g, b.id, 0, end, m), tone: "muted", kind: "ghost", offset: 0 });
      out.bodies.push(draw(b, p, "muted", true));
      // Its label waits until the runs stop morphing, so it never lands on a body still on its way.
      if (!labelled && s.ghost?.label && f.display.labels && g.mix >= 1 && f.main.mix >= 1 && (labelled = true)) out.asks.push({ id: "ghost", text: s.ghost.label, box: bodyBox(b, p), size: 12, weight: 500, priority: 4, optional: true });
    });
  }

  setup.bodies.forEach((b, i) => {
    const p = bodyAt(f.main, b.id, t);
    if (!p) return;
    const tone = toneOf(s, i);
    const written = s.bodies[i]!;
    if (written.trail === "line") {
      const chunks = trailChunks(f.main, b.id, t, m);
      out.trails.push({ id: b.id, tone, chunks });
      chunks.forEach((c) => segs(c.pts));
    } else if (written.trail === "dots") out.dots.push({ id: b.id, tone, dots: strobe(f.main, b.id, t, m) });
    const round = centre(f.main, b.id, t);
    if (f.showAhead.has(b.id)) {
      const w = f.whole ?? f.main;
      out.dashes.push({ key: `ahead:${b.id}`, ...wholePath(w, b.id, 0, lapEnd(w, b.id, centre(w, b.id, 0), 0, until), m), tone, kind: "ahead", offset: 0 });
    }
    else if (f.display.path === "ahead" && written.trail !== "none") {
      const end = lapEnd(f.main, b.id, round, t, until);
      out.dashes.push({ key: `ahead:${b.id}`, ...wholePath(f.main, b.id, t, end, m), tone, kind: "ahead", offset: pathPx(f.main, b.id, 0, t, m, end - t) });
    }
    const drawn = draw(b, p, tone, false);
    out.bodies.push(drawn);
    const bx = bodyBox(b, p);
    rects.push(bx);
    // Only a body that has really left the view gets a marker, not one passing outside while runs morph.
    if (!inside(drawn.x, drawn.y) && f.main.mix >= 1) out.markers.push(marker(b.id, drawn.x, drawn.y, box, tone));
    const look = drawnBody(b, m.k);
    const arrows = arrowsFor(setup, b, p, written.arrows, m, f.perN, f.perV, { body: look, ...liftedOff(setup, b, look, p.x, p.y) });
    out.arrows.push(...arrows);
    for (const a of arrows) {
      segments.push([{ x: a.x0, y: a.y0 }, { x: a.x1, y: a.y1 }]);
      if (f.display.labels) out.asks.push({ id: `arrow:${a.key}`, text: a.label, box: dotBox(a.x1, a.y1, 3), size: 12, weight: 600, priority: 3, optional: true });
    }
    // Going round a planet, its label keeps to the outside, turning with it rather than hopping round it.
    const away = round ? { x: m.px(round.x), y: m.py(round.y) } : undefined;
    if (written.label && f.display.labels && inside(drawn.x, drawn.y)) out.asks.push({ id: `body:${b.id}`, text: written.label, box: bx, size: 13, weight: 600, priority: 1, away });
  });

  // Bodies are drawn grown when they'd be too small to read, and lifted off what they rest on (size.ts).
  function draw(b: BodySetup, p: { x: number; y: number; angle: number }, tone: string, ghost: boolean): BodyDraw {
    const look = drawnBody(b, m.k);
    const at = liftedOff(f.setup, b, look, p.x, p.y);
    return { id: b.id, shape: b.shape, tone, x: m.px(at.x), y: m.py(at.y), rot: (-p.angle * 180) / Math.PI, w: look.w * m.k, h: look.h * m.k, ghost };
  }
  /** The drawn body's bounds on screen, turned with it (a flat sheet's box is flat). */
  function bodyBox(b: BodySetup, p: { x: number; y: number; angle: number }): Rect {
    const look = drawnBody(b, m.k);
    const at = liftedOff(f.setup, b, look, p.x, p.y);
    const [c, sn] = [Math.abs(Math.cos(p.angle)), Math.abs(Math.sin(p.angle))];
    const hw = b.shape === "ball" ? (look.w * m.k) / 2 : ((look.w * c + look.h * sn) * m.k) / 2;
    const hh = b.shape === "ball" ? hw : ((look.w * sn + look.h * c) * m.k) / 2;
    return { l: m.px(at.x) - hw, r: m.px(at.x) + hw, t: m.py(at.y) - hh, b: m.py(at.y) + hh };
  }

  for (const sf of s.surfaces) {
    const e = setup.surfaces.find((x) => x.id === sf.id)!;
    segments.push([{ x: m.px(e.ax), y: m.py(e.ay) }, { x: m.px(e.bx), y: m.py(e.by) }]);
    if (sf.label && f.display.labels) out.asks.push({ id: `surface:${sf.id}`, text: sf.label, box: dotBox(m.px((e.ax + e.bx) / 2), m.py((e.ay + e.by) / 2), 4), size: 12.5, weight: 500, priority: 2, optional: true });
  }
  for (const a of s.attractors) {
    if (!a.label || !f.display.labels) continue;
    const r = a.radius * m.k;
    out.asks.push({ id: `planet:${a.id}`, text: a.label, box: dotBox(m.px(a.x), m.py(a.y), 2), size: 12.5, weight: 500, priority: 2, optional: true, spots: [{ x: m.px(a.x), y: m.py(a.y) + Math.min(r * 0.45, 40) }, { x: m.px(a.x), y: m.py(a.y) }] });
  }
  if (setup.ground) {
    // Labels keep off the ground and the band under it, where their halo would show.
    const gy = m.py(setup.ground.y);
    segments.push([{ x: box.l, y: gy }, { x: box.r, y: gy }]);
    if (gy < box.b) rects.push({ l: box.l, r: box.r, t: gy, b: box.b });
  }
  for (const d of out.dashes) segs(d.pts);
  for (const g of out.dots) for (const d of g.dots) rects.push(dotBox(d.x, d.y, 2.5));
  out.obstacles = { segments, rects, bounds: box };
  return out;
}

/** A ghost body that never strays more than `tol` metres from the real one would only sit on top of it. */
function same(a: Blend, b: Blend, id: string, until: number, tol: number): boolean {
  for (let k = 0; k <= 24; k++) {
    const p = bodyAt(a, id, (until * k) / 24);
    const q = bodyAt(b, id, (until * k) / 24);
    if (!p || !q || Math.hypot(p.x - q.x, p.y - q.y) > tol) return false;
  }
  return true;
}

const dotBox = (x: number, y: number, r: number): Rect => ({ l: x - r, r: x + r, t: y - r, b: y + r });

/** Whether a body gets more than `tol` metres from where it starts by `end` (a ghost that never moves draws nothing ahead). */
function moves(r: Blend, id: string, end: number, tol: number): boolean {
  const a = bodyAt(r, id, 0);
  for (let k = 1; k <= 12; k++) {
    const p = bodyAt(r, id, (end * k) / 12);
    if (a && p && Math.hypot(p.x - a.x, p.y - a.y) > tol) return true;
  }
  return false;
}

/** A small arrow at the edge, pointing to a body that has left the view. */
function marker(id: string, x: number, y: number, box: Rect, tone: string): Marker {
  const cx = (box.l + box.r) / 2;
  const cy = (box.t + box.b) / 2;
  const dx = x - cx;
  const dy = y - cy;
  const k = Math.min(Math.abs((box.r - box.l) / 2 - 10) / (Math.abs(dx) || 1e-9), Math.abs((box.b - box.t) / 2 - 10) / (Math.abs(dy) || 1e-9));
  return { id, x: cx + dx * k, y: cy + dy * k, rot: (Math.atan2(dy, dx) * 180) / Math.PI, tone };
}
