import { at, type Map3 } from "./grid.ts";
import type { Picture } from "./picture.ts";

const AROUND = [-1, 0, 1];
/** Which edges of a side a square is on: the way out from it. */
const OUT = AROUND.flatMap((y) => AROUND.map((x) => ([[x, 0], [0, y]] as [number, number][]).filter(([a, b]) => a || b)));

/**
 * Checks a side against the picture itself, for cubes with no line between squares: each square should
 * be one even colour, and the colour should change where the side ends.
 */
export class Frame {
  private pic: Picture;
  private scale: number;
  constructor(pic: Picture, scale: number) { this.pic = pic; this.scale = scale; }

  private colour(m: Map3, x: number, y: number): [number, number, number] | undefined {
    const [u, v] = at(m, x, y).map((k) => Math.round(k * this.scale)) as [number, number];
    if (u < 0 || v < 0 || u >= this.pic.width || v >= this.pic.height) return undefined;
    const k = (v * this.pic.width + u) * 4;
    return [this.pic.data[k]!, this.pic.data[k + 1]!, this.pic.data[k + 2]!];
  }
  /** How even a square is, 0 to 1. */
  private even(m: Map3, x: number, y: number): number {
    const got = [];
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) got.push(this.colour(m, x + i * 0.16, y + j * 0.16));
    const all = got.filter((g) => g !== undefined);
    if (all.length < 25) return 0;
    const mid = [0, 1, 2].map((c) => all.map((g) => g[c]!).sort((p, q) => p - q)[12]!);
    const soft = 14 + 0.1 * Math.max(...mid);
    return all.filter((g) => Math.abs(g[0] - mid[0]!) + Math.abs(g[1] - mid[1]!) + Math.abs(g[2] - mid[2]!) < soft * 1.6).length / 25;
  }
  /** Whether the colour changes across a square's outer edge. */
  private ends(m: Map3, x: number, y: number, [dx, dy]: [number, number]): boolean {
    let n = 0;
    for (const s of [-0.24, 0, 0.24]) {
      const [a, b] = [0.3, 0.74].map((d) => this.colour(m, x + dx * d + dy * s, y + dy * d + dx * s));
      if (!a || !b) continue;
      const gap = Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
      if (gap > 16 + 0.14 * Math.max(...a, ...b)) n++;
    }
    return n > 1;
  }
  /** How well a three by three fits with its middle at (i, j): `has` says which squares were found by their outline. */
  fits(m: Map3, i: number, j: number, has: (x: number, y: number) => boolean): { score: number; whole: boolean } {
    let [ends, rough] = [0, 0];
    AROUND.forEach((y, r) => AROUND.forEach((x, c) => {
      for (const out of OUT[r * 3 + c]!) if (this.ends(m, i + x, j + y, out)) ends++;
      if (!has(x, y) && this.even(m, i + x, j + y) < 0.84) rough++;
    }));
    return { score: ends * 0.5 - rough * 1.2, whole: ends > 8 && rough < 2 };
  }
  /** The squares that are one even colour, right out to where the side ends. */
  solid(m: Map3): boolean[] {
    return AROUND.flatMap((y, r) => AROUND.map((x, c) => this.even(m, x, y) > 0.9 && OUT[r * 3 + c]!.every((out) => this.ends(m, x, y, out))));
  }
}
