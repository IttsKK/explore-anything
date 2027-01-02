import { squaresIn } from "./shapes.ts";

/** A patch of one colour that could be a square seen at a slant: its middle, and its two sides, in half-size pixels. */
export interface Tile { x: number; y: number; a: [number, number]; b: [number, number]; /** A share of a longer patch: neighbours of one colour with no line between them. */ part?: true }

const SMALLEST = 22;
/** Patches of one flat colour with four straight-ish sides. */
export function tiles(small: Float32Array, w: number, h: number): Tile[] {
  const out: Tile[] = [];
  const list = new Int32Array(w * h);
  const largest = w * h * 0.12;
  /** Up to eight squares in one. */
  const joined = w * h * 0.3;
  /** Patches looked at for joined squares already: most come out the same both times. */
  const tried: number[][] = [];
  // Strict first, for tiles that meet with only a hairline between; then forgiving, for uneven light.
  for (const [step, whole] of [[9, 26], [17, 46]] as const) {
    const taken = new Uint8Array(w * h);
    for (let start = 0; start < w * h; start++) {
      if (taken[start]) continue;
      let [n, r, g, b] = [1, small[start * 3]!, small[start * 3 + 1]!, small[start * 3 + 2]!];
      list[0] = start; taken[start] = 1;
      let [sx, sy, sxx, sxy, syy] = [0, 0, 0, 0, 0];
      let edge = false;
      for (let k = 0; k < n; k++) {
        const i = list[k]!;
        const x = i % w;
        const y = (i / w) | 0;
        sx += x; sy += y; sxx += x * x; sxy += x * y; syy += y * y;
        if (!x || !y || x === w - 1 || y === h - 1) { edge = true; continue; }
        const o = i * 3;
        for (const j of [i - 1, i + 1, i - w, i + w]) {
          if (taken[j]) continue;
          const q = j * 3;
          const [jr, jg, jb] = [small[q]!, small[q + 1]!, small[q + 2]!];
          if (Math.abs(jr - small[o]!) + Math.abs(jg - small[o + 1]!) + Math.abs(jb - small[o + 2]!) > step) continue;
          if (Math.abs(jr - r / n) + Math.abs(jg - g / n) + Math.abs(jb - b / n) > whole) continue;
          taken[j] = 1; list[n++] = j; r += jr; g += jg; b += jb;
        }
      }
      if (edge || n < SMALLEST || n > joined) continue;
      const [mx, my] = [sx / n, sy / n];
      const [cxx, cxy, cyy] = [sxx / n - mx * mx + 0.08, sxy / n - mx * my, syy / n - my * my + 0.08];
      const root = Math.sqrt(Math.max(1e-6, cxx * cyy - cxy * cxy));
      const t = Math.sqrt(cxx + cyy + 2 * root);
      // The square root of its spread: maps a level square's spread onto this patch's.
      const [p, q, s] = [(cxx + root) / t, cxy / t, (cyy + root) / t];
      // A filled patch covers what its spread says it should; an L, a ring or a ragged one doesn't.
      // Long thin ones and specks are never several squares.
      const odd = () => { if (n < SMALLEST * 7 || cxx + cyy > 9 * root || tried.some(([x, y, m]) => Math.abs(x! - mx) < 1 && Math.abs(y! - my) < 1 && Math.abs(m! / n - 1) < 0.04)) return; tried.push([mx, my, n]); out.push(...squaresIn(list, n, w, [mx, my], [p, q, s])); };
      if (n / (12 * root) < 0.8 || n > largest) { odd(); continue; }
      let [best, turn] = [9, 0];
      for (let d = 0; d < 12; d++) {
        const [c, z] = [Math.cos((d * Math.PI) / 24), Math.sin((d * Math.PI) / 24)];
        let far = 0;
        for (let k = 0; k < n; k++) {
          const [dx, dy] = [(list[k]! % w) - mx, ((list[k]! / w) | 0) - my];
          const [u, v] = [(s * dx - q * dy) / root, (p * dy - q * dx) / root];
          far = Math.max(far, Math.abs(c * u + z * v), Math.abs(c * v - z * u));
          if (far >= best) break;
        }
        if (far < best) [best, turn] = [far, d];
      }
      if (best > 1.95) odd();
      // A square reaches 1.73 of its spread; round and three-cornered ones reach further.
      if (best > 2.25) continue;
      const [c, z] = [Math.cos((turn * Math.PI) / 24), Math.sin((turn * Math.PI) / 24)];
      const side = Math.sqrt(12);
      const tile: Tile = { x: mx, y: my, a: [side * (p * c + q * z), side * (q * c + s * z)], b: [side * (q * c - p * z), side * (s * c - q * z)] };
      out.push(tile);
      shares(tile, out);
    }
  }
  return out;
}

/** Some cubes have no line between squares, so two or three of one colour make one long patch: its squares, as they'd be. */
function shares(t: Tile, out: Tile[]): void {
  const [a, b] = [Math.hypot(...t.a), Math.hypot(...t.b)];
  const [long, short] = a > b ? [t.a, t.b] : [t.b, t.a];
  const ratio = Math.max(a, b) / Math.min(a, b);
  for (const [n, least, most] of [[2, 1.45, 3], [3, 2.3, 4.4]] as const) {
    if (ratio < least || ratio > most) continue;
    for (let i = 0; i < n; i++) {
      const k = (i - (n - 1) / 2) / n;
      out.push({ x: t.x + long[0] * k, y: t.y + long[1] * k, a: [(long[0] / n) * 0.93, (long[1] / n) * 0.93], b: short, part: true });
    }
  }
}
