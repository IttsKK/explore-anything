import { FACES, type Face, type Vec } from "../model/cube.ts";
import { lab } from "./lab.ts";
import type { Flat } from "./grid.ts";

/**
 * Names colours by working out the room first. A lamp tints everything, a window behind washes it
 * out, and a side turned away is darker, so one side's orange can look redder than another's red.
 * Every cube has the same six colours, so the light can be worked out from the cube itself.
 */
const PAINTS: Record<Face, Vec>[] = [
  // Bright plastic, as on speed cubes, then printed stickers.
  { U: [240, 240, 245], R: [250, 45, 60], F: [15, 205, 85], D: [225, 235, 65], L: [255, 112, 50], B: [5, 110, 215] },
  { U: [235, 235, 230], R: [185, 30, 40], F: [0, 150, 70], D: [245, 210, 25], L: [250, 100, 20], B: [0, 70, 170] },
  // Matte plastic as a laptop's camera softens it, measured from a real scan: blue is nearly teal.
  { U: [237, 239, 224], R: [209, 106, 89], F: [84, 170, 110], D: [235, 232, 143], L: [255, 148, 107], B: [91, 125, 126] },
];
const line = (v: number) => (v / 255) ** 2.2;
const unline = (v: number) => 255 * Math.min(1, Math.max(0, v)) ** (1 / 2.2);
const TINTS: Vec[] = [[0.9, 1, 1.2], [1, 1, 1], [1.06, 1, 0.8], [1.15, 1, 0.6], [1.25, 1, 0.42]];
/** A camera sets its own white, so light this yellow is seldom what's really there. It would make white squares of yellow ones. */
const RARE = 300;
const HAZES = [0, 0.006, 0.013, 0.022, 0.035, 0.055, 0.09];
const GAINS = Array.from({ length: 13 }, (_, i) => 0.09 * 1.26 ** i);

/** How each colour would look in one light, at each brightness. */
interface Light { tint: Vec; haze: number; rare: number; looks: Vec[][] }
const ALL: Light[] = PAINTS.flatMap((paint) => TINTS.flatMap((tint) => HAZES.map((haze) => ({
  tint, haze, rare: tint[2] < 0.5 ? RARE : 0,
  looks: GAINS.map((gain) => FACES.map((f) => lab(paint[f].map((v, c) => unline((line(v) * gain + haze) * tint[c]!)) as Vec))),
}))));
const far = (a: Vec, b: Vec) => 0.3 * (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
const MOST = 1500;

/**
 * How badly each colour fits each square of one side, in the light that explains that side best if these are its
 * colours. The camera changes its own white as it goes, so sides seen at different times aren't in the same light.
 */
export function relight(seen: (Vec | undefined)[], colours: number[]): Fits {
  let best = { cost: Infinity, looks: ALL[0]!.looks[0]! };
  for (const { looks } of ALL) for (const l of looks) {
    let cost = 0;
    for (let i = 0; i < seen.length && cost < best.cost; i++) if (seen[i]) cost += Math.min(MOST, far(seen[i]!, l[colours[i]!]!));
    if (cost < best.cost) best = { cost, looks: l };
  }
  return seen.map((c) => { if (!c) return [0, 0, 0, 0, 0, 0]; const d = best.looks.map((k) => Math.min(MOST, far(c, k))); const least = Math.min(...d); return d.map((v) => v - least); });
}

/**
 * Which side is which, and what colour its squares are, for every side seen so far at once. Yellow in white light and
 * white in yellow light look alike, so neither the light nor the colours can be settled first: every way the sides could
 * be named is tried, each in the light that suits it best, one light for all with each side its own brightness.
 * `odd` says how badly a naming goes against how the sides were seen to meet.
 */
export function judge(sides: (Vec | undefined)[][], odd: (is: number[]) => number): { is: number[]; fits: Fits[] } {
  const n = sides.length;
  // For each light, side and colour its middle could be: the least it can miss by, and at what brightness.
  const cost = ALL.map(({ looks }) => sides.map((side) => {
    const least = [9e9, 9e9, 9e9, 9e9, 9e9, 9e9];
    const at = [0, 0, 0, 0, 0, 0];
    looks.forEach((l, g) => {
      let sum = 0;
      side.forEach((c, i) => { if (!c || i === 4) return; let d = 900; for (const k of l) d = Math.min(d, far(c, k)); sum += d; });
      for (let f = 0; f < 6; f++) { const v = sum + (side[4] ? 4 * Math.min(MOST, far(side[4], l[f]!)) : 0); if (v < least[f]!) { least[f] = v; at[f] = g; } }
    });
    return { least, at };
  }));
  let best = { cost: Infinity, is: [] as number[], light: 0 };
  const walk = (is: number[]): void => {
    if (is.length < n) { for (let f = 0; f < 6; f++) if (!is.includes(f)) walk([...is, f]); return; }
    const extra = odd(is);
    if (extra >= best.cost) return;
    cost.forEach((c, light) => {
      let sum = extra + ALL[light]!.rare * n;
      for (let s = 0; s < n && sum < best.cost; s++) sum += c[s]!.least[is[s]!]!;
      if (sum < best.cost) best = { cost: sum, is, light };
    });
  };
  walk([]);
  const fits = sides.map((side, s) => { const l = ALL[best.light]!.looks[cost[best.light]![s]!.at[best.is[s]!]!]!; return side.map((c) => { if (!c) return [0, 0, 0, 0, 0, 0]; const d = l.map((k) => Math.min(MOST, far(c, k))); const least = Math.min(...d); return d.map((v) => v - least); }); });
  return { is: best.is, fits };
}

/** For each of nine squares, how badly each of the six colours fits it: 0 for the best. */
export type Fits = number[][];

export class Room {
  private cost = new Float64Array(ALL.length);
  private at = 0;

  /** Remembers the room from picture to picture, so a side of one colour is judged by what came before it. */
  name(flats: Flat[]): Fits[] {
    if (!flats.length) return [];
    const seen = flats.map((f) => f.colours.map((c) => lab(c)));
    const gains = flats.map(() => new Uint8Array(ALL.length));
    for (let l = 0; l < ALL.length; l++) {
      let sum = 0;
      flats.forEach((f, s) => {
        let best = Infinity;
        ALL[l]!.looks.forEach((looks, g) => {
          let n = 0;
          for (let i = 0; i < 9 && n < best; i++) if (f.clear[i]! >= 0.5) { let d = 900; for (const k of looks) d = Math.min(d, far(seen[s]![i]!, k)); n += d; }
          if (n < best) { best = n; gains[s]![l] = g; }
        });
        sum += best + ALL[l]!.rare;
      });
      this.cost[l] = this.cost[l]! * 0.97 + sum;
    }
    this.cost.forEach((c, l) => { if (c < this.cost[this.at]!) this.at = l; });
    return flats.map((_, s) => {
      const looks = ALL[this.at]!.looks[gains[s]![this.at]!]!;
      return seen[s]!.map((c) => { const d = looks.map((k) => Math.min(MOST, far(c, k))); const least = Math.min(...d); return d.map((v) => v - least); });
    });
  }
  /** The light it settled on, for looking into a scan afterwards. */
  get now(): { tint: Vec; haze: number } { const { tint, haze } = ALL[this.at]!; return { tint, haze }; }
  reset(): void { this.cost.fill(0); this.at = 0; }
}
