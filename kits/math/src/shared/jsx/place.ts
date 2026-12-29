import type JXG from "jsxgraph";

export interface XY {
  x: number;
  y: number;
}

type Fn = () => number;

/** Pixels to user units on this board (x and y can differ when axes aren't equal). */
const unitsX = (board: JXG.Board, px: number) => px / board.unitX;
const unitsY = (board: JXG.Board, px: number) => px / board.unitY;

const norm = (v: XY): XY => {
  const l = Math.hypot(v.x, v.y);
  return l > 1e-9 ? { x: v.x / l, y: v.y / l } : { x: 0.7, y: 0.7 };
};

type Size = () => [number, number];

/**
 * A spot `px` pixels from `at` in a direction given in pixels (y up). Given a
 * label's size, the gap is to the label's near edge, not its centre.
 */
export function toward(board: JXG.Board, at: () => XY, dir: () => XY, px: number, size?: Size): [Fn, Fn] {
  const d = () => norm(dir());
  const reach = () => {
    if (!size) return px;
    const [w, h] = size();
    const u = d();
    return px + Math.min(Math.abs(u.x) > 1e-9 ? w / 2 / Math.abs(u.x) : Infinity, Math.abs(u.y) > 1e-9 ? h / 2 / Math.abs(u.y) : Infinity);
  };
  return [() => at().x + d().x * unitsX(board, reach()), () => at().y + d().y * unitsY(board, reach())];
}

/** Eight directions around a point, starting from `first` (in pixels, y up) and turning both ways from it. */
export function compass(first: XY): XY[] {
  const a = Math.atan2(first.y, first.x);
  return [0, 1, -1, 2, -2, 3, -3, 4].map((k) => ({ x: Math.cos(a + (k * Math.PI) / 4), y: Math.sin(a + (k * Math.PI) / 4) }));
}

/** How far every label keeps from the board's edges, in pixels. */
export const EDGE = 4;

const clamp = (v: number, lo: number, hi: number) => (lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, v)));

/** Moves a label's centre (board units) just enough that its box, `size` in pixels, stays on the board. */
export function inside(board: JXG.Board, x: number, y: number, [w, h]: [number, number], pad = EDGE): [number, number] {
  const [left, top, right, bottom] = board.getBoundingBox();
  const hw = (w / 2 + pad) / board.unitX;
  const hh = (h / 2 + pad) / board.unitY;
  return [clamp(x, left + hw, right - hw), clamp(y, bottom + hh, top - hh)];
}

/**
 * A centred label at (x, y) that never leaves the board: near an edge it slides
 * back in by its own measured size, so it's never clipped. Pass a function to
 * place it using that size (e.g. `(size) => awayFrom(..., size)`).
 */
export function textInside(board: JXG.Board, at: [Fn, Fn] | ((size: Size) => [Fn, Fn]), content: string | (() => string), attrs: Record<string, unknown>): JXG.Text {
  let text: JXG.Text | undefined;
  // JSXGraph measures each rendered label; its typings leave the field out.
  const size = (): [number, number] => (text as unknown as { size?: [number, number] } | undefined)?.size ?? [0, 0];
  const [x, y] = typeof at === "function" ? at(size) : at;
  text = board.create("text", [() => inside(board, x(), y(), size())[0], () => inside(board, x(), y(), size())[1], content], { ...attrs, anchorX: "middle", anchorY: "middle" }) as JXG.Text;
  return text;
}

/**
 * Beside a line through `at` whose unit normal (in pixels, y up) is `normal`:
 * far enough out that a label's whole box clears the line, not just its centre.
 */
export function besideLine(board: JXG.Board, at: () => XY, normal: () => XY, px: number, size: Size): [Fn, Fn] {
  const reach = () => {
    const [w, h] = size();
    const n = normal();
    return px + (Math.abs(n.x) * w) / 2 + (Math.abs(n.y) * h) / 2;
  };
  return [() => at().x + normal().x * unitsX(board, reach()), () => at().y + normal().y * unitsY(board, reach())];
}
