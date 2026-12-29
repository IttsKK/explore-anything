import { GRID_COLUMNS, type Region } from "@explore/protocol";

export interface LayoutItem {
  id: string;
  region: Region;
  minWidth: number;
}

export interface Box {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Layout {
  boxes: Box[];
  height: number;
  columns: number;
}

const GAP = 12;
const PAD = 14;
/** Less space above the first row: the window's header already separates it. */
const TOP = 4;
/**
 * Past this width the grid stops growing and centres, so components keep a comfortable size.
 * The stage's readouts and controls keep to the same width (StagePanel), so a full-screen
 * window doesn't stretch a slider far past the drawing it moves.
 */
export const MAX_INNER = 1080;
/** A lone picture that scales as a whole may go wider, when the window is tall enough to use it. */
const MAX_PICTURE = 1480;
export const pictureWidth = (height: number): number => Math.round(Math.min(MAX_PICTURE, Math.max(MAX_INNER, height * 1.8)));
/** A grid cell is 4:3, measured on the full 4-column grid. */
const CELL_ASPECT = 0.75;
/** How far rows may grow to fill a tall window. */
const MAX_STRETCH = 1.8;
/** Rows don't get shorter than this from width alone, so components keep legible text in narrow windows. */
const MIN_ROW = 120;
/** To fit a short window rather than scroll, rows may shrink this far. */
const FIT_ROW = 64;
/**
 * However many rows an item was given, it stays legible at this many rows' floor: a world placed
 * 5 rows tall is one drawing, not five things to read, and shouldn't scroll where 3 rows would fit.
 */
const FLOOR_ROWS = 3;

/** How short a row may get to fit the window: FIT_ROW, less when one item spans more than FLOOR_ROWS. */
function rowFloor(items: LayoutItem[]): number {
  const tallest = items.reduce((max, it) => Math.max(max, it.region.rows), 0);
  return tallest > FLOOR_ROWS ? (FIT_ROW * FLOOR_ROWS + GAP * (FLOOR_ROWS - tallest)) / tallest : FIT_ROW;
}

/**
 * The AI places items on a 4-column grid. Here that grid meets the real window:
 * at full width it's used as is; when an item would drop below its minimum
 * width, the layout reflows to 2 columns, then 1, keeping each item's shape.
 */
export interface Spacing {
  /** Space on each side and below. */
  pad: number;
  /** Space above the first row. */
  top: number;
  /** Where the grid stops growing, if not at MAX_INNER. */
  max?: number;
}

/** On its own the grid keeps clear of the window's edges; inside a panel that already pads, it doesn't. */
export const WINDOW_SPACING: Spacing = { pad: PAD, top: TOP };

export function layout(items: LayoutItem[], width: number, available = 0, spacing: Spacing = WINDOW_SPACING): Layout {
  const { pad, top, max = MAX_INNER } = spacing;
  const inner = Math.max(0, Math.min(max, width - pad * 2));
  const left = (width - inner) / 2;
  const colW = (n: number) => (inner - GAP * (n - 1)) / n;
  const unitH = fillRows(items, Math.max(MIN_ROW, colW(GRID_COLUMNS) * CELL_ASPECT), available, spacing);
  const shape = (r: Region) => (r.rows * unitH + (r.rows - 1) * GAP) / (r.cols * colW(GRID_COLUMNS) + (r.cols - 1) * GAP);

  const grid = items.map((it) => gridBox(it, colW(GRID_COLUMNS), unitH, left + centring(it, items, colW(GRID_COLUMNS)), top));
  if (grid.every((b, i) => b.w >= items[i]!.minWidth)) return settle({ boxes: grid, height: bottom(grid, pad), columns: GRID_COLUMNS }, available);

  const twoFits = items.every((it) => spanWidth(it.region.cols >= 3 ? 2 : 1, colW(2)) >= it.minWidth);
  const columns = twoFits ? 2 : 1;
  const natural = flow(items, columns, colW(columns), shape, left, spacing);
  if (available <= 0 || natural.height <= available) return settle(natural, available);
  // Too tall for the window: shrink every row by the same factor so it fits, down to a legible floor.
  const bands = new Set(natural.boxes.map((b) => b.y)).size;
  const fixed = top + pad + GAP * (bands - 1);
  const scale = Math.max(0, (available - fixed) / (natural.height - fixed));
  return settle(flow(items, columns, colW(columns), shape, left, spacing, scale), available);
}

/**
 * The least height the items need: every row shrunk to its legible floor. Whatever holds the
 * grid should give it at least this much (the stacked window's stage grows to it), or the
 * bottom of the last item is cut off where the visual ends.
 */
export const floorHeight = (items: LayoutItem[], width: number, spacing: Spacing = WINDOW_SPACING): number => layout(items, width, 1, spacing).height;

/** Content shorter than the window sits in its middle rather than at the top. */
function settle(layout: Layout, available: number): Layout {
  if (available <= 0 || layout.height >= available) return layout;
  const shift = (available - layout.height) / 2;
  return { ...layout, height: available, boxes: layout.boxes.map((b) => ({ ...b, y: b.y + shift })) };
}

/**
 * Rows take the window's height: when the content is shorter, they grow so it
 * fills the space (a single graph uses the whole window), up to a limit that
 * keeps shapes sensible; when it's taller, they shrink so it fits without
 * scrolling, down to a floor that keeps it legible.
 */
function fillRows(items: LayoutItem[], unitH: number, available: number, { pad, top }: Spacing): number {
  const rows = items.reduce((max, it) => Math.max(max, it.region.row + it.region.rows - 1), 0);
  if (!rows || available <= 0) return unitH;
  const fitted = (available - top - pad - (rows - 1) * GAP) / rows;
  if (fitted < unitH) return Math.max(fitted, rowFloor(items));
  return Math.min(fitted, unitH * MAX_STRETCH);
}

function gridBox({ id, region }: LayoutItem, cw: number, uh: number, left: number, top: number): Box {
  return {
    id,
    x: left + (region.col - 1) * (cw + GAP),
    y: top + (region.row - 1) * (uh + GAP),
    w: spanWidth(region.cols, cw),
    h: region.rows * uh + (region.rows - 1) * GAP,
  };
}

const spanWidth = (span: number, cw: number) => span * cw + (span - 1) * GAP;

/** A component alone in its rows is centred rather than left-aligned with an empty column beside it. */
function centring(it: LayoutItem, all: LayoutItem[], cw: number): number {
  const r = it.region;
  if (r.cols >= GRID_COLUMNS) return 0;
  const sharesRows = all.some((o) => o !== it && o.region.row < r.row + r.rows && r.row < o.region.row + o.region.rows);
  if (sharesRows) return 0;
  const free = (GRID_COLUMNS - r.cols) * (cw + GAP);
  return free / 2 - (r.col - 1) * (cw + GAP);
}

function flow(items: LayoutItem[], columns: number, cw: number, shape: (r: Region) => number, left: number, { pad, top }: Spacing, scale = 1): Layout {
  const floor = rowFloor(items);
  const ordered = [...items].sort((a, b) => a.region.row - b.region.row || a.region.col - b.region.col);
  const boxes: Box[] = [];
  let y = top;
  let col = 0;
  let rowH = 0;
  for (const it of ordered) {
    const span = Math.min(columns, it.region.cols >= 3 ? 2 : 1);
    if (col + span > columns) {
      y += rowH + GAP;
      col = 0;
      rowH = 0;
    }
    const w = spanWidth(span, cw);
    const rows = it.region.rows;
    const natural = Math.max(w * shape(it.region), rows * MIN_ROW + (rows - 1) * GAP);
    const h = scale < 1 ? Math.max(natural * scale, rows * floor + (rows - 1) * GAP) : natural;
    boxes.push({ id: it.id, x: left + col * (cw + GAP), y, w, h });
    rowH = Math.max(rowH, h);
    col += span;
  }
  return { boxes, height: bottom(boxes, pad), columns };
}

const bottom = (boxes: Box[], pad: number) => (boxes.length ? Math.max(...boxes.map((b) => b.y + b.h)) + pad : 0);
