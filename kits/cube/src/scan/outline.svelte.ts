import type { Face } from "../model/cube.ts";
import type { Map3 } from "./grid.ts";
import { blend, cross, dot, facing, mapOf, outOf, OUTS, plus, seen, times, unit, type Lens, type Pose, type V3 } from "./pose.ts";
import { QUARTERS } from "./memory.ts";
import type { Look } from "./reader.ts";

/** One side of the drawn cube. */
export interface Drawn { id: string; map: Map3; names: (Face | undefined)[]; done: boolean; shows: boolean }
/** The way to turn it: a line curving round the cube from the side that's wanted to the front, and the head at its end. */
export interface Arrow { line: [number, number][]; head: [number, number][]; /** How wide a square is here. */ size: number }

/** Looks running before anything is drawn. */
const STEADY = 3;
/** How long it may go unseen before it starts to fade, and before it's forgotten, in thousandths of a second. */
const BLINK = 450;
const GONE = 800;

interface Side { names: (Face | undefined)[]; done: boolean; at: number; looks: number; across: V3 }

/**
 * The outline over the camera picture. It's drawn from where the whole cube is, never side by side, so its sides
 * always join up. It moves smoothly, stays through a blink, and then fades once.
 */
export class Outline {
  sides = $state.raw<Drawn[]>([]);
  arrow = $state.raw<Arrow | undefined>();
  away = $state(false);
  private pose: Pose | undefined;
  private lens: Lens | undefined;
  private run = -1;
  private at = -1e9;
  private odd = 0;
  private had = new Map<number, Side>();

  /** True while there's a cube to see. */
  follow(look: Look, now: number, pointing: boolean): boolean {
    const { held } = look;
    if (held && held.sides.length) {
      if (held.run !== this.run) { this.had.clear(); this.run = held.run; if (now - this.at > BLINK) this.pose = undefined; }
      const near = this.pose && held.looks > 1;
      // One look that puts it well away from the last is a blur. Two, and it has really moved.
      const [p, q] = [this.pose ?? held.pose, held.pose].map((v) => seen(v, held.lens, v.mid));
      this.odd = near && Math.hypot(p![0] - q![0], p![1] - q![1]) * held.pose.mid[2] > held.lens.f * 0.8 ? this.odd + 1 : 0;
      if (this.odd !== 1) this.pose = near ? blend(this.pose!, held.pose, this.odd ? 0.85 : 0.6) : held.pose;
      this.lens = held.lens;
      this.at = now;
      held.sides.forEach((s, i) => {
        const shown = look.shown[i]!;
        const old = this.had.get(s.out);
        if (!shown.face) { if (old) old.at = now; return; }
        // Kept the one way round for good, so the dots stay on their squares however it turns.
        const across = old?.across ?? s.x;
        const turns = [s.x, times(s.y, -1), times(s.x, -1), s.y].findIndex((w) => dot(w, across) > 0.5);
        this.had.set(s.out, { names: QUARTERS[Math.max(0, turns)]!.map((i) => shown.names[i]), done: shown.done, at: now, looks: (old?.looks ?? 0) + 1, across });
      });
    }
    this.draw(now);
    this.arrow = pointing && look.aim && this.pose && this.sides.length && !this.away ? arc(this.pose, this.lens!, look.aim) : undefined;
    return Boolean(held?.sides.length);
  }
  private draw(now: number): void {
    const [pose, lens] = [this.pose, this.lens];
    if (!pose || !lens || now - this.at > GONE) { this.sides = []; this.pose = undefined; return; }
    this.away = now - this.at > BLINK;
    this.sides = [...this.had].flatMap(([out, s]) => {
      const o = OUTS[out]!;
      if (s.looks < STEADY || facing(pose, o) < 0.03) return [];
      const across = pose.axes.reduce<V3>((v, a, k) => plus(v, a, s.across[k]!), [0, 0, 0]);
      const down = cross(times(outOf(pose, o), -1), across);
      return [{ id: `${this.run} ${out}`, map: mapOf(pose, lens, o, [across, down]), names: s.names, done: s.done, shows: now - s.at < GONE }];
    });
  }
  clear(): void { [this.pose, this.sides, this.arrow] = [undefined, [], undefined]; this.had.clear(); }
}

/** Round the outside of the cube, a little to one side so its curve shows. Nothing once the side is nearly in front. */
export function arc(p: Pose, l: Lens, aim: V3): Arrow | undefined {
  const eye = times(unit(p.mid), -1);
  const off = Math.acos(Math.max(-1, Math.min(1, dot(aim, eye))));
  if (off < 0.5) return undefined;
  const side = unit(plus(aim, eye, -dot(aim, eye)));
  // Bowed downwards for a turn, so it reads as passing in front: over the top it looks like it goes round behind. To one side for a tip.
  let up = cross(side, eye);
  if (Math.abs(up[1]) > Math.abs(up[0]) ? up[1] < 0 : up[0] > 0) up = times(up, -1);
  const on = (a: number, r = 2.45): V3 => plus(plus(plus(p.mid, eye, Math.cos(a) * r * 0.92), up, Math.cos(a) * r * 0.42), side, Math.sin(a) * r);
  const [from, to] = [Math.min(off + 0.2, 1.8), 0.12];
  const size = l.f / p.mid[2];
  const line = Array.from({ length: 25 }, (_, i) => seen(p, l, on(from + ((to - from) * i) / 24)));
  // The head lies flat to the picture, along the way the line is going.
  const [a, b] = [line[20]!, line[24]!];
  const k = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const [u, v] = [(b[0] - a[0]) / k, (b[1] - a[1]) / k];
  const h = size * 0.62;
  return { line, size, head: [[b[0] - u * h * 0.2 - v * h, b[1] - v * h * 0.2 + u * h], [b[0] + u * h * 1.2, b[1] + v * h * 1.2], [b[0] - u * h * 0.2 + v * h, b[1] - v * h * 0.2 - u * h]] };
}
