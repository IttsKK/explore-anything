import type { Hue, Rect } from "@explore/kit-core";
import { cellAt, colNumber, markOf, numberEvery, rowNumber, symbols, wholeShown, type Addressing } from "./grid.ts";
import type { GridShape } from "./kinds.ts";
import { apply, flipped, scaleOf, type Mat, type XY } from "./matrix.ts";
import { colourClass, type TONES } from "./fields.ts";

/**
 * A grid on screen. Cells are drawn as one path per symbol and tone, never one element
 * per cell, so a 40 × 40 grid stays smooth while a count plays through it.
 */

type ToneName = (typeof TONES)[number];

export interface GridDraw {
  /** Top-left corner in px, and one cell's side. */
  x: number;
  y: number;
  cell: number;
  rows: number;
  cols: number;
  box: Rect;
  /** The grid's edge, drawn in the axis tone. */
  outline: string;
  /** The lines between cells, lighter than the edge (as a plot's grid is lighter than its axes). */
  lines: string;
  /** Cells too small for full-strength inner lines: they'd turn the grid into a mesh. */
  dense: boolean;
  checker: string;
  /** Done cells, tinted (when the grid has `shown`). */
  done: string;
  /** The newest done cell, while a count is under way. */
  newest: { x: number; y: number; i: number } | undefined;
  shown: number | undefined;
  /** colour: the class that sets --tone (t-<tone> or hue-<hue>); real: a hue, so a filled cell is filled solid. */
  marks: { key: string; mark: string; colour: string; real: boolean; d: string }[];
  letters: { key: string; x: number; y: number; text: string; colour: string; size: number }[];
  numbers: { key: string; x: number; y: number; text: string; anchor: "start" | "middle" | "end" }[];
  addressing: Addressing;
}

/** Below this, cell symbols are left out; letters need a little more. */
const MIN_MARK = 10;
/** Below this cell size the inner lines fade further, so a picture of many cells reads as a picture. */
const DENSE = 14;
const f = (n: number) => (Math.round(n * 100) / 100).toString();

export function drawGrid(g: GridShape, m: Mat, style: { tone: ToneName; hue?: Hue | undefined }): GridDraw {
  const a: Addressing = { rows: g.rows, cols: g.cols, from: g.from ?? "top-left", snake: Boolean(g.snake) };
  const cell = Math.abs(g.cell) * scaleOf(m);
  // The grid's top-left on screen: with yUp its y is the bottom edge.
  const corner = apply(m, g.x, flipped(m) ? g.y + g.rows * g.cell : g.y);
  const { x, y } = corner;
  const w = g.cols * cell;
  const h = g.rows * cell;
  const box = { l: x, t: y, r: x + w, b: y + h };
  const at = (r: number, c: number): XY => ({ x: x + c * cell, y: y + r * cell });

  const outline = `M${f(x)},${f(y)}h${f(w)}v${f(h)}h${f(-w)}Z`;
  let lines = "";
  for (let c = 1; c < g.cols; c++) lines += `M${f(x + c * cell)},${f(y)}v${f(h)}`;
  for (let r = 1; r < g.rows; r++) lines += `M${f(x)},${f(y + r * cell)}h${f(w)}`;

  const square = (p: XY, inset = 0) => `M${f(p.x + inset)},${f(p.y + inset)}h${f(cell - 2 * inset)}v${f(cell - 2 * inset)}h${f(-(cell - 2 * inset))}Z`;
  let checker = "";
  if (g.checker) for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) if ((rowNumber(a, r) + colNumber(a, c)) % 2 === 0) checker += square(at(r, c));

  const total = g.rows * g.cols;
  const shown = wholeShown(g.shown, total);
  let done = "";
  let newest: GridDraw["newest"];
  if (shown !== undefined) {
    for (let i = 0; i < shown; i++) {
      const { r, c } = cellAt(a, i);
      done += square(at(r, c));
    }
    if (shown > 0 && shown < total) {
      const { r, c } = cellAt(a, shown - 1);
      newest = { ...at(r, c), i: shown - 1 };
    }
  }

  const marks = new Map<string, GridDraw["marks"][number]>();
  const letters: GridDraw["letters"] = [];
  const letterSize = Math.min(16, cell * 0.55);
  if (cell >= MIN_MARK) {
    const grid = symbols(g);
    grid.forEach((row, r) =>
      row.forEach((ch, c) => {
        const entry = markOf(g, ch);
        const hue = entry.hue ?? (entry.tone ? undefined : style.hue);
        const t = colourClass({ tone: entry.tone ?? style.tone, hue });
        const p = at(r, c);
        if (entry.mark === "none") return;
        if (entry.mark === "letter") {
          if (letterSize >= 11) letters.push({ key: `${r},${c}`, x: p.x + cell / 2, y: p.y + cell / 2, text: entry.text ?? ch, colour: t, size: letterSize });
          return;
        }
        const k = `${entry.mark}|${t}`;
        const slot = marks.get(k) ?? { key: k, mark: entry.mark, colour: t, real: hue !== undefined, d: "" };
        slot.d += markPath(entry.mark, p, cell);
        marks.set(k, slot);
      }),
    );
  }

  const numbers: GridDraw["numbers"] = [];
  if (g.numbers && g.numbers !== "none") {
    const every = numberEvery(cell);
    const keep = (n: number, last: number) => n === 1 || n % every === 0 || (every === 1 && n === last);
    const right = a.from.endsWith("right");
    const bottom = a.from.startsWith("bottom");
    if (g.numbers === "rows" || g.numbers === "both")
      for (let r = 0; r < g.rows; r++) {
        const n = rowNumber(a, r);
        if (keep(n, g.rows)) numbers.push({ key: `r${n}`, x: right ? x + w + 6 : x - 6, y: y + (r + 0.5) * cell, text: String(n), anchor: right ? "start" : "end" });
      }
    if (g.numbers === "cols" || g.numbers === "both")
      for (let c = 0; c < g.cols; c++) {
        const n = colNumber(a, c);
        if (keep(n, g.cols)) numbers.push({ key: `c${n}`, x: x + (c + 0.5) * cell, y: bottom ? y + h + 10 : y - 10, text: String(n), anchor: "middle" });
      }
  }

  return { x, y, cell, rows: g.rows, cols: g.cols, box, outline, lines, dense: cell < DENSE, checker, done, newest, shown, marks: [...marks.values()], letters, numbers, addressing: a };
}

