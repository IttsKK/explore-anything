import { type Flat, type Map3, readSide, sits } from "./grid.ts";
import { Frame } from "./frame.ts";
import type { Picture } from "./picture.ts";
import { at } from "./grid.ts";
import { dot, facing, like, mapOf, onto, outOf, OUTS, plus, poseOf, seen, settle, sideAxes, type Lens, type Out, type Point, type Pose, type V3 } from "./pose.ts";
import { alike, spotOf, type Place } from "./memory.ts";
import type { Tile } from "./tiles.ts";

/** One side of the cube being followed. */
export interface HeldSide {
  /** Which of the cube's own directions it's on, as a place in OUTS. It stays the same however the cube turns. */
  out: number;
  flat: Flat;
  /** Its across and down as it's seen now, counted along the cube's own directions. */
  x: V3; y: V3;
}
/** The cube as it's held now. */
export interface Held { pose: Pose; lens: Lens; /** Goes up when the cube was lost and found, so directions from before mean nothing. */ run: number; looks: number; sides: HeldSide[]; /** Places in the picture where the room only looks like a cube. */ room: Place[] }

/** How long webcam lenses are, for how much of the picture is looked at. Measured on real scans; a fifth either way hardly matters. */
const LENS = 1.8;
/** How long it may be out of sight and still be taken for the same way up. */
const LOST = 420;
/** Turned further than this between two looks, it could be any way up. */
const FAR = 0.62;
/** And after a blink, this: in that time a quick turn passes the half way where the nearest way up is the wrong one. */
const FAR_LATER = 0.3;
const BLINK = 140;
/** Squares smaller than this, in pixels, are too far off to read. */
const SMALL = 15;

interface Try { pose: Pose; score: number; cells: Map<number, Map<number, Tile>>; most: number }
const toward = (p: Pose, o: Out) => facing(p, o) > 0.16;
const near = (v: V3): V3 => v.map((k) => Math.round(k) + 0) as V3;

/**
 * Follows one cube from picture to picture. Sides aren't found one by one: they're all part of a cube that is
 * somewhere, held some way, so where one is says where the rest are, and a turn can be followed as it happens.
 */
export class Tracker {
  private pose: Pose | undefined;
  private when = -1e9;
  private run = 0;
  private looks = 0;
  /** Things in the room that look like a side of a cube: a poster, a shelf. They stay where they are. */
  private room: (Place & { n: number })[] = [];

  follow(pic: Picture, tiles: Tile[], flats: Flat[], scale: number, now: number): Held | undefined {
    const lens = { f: LENS * Math.min(pic.width, pic.height), x: pic.width / 2, y: pic.height / 2 };
    const small = { f: lens.f / scale, x: lens.x / scale, y: lens.y / scale };
    const was = this.pose && now - this.when < LOST ? this.pose : undefined;
    const frame = new Frame(pic, scale);
    const tries: (Try & { old: boolean })[] = [];
    if (was) { const t = this.fit(was, small, tiles, was, frame); if (t) tries.push({ ...t, score: t.score + 1.5, old: true }); }
    for (const f of flats) {
      if (this.furniture(f.map) || spotOf(f.map).size < SMALL) continue;
      let pose = poseOf(f.map, lens);
      if (!pose) continue;
      // Another side found beside it says which way it leans far better than it can by itself.
      const points: Point[] = flats.flatMap((g) => onto(pose!, lens, g.map, 0.9)?.points ?? []);
      if (points.length > 9) pose = settle(pose, lens, points);
      const t = this.fit(pose, small, tiles, undefined);
      if (t) tries.push({ ...t, old: false });
    }
    const best = tries.sort((a, b) => b.score - a.score)[0];
    if (!best) return undefined;
    let pose = best.pose;
    let same = best.old;
    if (was && !same) { const l = like(pose, was); if (l.angle < (now - this.when < BLINK ? FAR : FAR_LATER)) { same = true; pose = l.pose; } }
    if (!same) { this.run++; this.looks = 0; }
    this.looks++;
    this.pose = pose;
    this.when = now;
    this.notice(flats, pose, lens);
    const sides: HeldSide[] = [];
    OUTS.forEach((o, out) => {
      if (!toward(pose, o)) return;
      // Found under the names its directions had before they were matched to the last look.
      const old = OUTS.findIndex((q) => dot(outOf(best.pose, q), outOf(pose, o)) > 0.9);
      const cells = best.cells.get(old);
      if (!cells || cells.size < 3) return;
      const flat = readSide(pic, mapOf(pose, lens, o), cells, frame.solid(mapOf(pose, small, o)));
      const [x, y] = sideAxes(pose, o).map((v) => near(pose.axes.map((a) => dot(a, v)) as V3));
      sides.push({ out, flat, x: x!, y: y! });
    });
    return { pose, lens, run: this.run, looks: this.looks, sides, room: this.room.filter((r) => r.n > 1) };
  }

