import { around, placeLabels, reducedMotion, type Obstacles, type Rect } from "@explore/kit-core";

/**
 * Labels that follow moving things. Each frame `placeLabels` picks a clear
 * spot round each thing (keeping last frame's spot while it's still clear);
 * when a label has to change spot, it glides there instead of jumping.
 */

export interface LabelAsk {
  id: string;
  text: string;
  /** What it labels, px. */
  box: Rect;
  size: number;
  weight?: number;
  priority?: number;
  optional?: boolean;
  /** Spots to try instead of the eight round the box. */
  spots?: { x: number; y: number }[];
  /** A point to keep away from (a planet's centre, px): the label's first choice is straight out from it, so it turns with a body going round instead of hopping. */
  away?: { x: number; y: number } | undefined;
}

export interface LabelSpot {
  id: string;
  text: string;
  x: number;
  y: number;
  size: number;
  weight: number;
  hidden: boolean;
}

const GLIDE_MS = 260;
/** After a label changes spot it holds there this long, so two near-equal spots can't trade places frame after frame. */
const HOLD_MS = 320;
let canvas: CanvasRenderingContext2D | null | undefined;
const widths = new Map<string, number>();

/** Width of a label in px, measured once per text and size. */
export function textWidth(text: string, size: number, weight = 600): number {
  const key = `${weight} ${size} ${text}`;
  const hit = widths.get(key);
  if (hit !== undefined) return hit;
  canvas ??= typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d");
  let w = text.length * size * 0.56;
  if (canvas) {
    const family = getComputedStyle(document.documentElement).getPropertyValue("--exa-f-ui").trim() || "system-ui";
    canvas.font = `${weight} ${size}px ${family}`;
    w = canvas.measureText(text).width;
  }
  widths.set(key, w);
  return w;
}

/** The spot straight out from `from` through the middle of `box` (turned by `turn` radians), `gap` px clear of it. */
function outward(box: Rect, from: { x: number; y: number }, w: number, h: number, gap: number, turn = 0): { x: number; y: number } {
  const cx = (box.l + box.r) / 2;
  const cy = (box.t + box.b) / 2;
  const a = Math.atan2(cy - from.y, cx - from.x) + turn;
  const [ux, uy] = [Math.cos(a), Math.sin(a)];
  // Far enough along that line for the label's box to clear the body's.
  const reach = Math.min((box.r - box.l + w) / 2 / Math.max(Math.abs(ux), 1e-6), (box.b - box.t + h) / 2 / Math.max(Math.abs(uy), 1e-6));
  return { x: cx + ux * (reach + gap), y: cy + uy * (reach + gap) };
}

interface Shift {
  dx: number;
  dy: number;
  at: number;
}

export class Labels {
  /** Bumped while any label is gliding, so the view redraws it. */
  tick = $state(0);
  private spots = new Map<string, number>();
  private offsets = new Map<string, { dx: number; dy: number }>();
  private shifts = new Map<string, Shift>();
  private frame = 0;

  place(asks: LabelAsk[], obstacles: Obstacles): LabelSpot[] {
    void this.tick;
    const now = performance.now();
    const held = new Map<string, number>();
    const boxes = asks.map((a) => {
      const w = textWidth(a.text, a.size, a.weight) + 2;
      const h = a.size + 3;
      // Round a planet: straight out first, then a little either side of that, then inside.
      const turns = [0, 0.6, -0.6, Math.PI];
      let spots = a.spots ?? [...(a.away ? turns.map((k) => outward(a.box, a.away!, w, h, 5, k)) : []), ...around(a.box, w, h, 5)];
      const was = this.spots.get(a.id);
      const shift = this.shifts.get(a.id);
      if (was !== undefined && was < spots.length && shift && now - shift.at < HOLD_MS) {
        held.set(a.id, was);
        spots = [spots[was]!];
      }
      return { id: a.id, w, h, spots, priority: a.priority ?? 1, optional: a.optional ?? false };
    });
    // A label turning with a body round a planet goes back outside as soon as it's clear there, rather than keeping a spot inside.
    const turning = new Set(asks.filter((a) => a.away).map((a) => a.id));
    const placed = placeLabels(boxes, obstacles, { previous: new Map([...this.spots].filter(([id]) => !held.has(id) && !turning.has(id))) });
    const out: LabelSpot[] = [];
    for (const a of asks) {
      const found = placed.get(a.id);
      if (!found) continue;
      const p = held.has(a.id) ? { ...found, spot: held.get(a.id)! } : found;
      const cx = (a.box.l + a.box.r) / 2;
      const cy = (a.box.t + a.box.b) / 2;
      const off = { dx: p.x - cx, dy: p.y - cy };
      const before = this.offsets.get(a.id);
      if (before && this.spots.get(a.id) !== p.spot && !reducedMotion()) {
        const shift = this.shifts.get(a.id);
        const left = shift ? this.left(shift, now) : { dx: 0, dy: 0 };
        this.shifts.set(a.id, { dx: before.dx + left.dx - off.dx, dy: before.dy + left.dy - off.dy, at: now });
      }
      this.spots.set(a.id, p.spot);
      this.offsets.set(a.id, off);
      const shift = this.shifts.get(a.id);
      const rest = shift ? this.left(shift, now) : { dx: 0, dy: 0 };
      if (shift && rest.dx === 0 && rest.dy === 0) this.shifts.delete(a.id);
      out.push({ id: a.id, text: a.text, x: p.x + rest.dx, y: p.y + rest.dy, size: a.size, weight: a.weight ?? 600, hidden: p.hidden });
    }
    for (const id of [...this.offsets.keys()]) if (!asks.some((a) => a.id === id)) this.forget(id);
    if (this.shifts.size && !this.frame) this.frame = requestAnimationFrame(() => ((this.frame = 0), this.tick++));
    return out;
  }

  destroy(): void {
    cancelAnimationFrame(this.frame);
  }

  private left(s: Shift, now: number): { dx: number; dy: number } {
    const k = Math.min(1, (now - s.at) / GLIDE_MS);
    const e = 1 - (1 - k) ** 3;
    return k >= 1 ? { dx: 0, dy: 0 } : { dx: s.dx * (1 - e), dy: s.dy * (1 - e) };
  }

  private forget(id: string): void {
    this.offsets.delete(id);
    this.spots.delete(id);
    this.shifts.delete(id);
  }
}
