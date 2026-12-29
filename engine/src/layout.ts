import { GRID_COLUMNS, type Region, type RegionRequest, type Size } from "@explore/protocol";

export interface Placed {
  id: string;
  region: Region;
}

export interface Placement {
  region: Region;
  /** Readable notes about anything the engine changed, for the AI. */
  notes: string[];
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

function overlaps(a: Region, b: Region): boolean {
  return a.col < b.col + b.cols && b.col < a.col + a.cols && a.row < b.row + b.rows && b.row < a.row + a.rows;
}

function firstCollision(region: Region, others: Placed[]): Placed | undefined {
  return others.find((o) => overlaps(region, o.region));
}

/**
 * Places a component on the 4-column grid. The AI asks; the engine snaps the
 * request into the grid, avoids collisions, and explains what it changed.
 */
export function place(request: RegionRequest | undefined, size: Size, others: Placed[]): Placement {
  const notes: string[] = [];
  const req = request ?? {};
  const cols = clamp(req.cols ?? size.cols, 1, GRID_COLUMNS);
  const rows = clamp(req.rows ?? size.rows, 1, 8);
  if (req.cols !== undefined && req.cols !== cols) notes.push(`Width clamped to ${cols} columns.`);

  let col = req.col !== undefined ? clamp(req.col, 1, GRID_COLUMNS) : undefined;
  if (col !== undefined && col + cols - 1 > GRID_COLUMNS) {
    const shifted = GRID_COLUMNS - cols + 1;
    notes.push(`Moved left from column ${col} to ${shifted} so it fits.`);
    col = shifted;
  }

  const fits = (r: Region) => !firstCollision(r, others);
  const candidateCols = col !== undefined ? [col] : range(1, GRID_COLUMNS - cols + 1);
  const startRow = Math.max(1, req.row ?? 1);

  if (req.row !== undefined && col !== undefined) {
    const wanted: Region = { col, row: startRow, cols, rows };
    if (fits(wanted)) return { region: wanted, notes };
    const hit = firstCollision(wanted, others)!;
    const sameRow = range(1, GRID_COLUMNS - cols + 1).find((c) => fits({ col: c, row: startRow, cols, rows }));
    if (sameRow !== undefined) {
      notes.push(`Column ${col} overlapped "${hit.id}", so it went to column ${sameRow} in the same row.`);
      return { region: { col: sameRow, row: startRow, cols, rows }, notes };
    }
    notes.push(`Row ${startRow} overlapped "${hit.id}", so it moved down.`);
  }

  for (let row = startRow; ; row++) {
    for (const c of candidateCols) {
      const region: Region = { col: c, row, cols, rows };
      if (fits(region)) {
        if (req.row !== undefined && row !== req.row && !notes.some((n) => n.includes("moved down"))) {
          notes.push(`Row ${req.row} was taken, so it went to row ${row}.`);
        }
        return { region, notes };
      }
    }
  }
}

function range(from: number, to: number): number[] {
  const out: number[] = [];
  for (let i = from; i <= to; i++) out.push(i);
  return out;
}

/** Rows used by the layout, for sizing the canvas. */
export function usedRows(items: Placed[]): number {
  return items.reduce((max, i) => Math.max(max, i.region.row + i.region.rows - 1), 0);
}