  /** Slides the cube onto the patches that could be its squares, and says how many are. */
  private fit(from: Pose, lens: Lens, tiles: Tile[], was: Pose | undefined, frame?: Frame): Try | undefined {
    let pose = from;
    let cells = new Map<number, Map<number, Tile>>();
    let [score, most] = [0, 0];
    for (let round = 0; round < 4; round++) {
      const slack = round ? 0.26 : 0.42;
      const points: Point[] = [];
      [cells, score, most] = [new Map(), 0, 0];
      const r = (2.8 * lens.f) / pose.mid[2];
      const [mx, my] = seen(pose, lens, pose.mid);
      const about = tiles.filter((t) => Math.abs(t.x - mx) < r && Math.abs(t.y - my) < r);
      OUTS.forEach((o, out) => {
        if (!toward(pose, o)) return;
        const map = mapOf(pose, lens, o);
        const [x, y] = sideAxes(pose, o).map((v) => near(pose.axes.map((a) => dot(a, v)) as V3)) as [V3, V3];
        const found = new Map<number, Tile>();
        let sum = 0;
        for (const v of [-1, 0, 1]) for (const u of [-1, 0, 1]) {
          const hit = closest(map, u, v, about, slack);
          if (!hit) continue;
          found.set((u + 8) * 32 + v + 8, hit.t);
          sum += (hit.t.part ? 0.7 : 1) * (1 - hit.off * 1.6);
          const on: V3 = [0, 0, 0];
          on[o[0]] = o[1] * 1.5;
          points.push({ on: plus(plus(on, x, u), y, v), x: hit.t.x, y: hit.t.y, w: hit.t.part ? 0.5 : 1 });
        }
        cells.set(out, found);
        most = Math.max(most, found.size);
        if (found.size > 2) score += sum;
      });
      if (points.length < 4) return undefined;
      if (round < 3) pose = settle(pose, lens, points, was, 2);
    }
    // Squares of one colour can run together into no shape at all. Where the cube was a moment ago, each only has to look like a square.
    if (frame && !(most > 4 && score > 3.6)) OUTS.forEach((o, out) => {
      const found = cells.get(out);
      if (!found || found.size < 3) return;
      const even = frame.solid(mapOf(pose, lens, o)).filter((ok, i) => ok && !found.has(((i % 3) - 1 + 8) * 32 + Math.floor(i / 3) - 1 + 8)).length;
      most = Math.max(most, found.size + even);
      score += even * 0.5;
    });
    return most > 4 && score > 3.6 ? { pose, score, cells, most } : undefined;
  }

  /** A side-like thing well away from the cube is part of the room, if it stays there. */
  private notice(flats: Flat[], pose: Pose, lens: Lens): void {
    const [x, y] = seen(pose, lens, pose.mid);
    const size = lens.f / pose.mid[2];
    for (const { map } of flats) {
      if (Math.hypot(map[2]! - x, map[5]! - y) < size * 3.4) continue;
      const old = this.room.find((r) => alike(r, spotOf(map)));
      if (old) old.n++; else this.room.push({ ...spotOf(map), n: 1 });
    }
    if (this.room.length > 40) this.room = this.room.filter((r) => r.n > 1).slice(-30);
  }
  private furniture(map: Map3): boolean { return this.room.some((r) => r.n > 1 && alike(r, spotOf(map))); }
}
/** The patch nearest to where a square should be, if it could be that square. */
function closest(m: Map3, u: number, v: number, tiles: Tile[], slack: number): { t: Tile; off: number } | undefined {
  const p = at(m, u, v);
  const [r, l, d, a] = [at(m, u + 0.5, v), at(m, u - 0.5, v), at(m, u, v + 0.5), at(m, u, v - 0.5)];
  const [ax, by] = [[r[0] - l[0], r[1] - l[1]], [d[0] - a[0], d[1] - a[1]]] as [[number, number], [number, number]];
  const area = ax[0] * by[1] - ax[1] * by[0];
  if (area <= 0) return undefined;
  let best: { t: Tile; off: number } | undefined;
  for (const t of tiles) {
    const [dx, dy] = [t.x - p[0], t.y - p[1]];
    const off = Math.hypot((dx * by[1] - dy * by[0]) / area, (ax[0] * dy - ax[1] * dx) / area) + (t.part ? 0.04 : 0);
    if (off < slack && off < (best?.off ?? 9) && sits(t, ax, by)) best = { t, off };
  }
  return best;
}