function markPath(mark: string, p: XY, s: number): string {
  const cx = p.x + s / 2;
  const cy = p.y + s / 2;
  const i = s * 0.28;
  switch (mark) {
    case "dot": {
      const r = s * 0.16;
      return `M${f(cx - r)},${f(cy)}a${f(r)},${f(r)},0,1,0,${f(2 * r)},0a${f(r)},${f(r)},0,1,0,${f(-2 * r)},0Z`;
    }
    case "ring": {
      const r = s * 0.26;
      return `M${f(cx - r)},${f(cy)}a${f(r)},${f(r)},0,1,0,${f(2 * r)},0a${f(r)},${f(r)},0,1,0,${f(-2 * r)},0Z`;
    }
    case "slash":
      return `M${f(p.x + i)},${f(p.y + s - i)}L${f(p.x + s - i)},${f(p.y + i)}`;
    case "backslash":
      return `M${f(p.x + i)},${f(p.y + i)}L${f(p.x + s - i)},${f(p.y + s - i)}`;
    case "cross":
      return `M${f(p.x + i)},${f(p.y + i)}L${f(p.x + s - i)},${f(p.y + s - i)}M${f(p.x + i)},${f(p.y + s - i)}L${f(p.x + s - i)},${f(p.y + i)}`;
    case "fill":
      return `M${f(p.x)},${f(p.y)}h${f(s)}v${f(s)}h${f(-s)}Z`;
    default:
      return "";
  }
}

/** The band over row n or column m (1-based from the corner, may be fractional while gliding), in px. */
export function band(gd: GridDraw, kind: "row" | "col", n: number): Rect {
  const a = gd.addressing;
  const top = a.from.startsWith("top");
  const left = a.from.endsWith("left");
  if (kind === "row") {
    const r = top ? n - 1 : a.rows - n;
    return { l: gd.x, t: gd.y + r * gd.cell, r: gd.x + a.cols * gd.cell, b: gd.y + (r + 1) * gd.cell };
  }
  const c = left ? n - 1 : a.cols - n;
  return { l: gd.x + c * gd.cell, t: gd.y, r: gd.x + (c + 1) * gd.cell, b: gd.y + a.rows * gd.cell };
}
