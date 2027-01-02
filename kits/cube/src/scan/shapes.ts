import type { Tile } from "./tiles.ts";

/**
 * Squares of one colour with no line between them run together into one patch. A row of two or three is still four-sided;
 * a cross, an L or a T isn't. These are all the shapes joined squares can make on one side of a cube, and which one a patch is.
 */
interface Shape { cells: [number, number][]; has: boolean[]; mid: [number, number]; /** What undoes its spread: [xx, xy, yy]. */ undo: [number, number, number]; /** Its area for its spread, whatever slant it's seen at. */ area: number }

const root = (xx: number, xy: number, yy: number): [number, number, number] => {
  const r = Math.sqrt(xx * yy - xy * xy), t = Math.sqrt(xx + yy + 2 * r);
  return [(xx + r) / t, xy / t, (yy + r) / t];
};
const SHAPES: Shape[] = (() => {
  const out: Shape[] = [];
  const seen = new Set<string>();
  for (let bits = 1; bits < 512; bits++) {
    const cells = Array.from({ length: 9 }, (_, i) => i).filter((i) => bits & (1 << i)).map((i): [number, number] => [i % 3, (i / 3) | 0]);
    if (cells.length < 3) continue;
    const group = [cells[0]!];
    for (const g of group) for (const c of cells) if (!group.includes(c) && Math.abs(g[0] - c[0]) + Math.abs(g[1] - c[1]) === 1) group.push(c);
    if (group.length < cells.length) continue;
    const [w, h] = [0, 1].map((k) => Math.max(...cells.map((c) => c[k]!)) - Math.min(...cells.map((c) => c[k]!)) + 1);
    if (w! * h! === cells.length) continue; // Four-sided: found as it is.
    // The same shape moved along or turned a quarter is one shape.
    let turn = cells;
    const names = [0, 1, 2, 3].map(() => {
      turn = turn.map(([x, y]): [number, number] => [-y, x]);
      const [l, t] = [0, 1].map((k) => Math.min(...turn.map((c) => c[k]!)));
      return turn.map(([x, y]) => `${x - l!}${y - t!}`).sort().join();
    });
    if (names.some((n) => seen.has(n))) continue;
    seen.add(names[3]!);
    const n = cells.length;
    const mid = [0, 1].map((k) => cells.reduce((s, c) => s + c[k]!, 0) / n) as [number, number];
    const of = (a: 0 | 1, b: 0 | 1) => cells.reduce((s, c) => s + (c[a] - mid[a]) * (c[b] - mid[b]), 0) / n;
    const [xx, xy, yy] = [of(0, 0) + 1 / 12, of(0, 1), of(1, 1) + 1 / 12];
    const [p, q, s] = root(xx, xy, yy);
    const d = p * s - q * q;
    out.push({ cells, has: Array.from({ length: 9 }, (_, i) => Boolean(bits & (1 << i))), mid, undo: [s / d, -q / d, p / d], area: n / d });
  }
  return out;
})();

/** Ways round to try first, then closer in on the best of them. */
const STEPS = 24;
const turned = (a: number) => [Math.cos(a), Math.sin(a)] as const;
const TURNS = Array.from({ length: STEPS }, (_, i) => turned((i * 2 * Math.PI) / STEPS));
/** A first try has every seventh point, and may be a little off. */
const ROUGH = 0.86;
/** How much of the patch has to be inside the shape. */
const INSIDE = 0.955;

/**
 * The squares in a patch, if it's one of those shapes at some slant. A shape's spread says how it has been stretched, all but a
 * turn, so only the turn is tried. `list` is the patch's pixels, `n` of them, with their middle and the square root of their spread.
 */
export function squaresIn(list: Int32Array, n: number, w: number, [mx, my]: [number, number], [p, q, s]: [number, number, number]): Tile[] {
  const det = p * s - q * q;
  const few = new Float64Array(300);
  let size = 0;
  for (let k = 0, by = Math.max(1, n / 140); k < n; k += by) {
    const i = list[Math.floor(k)]!;
    const [dx, dy] = [(i % w) - mx, ((i / w) | 0) - my];
    few[size++] = (s * dx - q * dy) / det;
    few[size++] = (p * dy - q * dx) / det;
  }
  let best: { shape: Shape; turn: readonly [number, number]; inside: number } | undefined;
  for (const shape of SHAPES) {
    const full = n / det / shape.area;
    if (full < 0.84 || full > 1.06) continue;
    // From the patch evened out to the shape's own squares: turned, then stretched back to the shape.
    const [a, b, c] = shape.undo;
    const d = a * c - b * b;
    const [A, B, C] = [c / d, -b / d, a / d];
    /** How much is inside it, turned this way, or 0 as soon as it can't be as much as asked. */
    const inside = ([co, si]: readonly [number, number], step: number, least: number) => {
      const all = Math.ceil(size / (2 * step));
      let out = 0;
      for (let k = 0; k < size; k += 2 * step) {
        const [u, v] = [co * few[k]! + si * few[k + 1]!, co * few[k + 1]! - si * few[k]!];
        const i = Math.round(A * u + B * v + shape.mid[0]);
        const j = Math.round(B * u + C * v + shape.mid[1]);
        if ((i < 0 || j < 0 || i > 2 || j > 2 || !shape.has[j * 3 + i]) && ++out > all * (1 - least)) return 0;
      }
      return 1 - out / all;
    };
    for (let i = 0; i < STEPS; i++) {
      if (!inside(TURNS[i]!, 7, ROUGH)) continue;
      for (const by of [-0.4, -0.2, 0, 0.2, 0.4]) {
        const turn = turned(((i + by) * 2 * Math.PI) / STEPS);
        const got = inside(turn, 1, Math.max(INSIDE, best?.inside ?? 0));
        if (got > (best?.inside ?? 0)) best = { shape, turn, inside: got };
      }
    }
  }
  if (!best) return [];
  const { shape: { cells, mid, undo: [a, b, c] }, turn: [co, si] } = best;
  // One square along and one down, in the picture.
  const way = (x: number, y: number): [number, number] => {
    const [u, v] = [a * x + b * y, b * x + c * y];
    const [e, f] = [co * u - si * v, si * u + co * v];
    return [p * e + q * f, q * e + s * f];
  };
  const [over, down] = [way(1, 0), way(0, 1)];
  const [l, m] = [Math.hypot(...over), Math.hypot(...down)];
  if (Math.min(l, m) < 4 || Math.max(l, m) / Math.min(l, m) > 3.6 || Math.abs(over[0] * down[1] - over[1] * down[0]) < 0.35 * l * m) return [];
  return cells.map(([x, y]) => {
    const [dx, dy] = way(x - mid[0], y - mid[1]);
    return { x: mx + dx, y: my + dy, a: [over[0] * 0.93, over[1] * 0.93], b: [down[0] * 0.93, down[1] * 0.93], part: true };
  });
}
